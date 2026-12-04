import type { AuthConfig, Session } from '../auth';
import { isListIcon } from '../listIcons';
import { fieldsToRemote, itemToFields, type Fields, type RemoteItem } from './codec';
import type { ShoppingItem, ShoppingList } from '../../types';

// Partage en direct (v0.18.0) : appels directs à Firestore (sans la bibliothèque Firebase, pour rester léger).
// partages/{pid} = en-tête · partages/{pid}/membres/{uid} · partages/{pid}/articles/{id}. Règles : firestore.rules.

type Fetch = typeof fetch;
export type Header = Pick<ShoppingList, 'title' | 'color' | 'icon'>;

/** La liste partagée n'existe plus, ou ce téléphone n'en fait plus partie (mauvais code, retiré…). */
export class ShareGoneError extends Error {
  constructor() { super('Cette liste partagée n’existe plus ou le lien n’est plus valable'); }
}

const MAX_WRITES = 500;
const OVERLAP_MS = 60_000; // marge : un changement envoyé juste avant la dernière lecture n'est jamais oublié
const DEFAULT_COLOR = '#5B8C6E';
const root = (cfg: AuthConfig) => `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents`;
const docName = (cfg: AuthConfig, path: string) => `projects/${cfg.projectId}/databases/(default)/documents/${path}`;
const auth = (s: Session) => ({ Authorization: `Bearer ${s.idToken}`, 'Content-Type': 'application/json' });
const SERVER_TIME = [{ fieldPath: 'm', setToServerValue: 'REQUEST_TIME' }];

async function call(f: Fetch, url: string, s: Session, init: RequestInit = {}): Promise<Response> {
  const res = await f(url, { ...init, headers: auth(s), signal: AbortSignal.timeout(15000) });
  if (res.status === 403 || res.status === 404) throw new ShareGoneError();
  if (!res.ok) throw new Error('Partage : le serveur ne répond pas (réseau ?)');
  return res;
}

async function commit(cfg: AuthConfig, s: Session, writes: unknown[], f: Fetch) {
  for (let i = 0; i < writes.length; i += MAX_WRITES) {
    await call(f, `${root(cfg)}:commit`, s, { method: 'POST', body: JSON.stringify({ writes: writes.slice(i, i + MAX_WRITES) }) });
  }
}

const headerFields = (h: Header): Fields => ({
  t: { stringValue: h.title.slice(0, 60) }, c: { stringValue: h.color }, i: { stringValue: h.icon ?? 'basket' },
});
const memberWrite = (cfg: AuthConfig, s: Session, pid: string, code: string, now: number) => ({
  name: docName(cfg, `partages/${pid}/membres/${s.uid}`),
  fields: { code: { stringValue: code }, depuis: { integerValue: String(now) } },
});
const itemWrite = (cfg: AuthConfig, s: Session, pid: string, item: ShoppingItem) => ({
  update: { name: docName(cfg, `partages/${pid}/articles/${item.id}`), fields: itemToFields(item, s.uid) },
  updateTransforms: SERVER_TIME,
});

/** Met une liste en ligne : en-tête + ma fiche membre + articles (le premier envoi contient les trois : les règles l'exigent). */
export async function createShare(cfg: AuthConfig, s: Session, pid: string, code: string, h: Header, items: ShoppingItem[], f: Fetch, now = Date.now()) {
  const writes = [
    { update: { name: docName(cfg, `partages/${pid}`), fields: { ...headerFields(h), code: { stringValue: code }, par: { stringValue: s.uid }, cree: { integerValue: String(now) } } } },
    { update: memberWrite(cfg, s, pid, code, now) },
    ...items.map((i) => itemWrite(cfg, s, pid, i)),
  ];
  await commit(cfg, s, writes, f);
}

/** Entre dans une liste partagée avec le code du lien. Déjà membre = rien à faire. */
export async function joinShare(cfg: AuthConfig, s: Session, pid: string, code: string, f: Fetch, now = Date.now()) {
  try {
    await call(f, `${root(cfg)}/partages/${pid}`, s);
    return;
  } catch (e) {
    if (!(e instanceof ShareGoneError)) throw e;
  }
  await commit(cfg, s, [{ update: memberWrite(cfg, s, pid, code, now), currentDocument: { exists: false } }], f);
}

const str = (fields: any, k: string) => (typeof fields?.[k]?.stringValue === 'string' ? fields[k].stringValue as string : '');

