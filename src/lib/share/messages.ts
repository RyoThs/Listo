import { ERROR_MESSAGE } from '../errors';
import { ShareGoneError } from './api';
import type { SyncStatus } from './engine';

// Les textes du partage en direct (testés à part, pour que l'écran reste simple).

const OFFLINE = 'Pas de réseau : réessaie quand tu es connecté';
/** Messages déjà écrits pour Yoann par nos fonctions (on peut les montrer tels quels). */
const KNOWN = [/partage/i, /réseau/i, /essai/i, /liste/i];

export function shareErrorMessage(e: unknown): string {
  if (e instanceof ShareGoneError) return e.message;
  if (e instanceof TypeError || (e instanceof DOMException && ['TimeoutError', 'AbortError', 'NetworkError'].includes(e.name))) return OFFLINE;
  if (e instanceof Error && KNOWN.some((k) => k.test(e.message))) return e.message;
  return ERROR_MESSAGE;
}

export function syncLabel(status: SyncStatus | 'syncing', _at: number | null, _now = Date.now()): string {
  switch (status) {
    case 'ok': return 'Partagée · à jour';
    case 'syncing': return 'Partagée · synchronisation…';
    case 'offline': return 'Hors ligne · tes changements partiront au retour du réseau';
    case 'error': return 'Partagée · nouvel essai dans quelques secondes';
    default: return 'Partagée';
  }
}

/** « 3 personnes dans cette liste » (moi compris). */
export function membersLabel(n: number): string {
  return n >= 2 ? `${n} personnes dans cette liste` : 'Seulement toi pour l’instant : invite quelqu’un';
}
