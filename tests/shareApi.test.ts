import { describe, expect, it, vi } from 'vitest';
import { signInAnonymously } from '../src/lib/auth';
import { createShare, joinShare, readHeader, pullItems, pushChanges, leaveShare, deleteShare, ShareGoneError } from '../src/lib/share/api';
import type { ShoppingItem } from '../src/types';

// Partage en direct : les appels à Firestore (en direct par fetch, sans la bibliothèque Firebase).

const cfg = { projectId: 'listo-test', apiKey: 'cle-publique' };
const s = { uid: 'uidA', email: '', idToken: 'jeton', refreshToken: 'r', expiresAt: Date.now() + 3600_000 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
type Call = [string, RequestInit & { body?: string; headers: Record<string, string> }];
const mk = (impl: (url: string, init?: RequestInit) => Promise<Response>) => vi.fn(impl) as unknown as typeof fetch & { mock: { calls: Call[] } };
const ROOT = 'https://firestore.googleapis.com/v1/projects/listo-test/databases/(default)/documents';
const DOCS = 'projects/listo-test/databases/(default)/documents';
const PID = 'AbCdEfGhIjKlMnOpQrSt';
const CODE = 'a'.repeat(32);
const item = (id: string, p: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id, listId: 'L', name: 'Lait', category: 'dairy', quantity: 1, isCompleted: false, createdAt: 0, order: 0, updatedAt: 0, ...p,
});
const body = (c: Call) => JSON.parse(c[1].body ?? '{}');

describe('Identité sans e-mail', () => {
  it('crée une identité anonyme (aucune donnée personnelle)', async () => {
    const f = mk(async () => json({ idToken: 'j', refreshToken: 'r', localId: 'anon1', expiresIn: '3600' }));
    const got = await signInAnonymously(cfg, f, 1000);
    expect(f.mock.calls[0][0]).toBe('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=cle-publique');
    expect(body(f.mock.calls[0])).toEqual({ returnSecureToken: true });
    expect(got).toMatchObject({ uid: 'anon1', email: '', expiresAt: 1000 + 3600_000 });
  });

  it('partage pas encore ouvert dans la console = message clair', async () => {
    const f = mk(async () => json({ error: { message: 'ADMIN_ONLY_OPERATION' } }, 400));
    await expect(signInAnonymously(cfg, f)).rejects.toThrow('Le partage en direct n’est pas encore ouvert');
  });
});

describe('Créer et rejoindre', () => {
  it('créer : la liste, ma fiche membre et tous les articles d’un seul envoi, dates du serveur', async () => {
    const f = mk(async () => json({ writeResults: [] }));
    await createShare(cfg, s, PID, CODE, { title: 'Courses', color: '#5B8C6E', icon: 'basket' }, [item('i1'), item('i2')], f, 77);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(`${ROOT}:commit`);
    expect(init.headers.Authorization).toBe('Bearer jeton');
    const w = body(f.mock.calls[0]).writes;
    expect(w[0].update.name).toBe(`${DOCS}/partages/${PID}`);
    expect(w[0].update.fields).toEqual({
      t: { stringValue: 'Courses' }, c: { stringValue: '#5B8C6E' }, i: { stringValue: 'basket' },
      code: { stringValue: CODE }, par: { stringValue: 'uidA' }, cree: { integerValue: '77' },
    });
    expect(w[1].update).toEqual({ name: `${DOCS}/partages/${PID}/membres/uidA`, fields: { code: { stringValue: CODE }, depuis: { integerValue: '77' } } });
    expect(w[2].update.name).toBe(`${DOCS}/partages/${PID}/articles/i1`);
    expect(w[2].updateTransforms).toEqual([{ fieldPath: 'm', setToServerValue: 'REQUEST_TIME' }]);
    expect(w).toHaveLength(4);
  });

  it('une très grande liste part en plusieurs envois (500 écritures maximum chacun)', async () => {
    const f = mk(async () => json({}));
    await createShare(cfg, s, PID, CODE, { title: 'T', color: '#000000', icon: 'basket' }, Array.from({ length: 900 }, (_, n) => item(`i${n}`)), f);
    expect(f.mock.calls).toHaveLength(2);
    expect(body(f.mock.calls[0]).writes.length).toBeLessThanOrEqual(500);
    expect(body(f.mock.calls[1]).writes.length).toBe(902 - body(f.mock.calls[0]).writes.length);
  });

  it('rejoindre : déjà membre = rien à écrire ; sinon ma fiche membre avec le code', async () => {
    const deja = mk(async () => json({ name: 'x', fields: {} }));
    await joinShare(cfg, s, PID, CODE, deja, 5);
    expect(deja.mock.calls).toHaveLength(1);

    const f = mk(async (url) => (url.endsWith(`/partages/${PID}`) ? json({}, 403) : json({})));
    await joinShare(cfg, s, PID, CODE, f, 5);
    expect(f.mock.calls[1][0]).toBe(`${ROOT}:commit`);
    expect(body(f.mock.calls[1]).writes[0]).toEqual({
      update: { name: `${DOCS}/partages/${PID}/membres/uidA`, fields: { code: { stringValue: CODE }, depuis: { integerValue: '5' } } },
      currentDocument: { exists: false },
    });
  });

  it('mauvais code ou liste supprimée = message clair', async () => {
    const f = mk(async () => json({}, 403));
    await expect(joinShare(cfg, s, PID, CODE, f)).rejects.toThrow(ShareGoneError);
  });
});

