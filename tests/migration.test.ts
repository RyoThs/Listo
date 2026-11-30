import { describe, it, expect, afterEach } from 'vitest';
import Dexie from 'dexie';
import { ListoDB } from '../src/db/db';

// Un téléphone resté sur une ancienne version de LISTO reçoit la nouvelle :
// ses listes, articles, favoris et cartes doivent toujours être là après la mise à jour.

const NOM = 'listo-migration-test';

// Les « plans » de la base tels qu'ils étaient dans les anciennes versions (copie figée volontaire :
// ce test doit continuer à décrire le passé même si db.ts change).
const PLAN_V1 = {
  lists: 'id, createdAt, updatedAt',
  items: 'id, listId, updatedAt',
  suggestions: 'key, count, lastUsed',
  syncQueue: '++id, recordId, at',
};
const PLAN_V2 = { ...PLAN_V1, favorites: 'id, updatedAt, sourceListId' };
const PLAN_V3 = { ...PLAN_V2, cards: 'id, updatedAt' };

/** Ouvre la base comme le faisait une ancienne version de l'appli. */
function ancienneBase(version: 1 | 3): Dexie {
  const old = new Dexie(NOM);
  old.version(1).stores(PLAN_V1);
  if (version >= 3) {
    old.version(2).stores(PLAN_V2);
    old.version(3).stores(PLAN_V3);
  }
  return old;
}

const liste = { id: 'L1', title: 'Courses de Yoann', color: '#5B8C6E', createdAt: 1, updatedAt: 1, sortMode: 'category' };
const article = {
  id: 'A1', listId: 'L1', name: 'Lait', category: 'dairy', quantity: 2,
  isCompleted: false, createdAt: 1, order: 0, updatedAt: 1,
};
const suggestion = { key: 'lait', name: 'Lait', category: 'dairy', count: 5, lastUsed: 1 };

let ouverte: Dexie | null = null;
afterEach(async () => {
  ouverte?.close();
  ouverte = null;
  await Dexie.delete(NOM);
});

describe('Mise à jour de la base sur un ancien téléphone', () => {
  it('version 1 → actuelle : listes, articles et suggestions sont gardés', async () => {
    const old = ancienneBase(1);
    await old.table('lists').add(liste);
    await old.table('items').add(article);
    await old.table('suggestions').add(suggestion);
    old.close();

    const db = new ListoDB(NOM);
    ouverte = db;
    await db.open();

    expect(await db.lists.toArray()).toEqual([liste]); // pas de 2e liste « de départ » ajoutée
    expect(await db.items.toArray()).toEqual([article]);
    expect(await db.suggestions.get('lait')).toEqual(suggestion);
    // Les nouvelles tables existent et sont vides
    expect(await db.favorites.count()).toBe(0);
    expect(await db.cards.count()).toBe(0);
    expect(await db.trips.count()).toBe(0);
    expect(await db.products.count()).toBe(0);
  });

  it('version 3 → actuelle : favoris gardés, cartes gardées sans leur ancienne photo', async () => {
    const old = ancienneBase(3);
    await old.table('lists').add(liste);
    await old.table('favorites').add({
      id: 'F1', title: 'Semaine', color: '#000', items: [{ name: 'Pain', category: 'bakery', quantity: 1 }],
      createdAt: 1, updatedAt: 1,
    });
    await old.table('cards').add({ id: 'C1', name: 'Carrefour', color: '#00f', number: '1234567890123', photo: 'data:image/jpeg;base64,AAAA', createdAt: 1, updatedAt: 1 });
    old.close();

    const db = new ListoDB(NOM);
    ouverte = db;
    await db.open();

    expect(await db.lists.count()).toBe(1);
    const fav = await db.favorites.get('F1');
    expect(fav?.items).toEqual([{ name: 'Pain', category: 'bakery', quantity: 1 }]);
    const carte = (await db.cards.get('C1')) as unknown as Record<string, unknown>;
    expect(carte).toMatchObject({ name: 'Carrefour', number: '1234567890123' });
    expect(carte).not.toHaveProperty('photo');
  });

  it('nouveau téléphone : une seule liste de départ est créée', async () => {
    const db = new ListoDB(NOM);
    ouverte = db;
    await db.open();
    const lists = await db.lists.toArray();
    expect(lists.map((l) => l.title)).toEqual(['Courses de la semaine']);
  });
});
