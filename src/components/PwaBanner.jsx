import { useEffect, useState, useSyncExternalStore } from "react";
import { CloudOff, Install, X } from "./Icon";
import "./PwaBanner.css";

/**
 * Bandeau PWA, sous l'en-tête :
 *  - pastille « hors-ligne » tant que le navigateur n'a pas de réseau ;
 *  - invite « Installer l'app » quand Chrome/Edge/Android la proposent
 *    (`beforeinstallprompt`). Rien sur iOS, qui n'a pas cet événement.
 */

const DISMISS_KEY = "kh:pwa:install-dismissed";

/* ── Réseau ── */
function subscribeOnline(fn) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}
function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/* ── Installation ──
   L'événement peut arriver avant le montage de React : on le capte dès le
   chargement du module. */
let deferredPrompt = null;
const installListeners = new Set();
const notifyInstall = () => installListeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notifyInstall();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notifyInstall();
  });
}

function subscribeInstall(fn) {
  installListeners.add(fn);
  return () => installListeners.delete(fn);
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function useInstallPrompt() {
  const prompt = useSyncExternalStore(
    subscribeInstall,
    () => deferredPrompt,
    () => null,
  );
  const [dismissed, setDismissed] = useState(readDismissed);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // stockage indisponible : l'invite reviendra à la prochaine visite
    }
  };

  const install = async () => {
    if (!prompt) return;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    deferredPrompt = null;
    notifyInstall();
    if (outcome === "dismissed") dismiss();
  };

  const visible = Boolean(prompt) && !dismissed && !isStandalone();
  return { visible, install, dismiss };
}

export default function PwaBanner() {
  const online = useOnline();
  const { visible, install, dismiss } = useInstallPrompt();

  // Annonce le retour du réseau brièvement, pour confirmer l'envoi
  const [backOnline, setBackOnline] = useState(false);
  const [wasOffline, setWasOffline] = useState(!online);
  if (!online && !wasOffline) setWasOffline(true);
  if (online && wasOffline) {
    setWasOffline(false);
    setBackOnline(true);
  }
  useEffect(() => {
    if (!backOnline) return;
    const t = setTimeout(() => setBackOnline(false), 3000);
    return () => clearTimeout(t);
  }, [backOnline]);

  if (online && !backOnline && !visible) return null;

  return (
    <div className="pwa-banner">
      {!online && (
        <p className="pwa-pill offline" role="status">
          <CloudOff /> Hors-ligne · tes réponses seront envoyées au retour du
          réseau
        </p>
      )}
      {online && backOnline && (
        <p className="pwa-pill online" role="status">
          De retour en ligne
        </p>
      )}
      {visible && (
        <div className="pwa-install">
          <button type="button" className="pwa-install-btn" onClick={install}>
            <Install /> Installer l'app
          </button>
          <button
            type="button"
            className="pwa-install-close"
            onClick={dismiss}
            aria-label="Ne plus proposer l'installation"
          >
            <X />
          </button>
        </div>
      )}
    </div>
  );
}
