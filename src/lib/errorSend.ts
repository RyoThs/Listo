import type { AuthConfig, Session, Store } from './auth';
import { addToJournal, buildErrorRequest, makeReport, markSent, parseJournal, pendingReports, type ErrorJournal } from './errorReport';

// Rapport d'erreurs (v0.17.0) : journal gardé sur le téléphone + envoi si la case est cochée.
// Rien ici ne doit jamais faire planter l'appli : stockage qui refuse, réseau coupé, serveur qui dit non.

export const ERRORS_KEY = 'listo-erreurs-v1';

export interface SendDeps {
  store: Store;
  cfg: AuthConfig | null;
  session: Session | null;
  fetch: typeof fetch;
  online: boolean;
  now: number;
  version: string;
  device: string;
}

function read(st: Store): ErrorJournal {
  try { return parseJournal(st.getItem(ERRORS_KEY)); } catch { return parseJournal(null); }
}
function write(st: Store, j: ErrorJournal) {
  try { st.setItem(ERRORS_KEY, JSON.stringify(j)); } catch { /* stockage plein ou refusé : tant pis */ }
}

export const reportsEnabled = (st: Store) => read(st).envoi;
export function setReportsEnabled(st: Store, on: boolean) { write(st, { ...read(st), envoi: on }); }

/** Note une erreur dans le journal du téléphone (jamais d'envoi ici). */
export function recordError(error: unknown, where: string, d: Pick<SendDeps, 'store' | 'now' | 'version' | 'device'>) {
  try { write(d.store, addToJournal(read(d.store), makeReport(error, where, d.version, d.device, d.now), d.now)); } catch { /* rien */ }
}

let busy = false;
/** Envoie ce qui attend (case cochée, compte, réseau). Renvoie le nombre de rapports envoyés. Ne lance jamais d'erreur. */
export async function sendPending(d: SendDeps): Promise<number> {
  if (busy || !d.cfg || !d.session || !d.online) return 0;
  busy = true;
  let sent = 0;
  try {
    for (const r of pendingReports(read(d.store), d.now)) {
      const { url, init } = buildErrorRequest(d.cfg, d.session, r, d.now);
      let ok = false;
      try { ok = (await d.fetch(url, { ...init, signal: AbortSignal.timeout(15000) })).ok; } catch { ok = false; }
      if (!ok) break;                                   // on réessaiera plus tard
      write(d.store, markSent(read(d.store), r, d.now));
      sent++;
    }
  } catch { /* rien */ } finally {
    busy = false;
  }
  return sent;
}
