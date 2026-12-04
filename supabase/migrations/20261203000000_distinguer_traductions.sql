-- ============================================================
-- Table `vocabulaire` : doublons retirés et traductions précisées.
--
-- 1. Un même mot coréen saisi deux fois ne garde qu'une ligne : celle
--    du premier chapitre où il apparaît (niveau, chapitre, partie).
--    Il disparaît donc de la liste du chapitre suivant. Remplace le
--    choix inverse fait dans 20261127010000_fix_vocabulaire.sql.
--    Les homonymes (« (글을) 쓰다 », « (맛이) 쓰다 »…) ne sont pas concernés.
-- 2. La progression de la ligne retirée est ajoutée à la ligne gardée.
-- 3. Les mots de sens différents qui partageaient une traduction
--    reçoivent une précision entre parenthèses. Les vrais synonymes
--    (vendre : 팔다 / 판매하다…) gardent la même traduction.
--
-- Les lignes retirées ou modifiées par la fusion sont copiées dans
-- `vocabulaire_retires` et `user_progress_retires`.
--
-- Rejouable sans risque : chaque ligne n'est touchée que si le coréen
-- (et, pour les précisions, l'ancienne traduction) correspond.
--
-- Pas de « / », « , », « ; » ni « ou » dans les parenthèses :
-- l'app les lit comme des séparateurs de réponses (normalize.js).
-- ============================================================

begin;

/* ── Sauvegardes (RLS sans règle : invisibles depuis l'API) ── */

create table if not exists public.vocabulaire_retires (like public.vocabulaire);
alter table public.vocabulaire_retires enable row level security;

create table if not exists public.user_progress_retires (like public.user_progress_items);
alter table public.user_progress_retires enable row level security;

/* ── 1. Doublons ──
   new_fr : traduction de la ligne gardée, null = inchangée. */

create temporary table paires on commit drop as
select m.keep_id, m.drop_id, m.new_fr
from (values
  (1084, 1424, '검색하다',        'rechercher (sur internet)'),
  (860,  112,  '경복궁',          null),
  (238,  372,  '경찰',            null),
  (120,  400,  '계획',            null),
  (585,  1463, '교환하다',        'échanger (un achat)'),
  (890,  552,  '귀걸이',          'boucle d''oreille / boucles d''oreilles'),
  (121,  428,  '기회',            'opportunité / chance (occasion)'),
  (641,  596,  '나가다',          'sortir (en s''éloignant)'),
  (430,  909,  '넣다',            'insérer / mettre (dedans) / ajouter (un ingrédient)'),
  (354,  1126, '누르다',          'appuyer / presser'),
  (474,  1390, '뉴스',            'nouvelles / informations / actualités'),
  (338,  419,  '다니다',          null),
  (773,  1447, '다치다',          null),
  (542,  582,  '들다',            null),
  (1200, 1477, '등록하다',        's''inscrire / s''enregistrer / enregistrer'),
  (298,  690,  '맵다',            null),
  (891,  551,  '목걸이',          null),
  (213,  613,  '문제',            null),
  (892,  554,  '반지',            null),
  (650,  965,  '배우',            null),
  (1152, 1519, '보증금',          'caution (logement) / dépôt de garantie'),
  (295,  750,  '비가 오다',       null),
  (1007, 1469, '비자',            null),
  (811,  227,  '빌려주다',        null),
  (784,  241,  '사전',            null),
  (334,  375,  '선생님',          null),
  (78,   839,  '수영하다',        null),
  (740,  841,  '스키를 타다',     null),
  (894,  575,  '신다',            null),
  (28,   183,  '싸다',            null),
  (322,  1192, '쓰레기를 버리다', 'jeter des ordures / jeter les poubelles'),
  (831,  1045, '야경',            null),
  (888,  152,  '어른',            null),
  (247,  587,  '어울리다',        'aller bien ensemble (vêtements et relations) / bien aller (vêtement)'),
  (871,  1468, '여권',            null),
  (683,  1445, '열이 나다',       null),
  (597,  1464, '영수증',          null),
  (1153, 1520, '월세',            null),
  (81,   379,  '의사',            null),
  (812,  1517, '이사하다',        null),
  (483,  1510, '인기가 많다',     'être populaire / être très populaire'),
  (763,  1419, '일기예보',        'prévisions météo / bulletin météo'),
  (292,  313,  '일찍',            null),
  (606,  1451, '입원하다',        null),
  (222,  558,  '장갑',            null),
  (20,   395,  '재미있다',        null),
  (324,  164,  '전화를 받다',     null),
  (420,  1483, '졸업하다',        null),
  (854,  414,  '중학교',          null),
  (250,  617,  '추천하다',        null),
  (178,  989,  '축제',            null),
  (723,  882,  '출발하다',        null),
  (697,  398,  '친절하다',        null),
  (777,  168,  '통화하다',        null),
  (273,  707,  '피곤하다',        null),
  (232,  1082, '홈페이지',        null),
  (705,  1382, '화가 나다',       'être en colère / se mettre en colère (la ressentir)'),
  (778,  1471, '환전하다',        null),
  (738,  382,  '회사원',          null)
) as m(keep_id, drop_id, hangul, new_fr)
join public.vocabulaire k on k.id = m.keep_id and k.hangul = m.hangul
join public.vocabulaire r on r.id = m.drop_id and r.hangul = m.hangul;

insert into public.vocabulaire_retires
select v.* from public.vocabulaire v
join paires p on v.id = p.drop_id or (v.id = p.keep_id and p.new_fr is not null);

insert into public.user_progress_retires
select u.* from public.user_progress_items u
join paires p on u.item_key in ('vocab:' || p.drop_id, 'vocab:' || p.keep_id);

/* ── 2. Progression reportée sur la ligne gardée ── */

insert into public.user_progress_items as t
  (user_id, item_key, box, seen, correct, wrong, last_seen)
select u.user_id, 'vocab:' || p.keep_id, u.box, u.seen, u.correct, u.wrong, u.last_seen
from public.user_progress_items u
join paires p on u.item_key = 'vocab:' || p.drop_id
on conflict (user_id, item_key) do update set
  box       = case
                when excluded.last_seen > coalesce(t.last_seen, '-infinity')
                  then excluded.box else t.box end,
  seen      = t.seen + excluded.seen,
  correct   = t.correct + excluded.correct,
  wrong     = t.wrong + excluded.wrong,
  last_seen = greatest(t.last_seen, excluded.last_seen);

delete from public.user_progress_items u
using paires p where u.item_key = 'vocab:' || p.drop_id;

update public.vocabulaire v set fr = p.new_fr
from paires p where v.id = p.keep_id and p.new_fr is not null;

delete from public.vocabulaire v
using paires p where v.id = p.drop_id;

/* ── 3. Précisions ── */

update public.vocabulaire v
set fr = m.new_fr
from (values
  (4,    '도서관',      'bibliothèque',                            'bibliothèque (lieu)'),
  (531,  '책장',        'bibliothèque',                            'bibliothèque (meuble)'),
  (258,  '분홍색',      'rose',                                    'rose (couleur)'),
  (469,  '장미',        'rose',                                    'rose (fleur)'),
  (608,  '화를 내다',   'se mettre en colère',                     'se mettre en colère (l''exprimer)'),
  (230,  '새로',        'nouvellement / à nouveau',                'nouvellement / à nouveau (à neuf)'),
  (935,  '추가하다',    'ajouter / commander en plus',             'ajouter (en supplément) / commander en plus'),
  (717,  '나오다',      'sortir / apparaître',                     'sortir (en venant) / apparaître'),
  (910,  '생기다',      'apparaître / se produire',                'apparaître (se former) / se produire'),
  (1219, '꺼내다',      'sortir / retirer',                        'sortir (un objet) / retirer (de l''intérieur)'),
  (936,  '빼다',        'enlever / retirer',                       'enlever / retirer (ôter)'),
  (491,  '다행',        'chance / soulagement',                    'chance (heureusement) / soulagement'),
  (205,  '깎다',        'couper / réduire le prix',                'couper (en épluchant) / réduire le prix'),
  (902,  '썰다',        'couper / émincer',                        'couper (en tranches) / émincer'),
  (196,  '글',          'écriture / texte',                        'écriture (ce qui est écrit) / texte'),
  (239,  '글씨',        'écriture / lettre',                       'écriture (manuscrite) / lettre (caractère)'),
  (355,  '들어가다',    'entrer',                                  'entrer (dans un lieu)'),
  (432,  '입력하다',    'saisir / entrer',                         'saisir / entrer (des données)'),
  (548,  '신선하다',    'être frais',                              'être frais (aliment)'),
  (741,  '시원하다',    'être frais / rafraîchissant',             'être frais (température) / rafraîchissant'),
  (229,  '친하다',      'être proche / intime',                    'être proche (relation) / intime'),
  (765,  '가깝다',      'être proche',                             'être proche (distance)'),
  (408,  '역사',        'histoire',                                'histoire (le passé)'),
  (477,  '얘기',        'histoire / discussion',                   'histoire (récit) / discussion'),
  (367,  '일기',        'journal intime',                          'journal intime (écrit au jour le jour)'),
  (674,  '다이어리',    'agenda / journal intime',                 'agenda / journal intime (carnet)'),
  (952,  '별점',        'note / évaluation',                       'note (en étoiles) / évaluation'),
  (1481, '학점',        'crédit universitaire, note',              'crédit universitaire / note (à l''université)'),
  (1002, '개최하다',    'organiser / tenir (un événement)',        'organiser (un événement) / tenir (un événement)'),
  (1522, '정리하다',    'ranger, organiser',                       'ranger / organiser (mettre en ordre)'),
  (805,  '계산하다',    'payer / régler la note',                  'payer (à la caisse) / régler la note'),
  (1137, '(돈을) 내다', 'payer',                                   'payer (donner de l''argent)'),
  (1181, '아쉽다',      'être dommage / regretter',                'être dommage / regretter (une occasion manquée)'),
  (1380, '그리워하다',  'regretter / avoir la nostalgie de',       'regretter (ce qui manque) / avoir la nostalgie de'),
  (385,  '(숙제를) 내다', 'rendre / soumettre (un devoir)',        'rendre (un devoir) / soumettre (un devoir)'),
  (516,  '반납하다',    'restituer / rendre',                      'restituer / rendre (un objet emprunté)'),
  (352,  '뛰다',        'courir / sauter',                         'courir / sauter (bondir)'),
  (905,  '볶다',        'sauter / faire revenir',                  'sauter (à la poêle) / faire revenir'),
  (195,  '국',          'soupe',                                   'soupe (plat coréen)'),
  (918,  '스프',        'soupe / poudre de bouillon',              'soupe (à l''occidentale) / poudre de bouillon'),
  (1078, '국물',        'bouillon / soupe',                        'bouillon / soupe (le liquide)'),
  (982,  '촬영하다',    'filmer / tourner',                        'filmer / tourner (une vidéo)'),
  (1130, '돌리다',      'tourner / faire pivoter',                 'tourner (un objet) / faire pivoter'),
  (1246, '돌다',        'tourner / faire demi-tour',               'tourner (soi-même) / faire demi-tour'),
  (412,  '지내다',      'passer du temps / vivre',                 'passer du temps / vivre (une période)'),
  (809,  '바꾸다',      'changer / échanger',                      'changer (quelque chose) / échanger'),
  (1287, '변하다',      'changer / évoluer',                       'changer (devenir différent) / évoluer'),
  (1156, '알아보다',    'chercher / se renseigner sur',            'chercher (des informations) / se renseigner sur'),
  (493,  '바로',        'directement / immédiatement',             'directement (tout de suite) / immédiatement'),
  (1218, '직접',        'personnellement / soi-même / directement', 'personnellement / soi-même / directement (en personne)'),
  (642,  '타다',        'prendre (un transport) / monter',         'prendre (un transport) / monter (à bord)'),
  (645,  '올라가다',    'monter / aller en haut',                  'monter (vers le haut) / aller en haut'),
  (1131, '올리다',      'mettre en ligne / monter',                'mettre en ligne / monter (un objet)'),
  (1118, '두다',        'poser / mettre',                          'poser (et laisser) / mettre (à sa place)'),
  (640,  '대다',        'poser / toucher (carte)',                 'poser (contre) / toucher (carte)'),
  (612,  '맞다',        'aller bien (taille) / être correct',      'aller bien (taille) / être correct (exact)'),
  (872,  '괜찮다',      'être bien / être correct',                'être bien / être correct (acceptable)'),
  (827,  '하루',        'un jour / une journée',                   'un jour (durée) / une journée'),
  (1275, '어느 날',     'un jour / un beau jour',                  'un jour (un certain jour) / un beau jour'),
  (237,  '가입하다',    's''inscrire / s''abonner',                's''inscrire (comme membre) / s''abonner'),
  (1427, '공유하다',    'partager',                                'partager (mettre en commun)')
) as m(id, hangul, old_fr, new_fr)
where v.id = m.id and v.hangul = m.hangul and v.fr = m.old_fr;

-- Faute de frappe : 헨드폰 → 핸드폰
update public.vocabulaire set hangul = '핸드폰/휴대전화' where id = 336 and hangul = '헨드폰/휴대전화';

commit;

-- Rendre les nouvelles tables connues de l'API
notify pgrst, 'reload schema';
