import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/db/db';
import * as A from '../src/db/actions';
import { deleteShare } from '../src/lib/share/api';
import { readSession } from '../src/lib/auth';
import { memberCount, startSharing, joinFromInvite, syncShares, stopSharing, deleteForEveryone, inviteLinkFor, SHARE_SESSION_KEY, type ShareDeps } from '../src/lib/share/engine';

// Le moteur du partage en direct, branché sur un faux Firestore (en mémoire) qui applique les mêmes idées que les règles.

const PROJ = 'projects/listo-test/databases/(default)/documents/';
type Doc = { fields: Record<string, any> };

/** Faux serveur Firestore minimal : documents en mémoire, membres vérifiés, date du serveur qui avance. */
function fakeFirestore() {
  const docs = new Map<string, Doc>();
  let clock = Date.parse('2026-12-04T10:00:00Z');
  let anon = 0;
  const tokenUid = (init?: RequestInit) => String((init?.headers as any)?.Authorization ?? '').replace('Bearer tok-', '');
  const member = (pid: string, uid: string) => docs.has(`partages/${pid}/membres/${uid}`);
  const res = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('accounts:signUp')) { anon++; return res({ localId: `anon${anon}`, idToken: `tok-anon${anon}`, refreshToken: 'r', expiresIn: '3600' }); }
    const uid = tokenUid(init);
    const path = url.split('/documents')[1]?.replace(/^\//, '') ?? '';
    if (path === ':commit') {
      for (const w of JSON.parse(String(init?.body)).writes) {
        const name = String(w.update?.name ?? w.delete).replace(PROJ, '');
        const pid = name.split('/')[1];
        if (w.delete) { docs.delete(name); continue; }
        const isNewMember = name.includes('/membres/');
        if (!isNewMember && !name.match(/^partages\/[^/]+$/) && !member(pid, uid)) return res({}, 403);
        if (isNewMember && docs.get(`partages/${pid}`) && docs.get(`partages/${pid}`)!.fields.code.stringValue !== w.update.fields.code.stringValue) return res({}, 403);
        const fields = { ...(w.updateMask ? docs.get(name)?.fields : {}), ...w.update.fields };
        if (w.updateTransforms) fields.m = { timestampValue: new Date((clock += 1000)).toISOString() };
        docs.set(name, { fields });
      }
      return res({});
    }
    const [, pid, rest] = path.match(/^partages\/([^/:?]+)(.*)$/) ?? [];
    if (!pid || !member(pid, uid)) return res({}, 403);
    if (rest === ':runQuery') {
      const q = JSON.parse(String(init?.body)).structuredQuery;
      const after = q.where ? Date.parse(q.where.fieldFilter.value.timestampValue) : -Infinity;
      return res([...docs].filter(([k, d]) => k.startsWith(`partages/${pid}/articles/`) && Date.parse(d.fields.m.timestampValue) > after)
        .map(([k, d]) => ({ document: { name: PROJ + k, fields: d.fields } })));
    }
    if (rest === '') return docs.has(`partages/${pid}`) ? res(docs.get(`partages/${pid}`)) : res({}, 404);
    if (rest.startsWith('/membres/') && init?.method === 'DELETE') { docs.delete(path); return res({}); }
    const coll = rest.match(/^\/(articles|membres)\?/)?.[1];
    if (coll) return res({ documents: [...docs.keys()].filter((k) => k.startsWith(`partages/${pid}/${coll}/`)).map((k) => ({ name: PROJ + k })) });
    return res({}, 400);
  });
  return { f: f as unknown as typeof fetch, docs };
}

