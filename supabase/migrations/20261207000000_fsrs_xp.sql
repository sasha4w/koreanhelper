-- ============================================================
-- FSRS à la place des boîtes de Leitner + XP par révision
--
-- 1. Colonnes FSRS sur user_progress_items et user_progress_retires ;
--    `box` devient facultative (gardée pour un retour arrière).
-- 2. Conversion des lignes existantes (même règle que fromLeitner, fsrs.js) :
--      box   stabilité  état        prochaine révision
--      1     0,5 j      Learning    last_seen
--      2     2 j        Review      last_seen + 1 j
--      3     5 j        Review      last_seen + 3 j
--      4     12 j       Review      last_seen + 7 j
--      5     30 j       Review      last_seen + 21 j
--    difficulté = 3 + 6 × taux d'échec (entre 1 et 10),
--    reps = seen, lapses = wrong, last_review = last_seen.
-- 3. Index sur la date de révision.
-- 4. XP : user_history.xp (XP gagnée par jour) et user_history.xp_by (la
--    même XP par appareil : deux appareils le même jour s'additionnent),
--    user_stats.xp_base (XP de l'ancienne formule, figée une seule fois :
--    personne ne perd de niveau).
-- 5. sync_progress remplacée (mêmes paramètres). Un ancien client qui
--    n'envoie que `box` voit sa ligne convertie avec la règle du point 2.
--
-- Rejouable : colonnes « if not exists », conversion seulement là où
-- `stability` est vide, xp_base rempli seulement à l'ajout de la colonne.
-- À lancer AVANT de déployer la nouvelle version de l'app.
-- ============================================================

begin;

/* ── 1. Colonnes FSRS ── */

alter table public.user_progress_items
  add column if not exists due            timestamptz,
  add column if not exists stability      double precision,
  add column if not exists difficulty     double precision,
  add column if not exists reps           integer,
  add column if not exists lapses         integer,
  add column if not exists state          smallint,
  add column if not exists learning_steps smallint,
  add column if not exists last_review    timestamptz;
alter table public.user_progress_items alter column box drop not null;

alter table public.user_progress_retires
  add column if not exists due            timestamptz,
  add column if not exists stability      double precision,
  add column if not exists difficulty     double precision,
  add column if not exists reps           integer,
  add column if not exists lapses         integer,
  add column if not exists state          smallint,
  add column if not exists learning_steps smallint,
  add column if not exists last_review    timestamptz;
alter table public.user_progress_retires alter column box drop not null;

/* ── 2. Conversion Leitner → FSRS ── */

update public.user_progress_items set
  stability = (array[0.5, 2, 5, 12, 30]::double precision[])[least(greatest(coalesce(box, 1), 1), 5)],
  state = case when coalesce(box, 1) <= 1 then 1 else 2 end,
  due = case
          when last_seen is null then now()
          else last_seen + make_interval(days => (array[0, 1, 3, 7, 21])[least(greatest(coalesce(box, 1), 1), 5)])
        end,
  difficulty = least(greatest(3 + 6.0 * wrong / greatest(seen, 1), 1), 10),
  reps = seen,
  lapses = wrong,
  learning_steps = 0,
  last_review = last_seen
where stability is null;

update public.user_progress_retires set
  stability = (array[0.5, 2, 5, 12, 30]::double precision[])[least(greatest(coalesce(box, 1), 1), 5)],
  state = case when coalesce(box, 1) <= 1 then 1 else 2 end,
  due = case
          when last_seen is null then now()
          else last_seen + make_interval(days => (array[0, 1, 3, 7, 21])[least(greatest(coalesce(box, 1), 1), 5)])
        end,
  difficulty = least(greatest(3 + 6.0 * wrong / greatest(seen, 1), 1), 10),
  reps = seen,
  lapses = wrong,
  learning_steps = 0,
  last_review = last_seen
where stability is null;

/* ── 3. Index ── */

drop index if exists public.user_progress_items_due_idx;
create index if not exists user_progress_items_fsrs_due_idx
  on public.user_progress_items (user_id, due);

/* ── 4. XP ── */

alter table public.user_history
  add column if not exists xp integer not null default 0 check (xp >= 0);
alter table public.user_history
  add column if not exists xp_by jsonb not null default '{}'::jsonb;

-- XP par appareil d'un jour. Sans détail, l'XP compte comme un appareil « _ »
-- (même règle que xpParts, progress.js).
create or replace function public.xp_parts(p_xp integer, p_by jsonb)
returns jsonb
language sql immutable
set search_path = public
as $$
  select case
    when jsonb_typeof(p_by) = 'object' and p_by <> '{}'::jsonb then p_by
    when coalesce(p_xp, 0) > 0 then jsonb_build_object('_', p_xp)
    else '{}'::jsonb
  end
$$;

-- Fusion : par appareil, la plus grande valeur (une fusion répétée ne double rien).
create or replace function public.merge_xp_parts(a jsonb, b jsonb)
returns jsonb
language sql immutable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  from (
    select key as k,
           max(case when jsonb_typeof(value) = 'number'
                    then greatest((value::text)::numeric, 0)::int else 0 end) as v
    from (
      select * from jsonb_each(coalesce(a, '{}'::jsonb))
      union all
      select * from jsonb_each(coalesce(b, '{}'::jsonb))
    ) parts
    group by key
  ) merged
$$;

create or replace function public.sum_xp_parts(p jsonb)
returns integer
language sql immutable
set search_path = public
as $$
  select coalesce(sum(case when jsonb_typeof(value) = 'number'
                           then (value::text)::numeric else 0 end), 0)::int
  from jsonb_each(coalesce(p, '{}'::jsonb))
$$;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'user_stats' and column_name = 'xp_base'
  ) then
    alter table public.user_stats
      add column xp_base integer not null default 0 check (xp_base >= 0);

    -- Ancienne formule : 10 XP par bonne réponse, +25 par élément en boîte 5
    insert into public.user_stats as t (user_id, xp_base)
    select user_id, sum(10 * correct + case when box >= 5 then 25 else 0 end)::int
    from public.user_progress_items
    group by user_id
    on conflict (user_id) do update set xp_base = excluded.xp_base;
  end if;
