import { useEffect, useSyncExternalStore } from 'react';
import { counterConfig } from '../counterConfig';
import { appUrl } from '../listLink';
import { reportError } from '../errors';
import { db } from '../../db/db';
import { useUI } from '../../stores/ui';
import { syncShares, type ShareDeps, type SyncStatus } from './engine';

// Branchement du partage en direct dans l'appli : quand synchroniser, et l'état affiché (« À jour », « Hors ligne »…).
// Liste partagée ouverte et écran allumé : toutes les 8 secondes, + juste après chaque changement, + au retour du réseau.
// Le nom/couleur de la liste est relu moins souvent (1 fois sur 6) pour économiser les lectures Firestore.

export const POLL_MS = 8000;
const PUSH_DELAY_MS = 1200;
const HEADER_EVERY = 6;

/** null = partage indisponible (essais sur l'ordinateur sans faux projet). */
export function shareDeps(): ShareDeps | null {
  const cfg = counterConfig(location.hostname);
  return cfg ? { cfg, f: (...a) => fetch(...a), store: localStorage, appUrl: appUrl() } : null;
}

interface LiveState { status: SyncStatus | 'syncing'; at: number | null }
let state: LiveState = { status: 'idle', at: null };
const listeners = new Set<() => void>();
const set = (s: Partial<LiveState>) => { state = { ...state, ...s }; listeners.forEach((l) => l()); };
export const useLiveState = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

let running: Promise<void> | null = null;
let again = false;

/** Lance une synchronisation (une seule à la fois ; une demande pendant ce temps relance juste après). Ne lance jamais d'erreur. */
export function syncNow(opts: { listIds?: string[]; withHeader?: boolean } = {}): Promise<void> {
  const d = shareDeps();
  if (!d) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do {
        again = false;
        if (state.status !== 'ok') set({ status: 'syncing' });
        const r = await syncShares(d, opts);
        set({ status: r.status, at: r.status === 'ok' ? Date.now() : state.at });
        for (const title of r.removed) useUI.getState().showToast(`« ${title} » n’est plus partagée : elle reste sur ton téléphone`);
      } while (again);
    } catch (e) {
      reportError(e, 'partage en direct');
      set({ status: 'error' });
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Au démarrage et à chaque retour sur l'appli : une synchro de toutes les listes partagées. */
export function startLiveShare() {
  const all = () => void syncNow({ withHeader: true });
  all();
  window.addEventListener('online', all);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') all(); });
}

/** Sur l'écran d'une liste partagée : synchro régulière, et envoi rapide après chaque changement. */
export function useLiveSync(listId: string, shared: boolean) {
  useEffect(() => {
    if (!shared) return;
    let tick = 0;
    let pushTimer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      void syncNow({ listIds: [listId], withHeader: tick++ % HEADER_EVERY === 0 });
    };
    run();
    const poll = setInterval(run, POLL_MS);
    // Un changement noté dans la file d'attente (ajout, coche…) → envoi un peu plus tard (on regroupe les touchers rapides).
    const onChange = () => { clearTimeout(pushTimer); pushTimer = setTimeout(run, PUSH_DELAY_MS); };
    db.syncQueue.hook('creating', onChange);
    return () => {
      clearInterval(poll);
      clearTimeout(pushTimer);
      db.syncQueue.hook('creating').unsubscribe(onChange);
    };
  }, [listId, shared]);
}