const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const deps = (f: typeof fetch): ShareDeps => ({ cfg: { projectId: 'listo-test', apiKey: 'k' }, f, store: memStore(), appUrl: 'https://ryoths.github.io/Listo/' });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('Partage en direct de bout en bout (deux téléphones, un faux serveur)', () => {
  it('Alice partage, Bob rejoint, les changements passent dans les deux sens', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E', icon: 'basket' });
    await A.addItem(l.id, { name: 'Lait' });

    const link = await startSharing(l.id, alice);
    expect(link).toMatch(/^https:\/\/ryoths\.github\.io\/Listo\/#rejoindre=[A-Za-z0-9]{20}\.[0-9a-f]{32}$/);
    expect(await inviteLinkFor(l.id, alice)).toBe(link);
    expect(alice.store.getItem(SHARE_SESSION_KEY)).toContain('anon1');
    expect(await db.syncQueue.count()).toBe(0);

    // Bob : un autre téléphone (on simule en vidant la base locale)
    const pid = link.split('=')[1].split('.')[0];
    const code = link.split('.').pop()!;
    await db.delete(); await db.open();
    const bob = deps(server.f);
    const bl = await joinFromInvite({ pid, code }, bob);
    expect(bl).toMatchObject({ title: 'Famille', shareId: pid, shareOwner: false, shareCode: code });
    expect((await A.getActiveItems(bl.id)).map((i) => i.name)).toEqual(['Lait']);

    // Bob ajoute du pain : il part au serveur
    await A.addItem(bl.id, { name: 'Pain' });
    expect(await syncShares(bob)).toMatchObject({ status: 'ok' });
    expect([...server.docs.values()].some((d) => d.fields.n?.stringValue === 'Pain')).toBe(true);
    expect(await db.syncQueue.count()).toBe(0);

    // Rejoindre deux fois le même lien : la même liste, pas de doublon
    expect((await joinFromInvite({ pid, code }, bob)).id).toBe(bl.id);
  });

  it('reçoit les changements des autres', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E' });
    const link = await startSharing(l.id, alice);
    const pid = link.split('=')[1].split('.')[0];
    // Quelqu'un d'autre a ajouté « Œufs » en ligne
    server.docs.set(`partages/${pid}/articles/x1`, { fields: { n: { stringValue: 'Œufs' }, q: { integerValue: '6' }, k: { booleanValue: false }, s: { booleanValue: false }, o: { doubleValue: 0 }, m: { timestampValue: '2026-12-04T11:00:00Z' } } });
    const r = await syncShares(alice);
    expect(r).toMatchObject({ status: 'ok', changed: 1 });
    expect((await A.getActiveItems(l.id)).map((i) => [i.name, i.quantity])).toEqual([['Œufs', 6]]);
    expect((await db.lists.get(l.id))?.shareCursor).toBe('2026-12-04T11:00:00Z');
  });

  it('liste supprimée par la créatrice : chez Bob elle redevient une liste normale, et on le dit', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E' });
    await A.addItem(l.id, { name: 'Lait' });
    const link = await startSharing(l.id, alice);
    const [pid] = link.split('=')[1].split('.');
    await deleteForEveryone(l.id, alice); // d'abord vérifier la suppression chez Alice…
    expect([...server.docs.keys()].filter((k) => k.includes(pid))).toEqual([]);
    expect((await db.lists.get(l.id))?.shareId).toBeUndefined();

    // …puis le cas de Bob, sur son propre téléphone : Alice repartage, Bob rejoint, Alice supprime.
    const link2 = await startSharing(l.id, alice);
    const [pid2, code2] = link2.split('=')[1].split('.');
    await db.delete(); await db.open();
    const bob = deps(server.f);
    const bl = await joinFromInvite({ pid: pid2, code: code2 }, bob);
    await deleteShare(alice.cfg, readSession(alice.store, SHARE_SESSION_KEY)!, pid2, server.f);

    const r = await syncShares(bob);
    expect(r.removed).toEqual(['Famille']);
    expect((await db.lists.get(bl.id))?.shareId).toBeUndefined();
    expect(await A.getActiveItems(bl.id)).toHaveLength(1); // la liste et ses articles restent sur le téléphone
  });

  it('arrêter sur ce téléphone : la fiche membre part, la liste reste', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E' });
    const link = await startSharing(l.id, alice);
    const [pid, code] = link.split('=')[1].split('.');
    await db.delete(); await db.open(); // téléphone de Bob
    const bob = deps(server.f);
    const bl = await joinFromInvite({ pid, code }, bob);
    expect(server.docs.has(`partages/${pid}/membres/anon2`)).toBe(true);
    await stopSharing(bl.id, bob);
    expect(server.docs.has(`partages/${pid}/membres/anon1`)).toBe(true); // Alice reste
    expect(server.docs.has(`partages/${pid}/membres/anon2`)).toBe(false);
    expect((await db.lists.get(bl.id))?.shareId).toBeUndefined();
  });

  it('sans réseau : rien n’est perdu, le changement attend', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E' });
    await startSharing(l.id, alice);
    await A.addItem(l.id, { name: 'Beurre' });
    const coupe = { ...alice, f: (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch };
    expect(await syncShares(coupe)).toMatchObject({ status: 'offline' });
    expect(await db.syncQueue.count()).toBe(1);
    expect(await syncShares(alice)).toMatchObject({ status: 'ok' });
    expect(await db.syncQueue.count()).toBe(0);
  });

  it('compte les personnes de la liste partagée (moi compris)', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E' });
    expect(await memberCount(l.id, alice)).toBeNull(); // pas partagée : rien à compter, aucun appel
    expect(server.f).not.toHaveBeenCalled();
    const link = await startSharing(l.id, alice);
    expect(await memberCount(l.id, alice)).toBe(1);
    const [pid, code] = link.split('=')[1].split('.');
    server.docs.set(`partages/${pid}/membres/anonX`, { fields: { code: { stringValue: code } } });
    expect(await memberCount(l.id, alice)).toBe(2);
  });

  it('retient le nombre de personnes pour l’accueil (création, entrée, synchro)', async () => {
    const server = fakeFirestore();
    const alice = deps(server.f);
    const l = await A.createList({ title: 'Famille', color: '#5B8C6E' });
    const link = await startSharing(l.id, alice);
    expect((await db.lists.get(l.id))?.shareMembers).toBe(1);
    const [pid, code] = link.split('=')[1].split('.');
    server.docs.set(`partages/${pid}/membres/anonX`, { fields: { code: { stringValue: code } } });
    await syncShares(alice, { withHeader: false });
    expect((await db.lists.get(l.id))?.shareMembers).toBe(1); // pas relu à chaque fois (économie)
    await syncShares(alice);
    expect((await db.lists.get(l.id))?.shareMembers).toBe(2);
    // Bob, sur son téléphone : le nombre est connu dès qu'il rejoint
    await db.delete(); await db.open();
    const bl = await joinFromInvite({ pid, code }, deps(server.f));
    expect(bl.shareMembers).toBe(3);
  });

  it('aucune liste partagée : aucun appel au réseau, la file d’attente est vidée', async () => {
    const server = fakeFirestore();
    const l = await A.createList({ title: 'Perso', color: '#000' });
    await A.addItem(l.id, { name: 'Café' });
    expect(await syncShares(deps(server.f))).toMatchObject({ status: 'idle' });
    expect(server.f).not.toHaveBeenCalled();
    expect(await db.syncQueue.count()).toBe(0);
  });
});
