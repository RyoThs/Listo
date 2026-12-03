import { setErrorRecorder } from './errors';
import { recordError, sendPending } from './errorSend';
import { deviceLabel } from './errorReport';
import { ACCOUNT_KEY, currentAccount } from './account';
import { freshSession } from './auth';
import { COUNTER_FIREBASE, counterConfig } from './counterConfig';
import { isStandalone } from './device';

// Rapport d'erreurs (v0.17.0) : branche le journal sur reportError, puis envoie (case cochée + compte + réseau).
// Tout est silencieux : une panne ici ne doit jamais relancer reportError (sinon boucle sans fin).

const cfg = () => counterConfig(location.hostname) ?? COUNTER_FIREBASE;
const deps = () => ({ store: localStorage, now: Date.now(), version: __APP_VERSION__, device: deviceLabel(navigator.userAgent, isStandalone()) });

/** Envoie tout de suite ce qui attend. Renvoie le nombre de rapports envoyés (0 si rien ou si ça rate). */
export async function sendErrorsNow(): Promise<number> {
  try {
    const c = cfg(); const s = currentAccount();
    if (!c || !s || !navigator.onLine) return 0;
    const fresh = await freshSession(c, s, localStorage, ACCOUNT_KEY, (...a) => fetch(...a));
    return await sendPending({ ...deps(), cfg: c, session: fresh, fetch: (...a) => fetch(...a), online: navigator.onLine });
  } catch {
    return 0;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
const later = () => { clearTimeout(timer); timer = setTimeout(() => void sendErrorsNow(), 3000); };

export function startErrorReports() {
  setErrorRecorder((error, where) => { recordError(error, where, deps()); later(); });
  window.addEventListener('online', later);
  later();
}
