import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/db/db';
import * as A from '../src/db/actions';
import { applyRemote, collectOutgoing, dropOps, markShared, unmarkShared, createListFromLive } from '../src/db/liveShare';
import type { RemoteItem } from '../src/lib/share/codec';

// Partage en direct : ce que fait le téléphone avec les changements reçus et à envoyer.

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const remote = (p: Partial<RemoteItem>): RemoteItem => ({
  id: 'r1', name: 'Lait', category: 'dairy', quantity: 1, isCompleted: false, order: 0, deleted: false,
  m: '2026-12-04T10:00:00Z', ...p,
});

async function sharedList() {
  const l = await A.createList({ title: 'Famille', color: '#000' });
  await markShared(l.id, { shareId: 'P'.repeat(20), owner: true });
  return l;
}

describe('Changements reçus', () => {
  it('ajoute, modifie et supprime les articles reçus, sans les renvoyer', async () => {
    const l = await sharedList();
    await db.syncQueue.clear();
    await applyRemote(l.id, [remote({ id: 'r1' }), remote({ id: 'r2', name: 'Pain', category: 'bakery' })]);
    expect((await A.getActiveItems(l.id)).map((i) => i.name).sort()).toEqual(['Lait', 'Pain']);

    await applyRemote(l.id, [remote({ id: 'r1', isCompleted: true, quantity: 3 }), remote({ id: 'r2', deleted: true })]);
    const items = await A.getActiveItems(l.id);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'r1', isCompleted: true, quantity: 3, listId: l.id });
    expect(await db.syncQueue.count()).toBe(0); // rien à renvoyer : ça vient d'en ligne
  });

  it('garde mon changement pas encore envoyé (il partira juste après)', async () => {
    const l = await sharedList();
    await applyRemote(l.id, [remote({ id: 'r1' })]);
    await A.toggleItem('r1'); // je coche, pas encore envoyé
    await applyRemote(l.id, [remote({ id: 'r1', isCompleted: false, name: 'Lait entier' })]);
    expect((await db.items.get('r1'))).toMatchObject({ isCompleted: true, name: 'Lait' });
  });

  it('n’abîme jamais un article d’une autre liste (même identifiant piégé)', async () => {
    const l = await sharedList();
    const autre = await A.createList({ title: 'Perso', color: '#111' });
    const mien = await A.addItem(autre.id, { name: 'Café' });
    await applyRemote(l.id, [remote({ id: mien!.id, name: 'Piraté' })]);
    expect((await db.items.get(mien!.id))).toMatchObject({ name: 'Café', listId: autre.id });
  });

  it('une suppression reçue pour un article inconnu ne crée rien', async () => {
    const l = await sharedList();
    await applyRemote(l.id, [remote({ id: 'fantome', deleted: true })]);
    expect(await db.items.count()).toBe(0);
  });
});

describe('Changements à envoyer', () => {
  it('regroupe les changements des listes partagées et jette ceux des autres', async () => {
    const l = await sharedList();
    const perso = await A.createList({ title: 'Perso', color: '#111' });
    const lait = await A.addItem(l.id, { name: 'Lait' });
    await A.addItem(perso.id, { name: 'Café' });
    await A.updateList(l.id, { title: 'Famille Roques' });

    const out = await collectOutgoing();
    expect(out.shares).toHaveLength(1);
    expect(out.shares[0]).toMatchObject({ shareId: 'P'.repeat(20), listId: l.id, header: { title: 'Famille Roques' } });
    expect(out.shares[0].items.map((i) => i.id)).toEqual([lait!.id]);
    expect(out.drop.length).toBeGreaterThan(0); // Café, la liste Perso…
    await dropOps([...out.drop, ...out.shares[0].opIds]);
    expect(await db.syncQueue.count()).toBe(0);
  });

  it('un changement fait pendant l’envoi n’est pas perdu', async () => {
    const l = await sharedList();
    const lait = await A.addItem(l.id, { name: 'Lait' });
    const out = await collectOutgoing();
    await A.toggleItem(lait!.id); // pendant l'envoi
    await dropOps(out.shares[0].opIds);
    expect(await db.syncQueue.where('recordId').equals(lait!.id).count()).toBe(1);
  });
});

describe('Rejoindre et quitter', () => {
  it('crée la liste reçue d’un coup, marquée partagée', async () => {
    const list = await createListFromLive({ title: 'Courses Alice', color: '#123456', icon: 'basket' },
      [remote({ id: 'r1' }), remote({ id: 'r2', name: 'Vieux', deleted: true })], { shareId: 'Q'.repeat(20), owner: false });
    expect(list).toMatchObject({ title: 'Courses Alice', shareId: 'Q'.repeat(20), shareOwner: false });
    expect((await A.getActiveItems(list.id)).map((i) => i.name)).toEqual(['Lait']);
    expect(await db.syncQueue.count()).toBe(0);
  });

  it('quitter garde la liste sur le téléphone, sans le partage', async () => {
    const l = await sharedList();
    await unmarkShared(l.id);
    const got = await db.lists.get(l.id);
    expect(got?.shareId).toBeUndefined();
    expect(got?.title).toBe('Famille');
  });
});