describe('Recevoir', () => {
  it('lit l’en-tête et le nettoie (couleur, icône, titre piégés)', async () => {
    const f = mk(async () => json({ fields: { t: { stringValue: 'x'.repeat(100) }, c: { stringValue: 'red;}' }, i: { stringValue: '__proto__' }, par: { stringValue: 'uidA' } } }));
    expect(await readHeader(cfg, s, PID, f)).toEqual({ title: 'x'.repeat(60), color: '#5B8C6E', icon: 'basket', owner: true });
  });

  it('liste supprimée ou plus membre : ShareGoneError', async () => {
    await expect(readHeader(cfg, s, PID, mk(async () => json({}, 404)))).rejects.toThrow(ShareGoneError);
    await expect(readHeader(cfg, s, PID, mk(async () => json({}, 403)))).rejects.toThrow(ShareGoneError);
    await expect(readHeader(cfg, s, PID, mk(async () => json({}, 500)))).rejects.not.toThrow(ShareGoneError);
  });

  it('demande seulement les changements récents (avec une marge d’une minute) et rend le nouveau repère', async () => {
    const doc = (id: string, m: string) => ({ document: { name: `${DOCS}/partages/${PID}/articles/${id}`, fields: { n: { stringValue: 'Pain' }, m: { timestampValue: m } } } });
    const f = mk(async () => json([doc('a', '2026-12-04T10:00:01.5Z'), doc('__proto__', '2026-12-04T10:00:02Z'), { readTime: 'x' }, doc('b', '2026-12-04T10:00:03Z')]));
    const got = await pullItems(cfg, s, PID, '2026-12-04T10:00:00Z', f);
    expect(f.mock.calls[0][0]).toBe(`${ROOT}/partages/${PID}:runQuery`);
    const q = body(f.mock.calls[0]).structuredQuery;
    expect(q.from).toEqual([{ collectionId: 'articles' }]);
    expect(q.where.fieldFilter).toEqual({ field: { fieldPath: 'm' }, op: 'GREATER_THAN', value: { timestampValue: '2026-12-04T09:59:00.000Z' } });
    expect(got.items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(got.cursor).toBe('2026-12-04T10:00:03Z');
    // Sans repère : tout, et le repère ne recule jamais
    const vide = await pullItems(cfg, s, PID, undefined, mk(async () => json([{ readTime: 'x' }])));
    expect(vide).toEqual({ items: [], cursor: undefined });
  });
});

describe('Envoyer, quitter, supprimer', () => {
  it('envoie les articles changés et le nouveau nom, avec la date du serveur', async () => {
    const f = mk(async () => json({}));
    await pushChanges(cfg, s, PID, [item('i1', { deletedAt: 3 })], { title: 'Nouveau', color: '#000000', icon: 'basket' }, f);
    const w = body(f.mock.calls[0]).writes;
    expect(w[0]).toEqual({ update: { name: `${DOCS}/partages/${PID}`, fields: { t: { stringValue: 'Nouveau' }, c: { stringValue: '#000000' }, i: { stringValue: 'basket' } } }, updateMask: { fieldPaths: ['t', 'c', 'i'] } });
    expect(w[1].update.fields.s).toEqual({ booleanValue: true });
    expect(w[1].updateTransforms).toEqual([{ fieldPath: 'm', setToServerValue: 'REQUEST_TIME' }]);
  });

  it('rien à envoyer = aucun appel', async () => {
    const f = mk(async () => json({}));
    await pushChanges(cfg, s, PID, [], undefined, f);
    expect(f).not.toHaveBeenCalled();
  });

  it('quitter efface seulement ma fiche membre', async () => {
    const f = mk(async () => json({}));
    await leaveShare(cfg, s, PID, f);
    expect(f.mock.calls[0][0]).toBe(`${ROOT}/partages/${PID}/membres/uidA`);
    expect(f.mock.calls[0][1].method).toBe('DELETE');
  });

  it('supprimer pour tout le monde : les articles, puis les membres et la liste', async () => {
    const f = mk(async (url) => {
      if (url.includes('/articles?')) return json({ documents: [{ name: `${DOCS}/partages/${PID}/articles/a1` }] });
      if (url.includes('/membres?')) return json({ documents: [{ name: `${DOCS}/partages/${PID}/membres/uidB` }, { name: `${DOCS}/partages/${PID}/membres/uidA` }] });
      return json({});
    });
    await deleteShare(cfg, s, PID, f);
    const commits = f.mock.calls.filter((c) => c[0].endsWith(':commit')).map((c) => body(c).writes.map((w: { delete: string }) => w.delete.split('/').slice(-2).join('/')));
    expect(commits).toEqual([['articles/a1'], ['membres/uidB', 'membres/uidA', `partages/${PID}`]]);
  });
});