/** En-tête de la liste partagée, vérifié (titre raccourci, couleur et icône connues). */
export async function readHeader(cfg: AuthConfig, s: Session, pid: string, f: Fetch): Promise<Header & { owner: boolean }> {
  const fields = (await (await call(f, `${root(cfg)}/partages/${pid}`, s)).json())?.fields;
  const color = str(fields, 'c');
  const icon = str(fields, 'i');
  return {
    title: str(fields, 't').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Liste partagée',
    color: /^#[0-9A-Fa-f]{6}$/.test(color) ? color : DEFAULT_COLOR,
    icon: isListIcon(icon) ? icon : 'basket',
    owner: str(fields, 'par') === s.uid,
  };
}

/** Articles changés depuis le repère (tous si pas de repère), et le nouveau repère. */
export async function pullItems(cfg: AuthConfig, s: Session, pid: string, since: string | undefined, f: Fetch): Promise<{ items: RemoteItem[]; cursor: string | undefined }> {
  const structuredQuery: Record<string, unknown> = { from: [{ collectionId: 'articles' }], orderBy: [{ field: { fieldPath: 'm' } }] };
  const t = since ? Date.parse(since) : NaN;
  if (Number.isFinite(t)) {
    structuredQuery.where = { fieldFilter: { field: { fieldPath: 'm' }, op: 'GREATER_THAN', value: { timestampValue: new Date(t - OVERLAP_MS).toISOString() } } };
  }
  const rows = await (await call(f, `${root(cfg)}/partages/${pid}:runQuery`, s, { method: 'POST', body: JSON.stringify({ structuredQuery }) })).json();
  const items = (Array.isArray(rows) ? rows : []).map((r) => fieldsToRemote(r?.document)).filter((x): x is RemoteItem => x !== null);
  let cursor = since;
  for (const i of items) if (!cursor || Date.parse(i.m) > Date.parse(cursor)) cursor = i.m;
  return { items, cursor };
}

/** Envoie mes changements (articles, et le nom/couleur/icône s'ils ont changé). */
export async function pushChanges(cfg: AuthConfig, s: Session, pid: string, items: ShoppingItem[], header: Header | undefined, f: Fetch) {
  const writes: unknown[] = [];
  if (header) writes.push({ update: { name: docName(cfg, `partages/${pid}`), fields: headerFields(header) }, updateMask: { fieldPaths: ['t', 'c', 'i'] } });
  for (const i of items) writes.push(itemWrite(cfg, s, pid, i));
  if (writes.length) await commit(cfg, s, writes, f);
}

/** Quitter : seule ma fiche membre est effacée (la liste continue pour les autres). */
export async function leaveShare(cfg: AuthConfig, s: Session, pid: string, f: Fetch) {
  await call(f, `${root(cfg)}/partages/${pid}/membres/${s.uid}`, s, { method: 'DELETE' });
}

async function listNames(cfg: AuthConfig, s: Session, path: string, f: Fetch): Promise<string[]> {
  const names: string[] = [];
  let token = '';
  do {
    const url = `${root(cfg)}/${path}?pageSize=300&mask.fieldPaths=par${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`;
    const d = await (await call(f, url, s)).json();
    for (const doc of Array.isArray(d?.documents) ? d.documents : []) if (typeof doc?.name === 'string') names.push(doc.name);
    token = typeof d?.nextPageToken === 'string' ? d.nextPageToken : '';
  } while (token);
  return names;
}

/** Nombre de personnes dans la liste partagée (moi compris). */
export async function countMembers(cfg: AuthConfig, s: Session, pid: string, f: Fetch): Promise<number> {
  return (await listNames(cfg, s, `partages/${pid}/membres`, f)).length;
}

/** Supprime pour tout le monde (créatrice seulement, RGPD) : les articles, puis les membres et la liste d'un coup. */
export async function deleteShare(cfg: AuthConfig, s: Session, pid: string, f: Fetch) {
  const articles = await listNames(cfg, s, `partages/${pid}/articles`, f);
  await commit(cfg, s, articles.map((name) => ({ delete: name })), f);
  const members = await listNames(cfg, s, `partages/${pid}/membres`, f);
  await commit(cfg, s, [...members.map((name) => ({ delete: name })), { delete: docName(cfg, `partages/${pid}`) }], f);
}