end $$;

/* ── 5. Synchronisation ──
   p_items   : [{ key, box, seen, correct, wrong, lastSeen,
                  due, stability, difficulty, reps, lapses, state,
                  learningSteps, lastReview }, …]   (dates en ms)
                 Sans `stability` (ancien client) : carte calculée depuis `box`.
   p_stats   : { current, best, lastDay, xpBase } ou null
   p_history : [{ day, count, score, xp, xpBy }, …]  (xpBy : { appareil: xp })
   SECURITY INVOKER : la fonction s'exécute avec les droits (et la RLS)
   de l'utilisateur connecté. */
create or replace function public.sync_progress(
  p_items   jsonb default '[]'::jsonb,
  p_stats   jsonb default null,
  p_history jsonb default '[]'::jsonb
) returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'non connecté';
  end if;

  -- Un élément n'est remplacé que par une version vue au moins aussi récemment
  insert into user_progress_items as t
    (user_id, item_key, box, seen, correct, wrong, last_seen,
     due, stability, difficulty, reps, lapses, state, learning_steps, last_review)
  select
    auth.uid(),
    x.key,
    x.box,
    x.seen,
    x.correct,
    x.wrong,
    x.last_seen,
    case
      when x.stability is not null then coalesce(x.due, now())
      when x.last_seen is null then now()
      else x.last_seen + make_interval(days => (array[0, 1, 3, 7, 21])[coalesce(x.box, 1)])
    end,
    coalesce(x.stability, (array[0.5, 2, 5, 12, 30]::double precision[])[coalesce(x.box, 1)]),
    case
      when x.stability is not null then coalesce(x.difficulty, 5)
      else least(greatest(3 + 6.0 * x.wrong / greatest(x.seen, 1), 1), 10)
    end,
    case when x.stability is not null then coalesce(x.reps, x.seen) else x.seen end,
    case when x.stability is not null then coalesce(x.lapses, x.wrong) else x.wrong end,
    case
      when x.stability is not null then coalesce(x.state, 2)
      when coalesce(x.box, 1) <= 1 then 1
      else 2
    end,
    case when x.stability is not null then coalesce(x.learning_steps, 0) else 0 end,
    case when x.stability is not null then x.last_review else x.last_seen end
  from (
    select
      i->>'key' as key,
      least(greatest((i->>'box')::int, 1), 5) as box,
      coalesce((i->>'seen')::int, 0) as seen,
      coalesce((i->>'correct')::int, 0) as correct,
      coalesce((i->>'wrong')::int, 0) as wrong,
      -- millisecondes exactes (pas d'arrondi flottant)
      case when i->>'lastSeen' is not null
        then timestamptz 'epoch' + (i->>'lastSeen')::bigint * interval '1 millisecond' end as last_seen,
      case when i->>'due' is not null
        then timestamptz 'epoch' + (i->>'due')::bigint * interval '1 millisecond' end as due,
      (i->>'stability')::double precision as stability,
      (i->>'difficulty')::double precision as difficulty,
      (i->>'reps')::int as reps,
      (i->>'lapses')::int as lapses,
      (i->>'state')::smallint as state,
      (i->>'learningSteps')::smallint as learning_steps,
      case when i->>'lastReview' is not null
        then timestamptz 'epoch' + (i->>'lastReview')::bigint * interval '1 millisecond' end as last_review
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as i
    where i->>'key' is not null
  ) as x
  on conflict (user_id, item_key) do update set
    box            = excluded.box,
    seen           = excluded.seen,
    correct        = excluded.correct,
    wrong          = excluded.wrong,
    last_seen      = excluded.last_seen,
    due            = excluded.due,
    stability      = excluded.stability,
    difficulty     = excluded.difficulty,
    reps           = excluded.reps,
    lapses         = excluded.lapses,
    state          = excluded.state,
    learning_steps = excluded.learning_steps,
    last_review    = excluded.last_review
  where t.last_seen is null
     or excluded.last_seen >= t.last_seen;

  -- Série : la plus récente gagne, le record ne baisse jamais ; xp_base ne baisse jamais
  if p_stats is not null then
    insert into user_stats as t (user_id, streak_current, streak_best, last_day, xp_base, updated_at)
    values (
      auth.uid(),
      coalesce((p_stats->>'current')::int, 0),
      coalesce((p_stats->>'best')::int, 0),
      (p_stats->>'lastDay')::date,
      greatest(coalesce((p_stats->>'xpBase')::int, 0), 0),
      now()
    )
    on conflict (user_id) do update set
      streak_current = case
        when t.last_day is null or excluded.last_day >= t.last_day
          then excluded.streak_current else t.streak_current end,
      last_day = greatest(t.last_day, excluded.last_day),
      streak_best = greatest(t.streak_best, excluded.streak_best, excluded.streak_current),
      xp_base = greatest(t.xp_base, excluded.xp_base),
      updated_at = now();
  end if;

  -- Activité : par jour, le plus d'exercices ; l'XP est fusionnée par
  -- appareil (max) puis additionnée : deux appareils le même jour s'ajoutent
  insert into user_history as t (user_id, day, count, score, xp, xp_by)
  select auth.uid(), d.day, d.count, d.score,
         sum_xp_parts(d.parts), d.parts
  from (
    select (h->>'day')::date as day,
           coalesce((h->>'count')::int, 0) as count,
           coalesce((h->>'score')::int, 0) as score,
           merge_xp_parts(
             xp_parts(greatest(coalesce((h->>'xp')::int, 0), 0), h->'xpBy'),
             '{}'::jsonb
           ) as parts
    from jsonb_array_elements(coalesce(p_history, '[]'::jsonb)) as h
    where h->>'day' is not null
  ) d
  on conflict (user_id, day) do update set
    count = greatest(t.count, excluded.count),
    score = case when excluded.count > t.count then excluded.score else t.score end,
    xp_by = merge_xp_parts(xp_parts(t.xp, t.xp_by), excluded.xp_by),
    xp    = sum_xp_parts(merge_xp_parts(xp_parts(t.xp, t.xp_by), excluded.xp_by));
end;
$$;

revoke all on function public.sync_progress(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.sync_progress(jsonb, jsonb, jsonb) to authenticated;
revoke all on function public.xp_parts(integer, jsonb) from public, anon;
revoke all on function public.merge_xp_parts(jsonb, jsonb) from public, anon;
revoke all on function public.sum_xp_parts(jsonb) from public, anon;
grant execute on function public.xp_parts(integer, jsonb) to authenticated;
grant execute on function public.merge_xp_parts(jsonb, jsonb) to authenticated;
grant execute on function public.sum_xp_parts(jsonb) to authenticated;

commit;

-- Rendre les nouvelles colonnes visibles tout de suite par l'API
notify pgrst, 'reload schema';
