import { supabase } from "../supabaseClient";
import { fetchAll } from "./fetchAll";
import { diffForServer, emptySnapshot, rowsToState, snapshotOf } from "./progressRows";
import {
  GUEST_KEY,
  clearStore,
  getState,
  mergeStates,
  peekStore,
  replaceState,
  subscribe,
  switchStore,
} from "./progress";

/**
 * Synchronisation de la progression avec Supabase.
 *
 * Tables (voir supabase/migrations) :
 *   user_progress_items  1 ligne par élément révisé
 *   user_stats           série de jours
 *   user_history         activité quotidienne
 * Écritures via la fonction sync_progress(), qui ignore toute donnée plus
 * ancienne que celle en base.
 *
 * À la connexion :
 *   1. on bascule sur le cache local du compte
 *   2. on fusionne : cache du compte + serveur + progression invité
 *   3. on vide la progression invité (elle appartient maintenant au compte)
 *   4. on envoie au serveur ce qu'il n'a pas
 * Ensuite, seules les lignes modifiées sont envoyées (regroupées sur 1,5 s).
 *
 * Hors ligne ou en erreur, l'app continue en local ; l'envoi suivant
 * reprend tout ce qui n'a pas encore été accepté. L'état local (localStorage)
 * moins `synced` sert de file d'attente : elle est vidée au retour du réseau
 * (événement `online`), au retour au premier plan, et toutes les minutes tant
 * que le dernier envoi a échoué.
 */

const PUSH_DELAY = 1500;
const RETRY_DELAY = 60 * 1000;
const userKey = (id) => `${GUEST_KEY}:user:${id}`;

let currentUser = null;
let unsubscribe = null;
let timer = null;
let applying = false;
let retryTimer = null;
// Le chargement initial du serveur a-t-il abouti ? Sinon, au retour du
// réseau, on refait la fusion complète au lieu d'un simple envoi.
let remoteLoaded = false;
// Ce que le serveur a déjà (pour n'envoyer que la différence)
let synced = emptySnapshot();


/* ── Statut observable (affiché sur la page Compte) ── */
let status = { state: "idle", at: null, error: null };
const statusListeners = new Set();
function setStatus(next) {
  status = { ...status, ...next };
  statusListeners.forEach((fn) => fn(status));
}
export function getSyncStatus() {
  return status;
}
export function subscribeSyncStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

/* ───────────────── Réseau ───────────────── */

async function fetchRemote() {
  const [items, history, statsRes] = await Promise.all([
    fetchAll("user_progress_items", { orderBy: ["item_key"] }),
    fetchAll("user_history", { orderBy: ["day"] }),
    supabase.from("user_stats").select("*").maybeSingle(),
  ]);
  if (statsRes.error) throw statsRes.error;
  return rowsToState({ items, history, stats: statsRes.data });
}

const isOffline = () =>
  typeof navigator !== "undefined" && navigator.onLine === false;

function scheduleRetry() {
  if (retryTimer || !currentUser) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    flush();
  }, RETRY_DELAY);
}

function cancelRetry() {
  clearTimeout(retryTimer);
  retryTimer = null;
}

async function push() {
  if (!currentUser) return;
  clearTimeout(timer);
  timer = null;

  if (isOffline()) {
    setStatus({ state: "offline", error: null });
    return; // l'événement `online` relancera l'envoi
  }

  const state = getState();
  const diff = diffForServer(state, synced);
  if (!diff.items.length && !diff.history.length && !diff.stats) {
    setStatus({ state: "synced", at: Date.now(), error: null });
    return;
  }

  setStatus({ state: "syncing" });
  const { error } = await supabase.rpc("sync_progress", {
    p_items: diff.items,
    p_stats: diff.stats,
    p_history: diff.history,
  });
  if (error) {
    setStatus({ state: "error", error: error.message });
    scheduleRetry();
    return;
  }
  cancelRetry();
  synced = snapshotOf(state);
  setStatus({ state: "synced", at: Date.now(), error: null });
}

function schedulePush() {
  if (applying || !currentUser) return;
  if (!remoteLoaded) return; // pas de diff fiable : la fusion complète s'en charge
  clearTimeout(timer);
  timer = setTimeout(push, PUSH_DELAY);
}

/* ───────────────── Cycle de vie ───────────────── */

/** À appeler quand une session s'ouvre (ou au chargement si déjà connecté). */
export async function startSync(userId) {
  if (!userId || userId === currentUser) return;
  if (currentUser) await stopSync();

  currentUser = userId;
  synced = emptySnapshot();
  remoteLoaded = false;
  const guest = peekStore(GUEST_KEY);
  switchStore(userKey(userId));

  // La progression invité appartient maintenant au compte
  applying = true;
  replaceState(mergeStates(getState(), guest));
  applying = false;
  clearStore(GUEST_KEY);

  unsubscribe = subscribe(schedulePush);
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", onVisible);

  await loadAndMerge(userId);
}

/** Charge le serveur, fusionne avec le local, puis envoie la différence. */
async function loadAndMerge(userId) {
  if (isOffline()) {
    setStatus({ state: "offline", error: null });
    return;
  }
  setStatus({ state: "syncing", error: null });
  try {
    const remote = await fetchRemote();
    if (currentUser !== userId) return; // déconnecté entre-temps
    synced = snapshotOf(remote);
    remoteLoaded = true;
    applying = true;
    replaceState(mergeStates(getState(), remote));
    applying = false;
    await push();
  } catch (err) {
    applying = false;
    // Hors ligne ou serveur injoignable : on garde le local, tout sera renvoyé
    if (currentUser !== userId) return;
    setStatus(
      isOffline()
        ? { state: "offline", error: null }
        : { state: "error", error: err?.message || String(err) },
    );
    if (!isOffline()) scheduleRetry();
  }
}

/** Vide la file : fusion complète si le serveur n'a jamais été lu, sinon envoi. */
function flush() {
  if (!currentUser || isOffline()) return;
  cancelRetry();
  return remoteLoaded ? push() : loadAndMerge(currentUser);
}

function onVisible() {
  if (document.visibilityState === "visible") flush();
}

/** À appeler à la déconnexion. */
export async function stopSync() {
  if (!currentUser) return;
  if (timer) await push();
  cancelRetry();
  window.removeEventListener("online", flush);
  document.removeEventListener("visibilitychange", onVisible);
  unsubscribe?.();
  unsubscribe = null;
  remoteLoaded = false;
  currentUser = null;
  synced = emptySnapshot();
  switchStore(GUEST_KEY);
  setStatus({ state: "idle", at: null, error: null });
}

/** Force un envoi immédiat (bouton « Synchroniser »). */
export function syncNow() {
  return flush() ?? Promise.resolve();
}
