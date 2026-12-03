import type { AuthConfig, Session } from './auth';

// Rapport d'erreurs (v0.17.0, comme Fluxe Suivi) : calculs purs, testés dans tests/errorReport.test.ts.
// Envoyé SEULEMENT avec un compte ET la case cochée (désactivée par défaut), 20 envois par jour au plus.
// Contenu : message d'erreur, endroit de l'appli, version, type de téléphone.
// JAMAIS de liste, d'article, de note, d'e-mail ni de mot de passe.

export const MAX_REPORTS = 50;
export const PER_DAY = 20;
const JOUR = 86_400_000;
const GARDE = 30 * JOUR;

export interface ErrorReport { titre: string; ou: string; ver: string; app: 'listo'; appareil: string; n: number; quand: number }
interface Entry extends ErrorReport { envoye: number }  // envoye = valeur de n déjà envoyée
export interface ErrorJournal { envoi: boolean; liste: Entry[]; envois: Record<string, number> }

export const emptyJournal = (): ErrorJournal => ({ envoi: false, liste: [], envois: {} });

/** Texte sans caractères de contrôle, sans espaces inutiles, raccourci. */
function cleanText(v: unknown, max: number): string {
  return String(v ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Message d'une « erreur » de n'importe quel type, sans jamais planter (objet piégé compris). */
function messageOf(error: unknown): string {
  if (error === undefined || error === null) return '';
  if (typeof error === 'string') return error;
  try {
    const m = Object.prototype.hasOwnProperty.call(error, 'message') || error instanceof Error ? (error as { message?: unknown }).message : undefined;
    return typeof m === 'string' ? m : String(error);
  } catch {
    return '';
  }
}

/** Type de téléphone en clair : système et version seulement (jamais le modèle exact). */
export function deviceLabel(ua: string, installed: boolean): string {
  let m: RegExpMatchArray | null;
  let d = 'Autre appareil';
  if ((m = ua.match(/iPhone OS (\d+)[_.](\d+)/))) d = `iPhone, iOS ${m[1]}.${m[2]}`;
  else if ((m = ua.match(/iPad.*OS (\d+)[_.](\d+)/))) d = `iPad, iOS ${m[1]}.${m[2]}`;
  else if ((m = ua.match(/Android (\d+)/))) d = `Android ${m[1]}`;
  else if (/Windows/.test(ua)) d = 'Ordinateur Windows';
  else if (/Macintosh/.test(ua)) d = 'Mac';
  return installed ? `${d} · installée` : d;
}

export function makeReport(error: unknown, where: string, version: string, device: string, now: number): ErrorReport {
  return {
    titre: cleanText(messageOf(error), 120) || 'Erreur inconnue',
    ou: cleanText(where, 60),
    ver: cleanText(version, 20),
    app: 'listo',
    appareil: cleanText(device, 60),
    n: 1,
    quand: now,
  };
}

/** Ajoute une erreur : une même erreur (titre + endroit) est comptée ; 50 au plus ; 30 jours au plus. */
export function addToJournal(j: ErrorJournal, r: ErrorReport, now: number): ErrorJournal {
  const liste = j.liste.filter((x) => now - x.quand <= GARDE);
  const meme = liste.find((x) => x.titre === r.titre && x.ou === r.ou);
  if (meme) return { ...j, liste: liste.map((x) => (x === meme ? { ...x, n: x.n + 1, quand: now, ver: r.ver } : x)) };
  return { ...j, liste: [...liste, { ...r, envoye: 0 }].slice(-MAX_REPORTS) };
}

const dayKey = (now: number) => new Date(now).toISOString().slice(0, 10); // quota par jour : l'heure exacte du changement n'a pas d'importance

/** Erreurs à envoyer maintenant : rien si la case n'est pas cochée ; quota de 20 par jour. */
export function pendingReports(j: ErrorJournal, now: number): ErrorReport[] {
  if (!j.envoi) return [];
  const restant = PER_DAY - (j.envois[dayKey(now)] ?? 0);
  if (restant <= 0) return [];
  return j.liste.filter((x) => x.envoye < x.n).slice(0, restant).map(({ envoye: _e, ...r }) => r);
}

export function markSent(j: ErrorJournal, r: ErrorReport, now: number): ErrorJournal {
  const k = dayKey(now);
  return {
    ...j,
    liste: j.liste.map((x) => (x.titre === r.titre && x.ou === r.ou ? { ...x, envoye: x.n } : x)),
    envois: { [k]: (j.envois[k] ?? 0) + 1 },  // on ne garde que le compteur du jour
  };
}

/** Lecture prudente du journal stocké : tout ce qui est abîmé ou bizarre est ignoré. */
export function parseJournal(raw: string | null): ErrorJournal {
  try {
    const o: unknown = JSON.parse(raw ?? '');
    if (!o || typeof o !== 'object' || !Array.isArray((o as ErrorJournal).liste)) return emptyJournal();
    const src = o as Partial<ErrorJournal>;
    const liste: Entry[] = [];
    for (const x of src.liste ?? []) {
      if (!x || typeof x !== 'object') continue;
      const e = x as Partial<Entry>;
      if (typeof e.titre !== 'string' || typeof e.ou !== 'string' || typeof e.quand !== 'number' || !Number.isInteger(e.n) || (e.n as number) < 1) continue;
      liste.push({
        titre: cleanText(e.titre, 120), ou: cleanText(e.ou, 60), ver: cleanText(e.ver, 20), app: 'listo',
        appareil: cleanText(e.appareil, 60), n: e.n as number, quand: e.quand,
        envoye: Number.isInteger(e.envoye) ? (e.envoye as number) : 0,
      });
    }
    const envois: Record<string, number> = {};
    if (src.envois && typeof src.envois === 'object') {
      for (const [k, v] of Object.entries(src.envois)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isInteger(v)) envois[k] = v as number;
    }
    return { envoi: src.envoi === true, liste: liste.slice(-MAX_REPORTS), envois };
  } catch {
    return emptyJournal();
  }
}

/** Requête Firestore (appel direct, sans la bibliothèque Firebase) : un nouveau document dans « erreurs ». */
export function buildErrorRequest(cfg: AuthConfig, s: Session, r: ErrorReport, now: number) {
  const fields = {
    uid: { stringValue: s.uid },
    titre: { stringValue: r.titre },
    ou: { stringValue: r.ou },
    ver: { stringValue: r.ver },
    app: { stringValue: r.app },
    appareil: { stringValue: r.appareil },
    n: { integerValue: String(r.n) },
    quand: { integerValue: String(Math.trunc(now)) },
  };
  return {
    url: `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/erreurs?key=${encodeURIComponent(cfg.apiKey)}`,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${s.idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    } satisfies RequestInit,
  };
}
