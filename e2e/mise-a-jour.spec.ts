import { test, expect } from './outils';

// Un téléphone resté sur la toute première version de LISTO (base version 1) reçoit la nouvelle appli :
// dans le VRAI navigateur, ses listes et articles doivent toujours être là.
test('mise à jour depuis la version 1 : les données sont gardées', async ({ page, erreurs }) => {
  // Une page du même site SANS l'appli, pour fabriquer l'ancienne base avant que l'appli ne démarre.
  await page.goto('./manifest.webmanifest');
  await page.evaluate(() => new Promise<void>((ok, ko) => {
    const q = indexedDB.open('listo', 10); // Dexie multiplie le numéro par 10 : version 1 = 10
    q.onupgradeneeded = () => {
      const d = q.result;
      d.createObjectStore('lists', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      d.createObjectStore('items', { keyPath: 'id' }).createIndex('listId', 'listId');
      d.createObjectStore('suggestions', { keyPath: 'key' });
      d.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
    };
    q.onerror = () => ko(q.error);
    q.onsuccess = () => {
      const tx = q.result.transaction(['lists', 'items'], 'readwrite');
      tx.objectStore('lists').put({ id: 'L1', title: 'Liste de 2025', color: '#5B8C6E', createdAt: 1, updatedAt: 1, sortMode: 'category' });
      tx.objectStore('items').put({ id: 'A1', listId: 'L1', name: 'Café', category: 'other', quantity: 1, isCompleted: false, createdAt: 1, order: 0, updatedAt: 1 });
      tx.oncomplete = () => { q.result.close(); ok(); };
    };
  }));

  await page.goto('./');
  await expect(page.getByText('Liste de 2025')).toBeVisible();
  await expect(page.getByText('Courses de la semaine')).toHaveCount(0); // pas de liste « de départ » en plus
  await page.getByText('Liste de 2025').click();
  await expect(page.getByRole('button', { name: 'Cocher Café' })).toBeVisible();
  // Les nouveautés marchent sur l'ancienne base (table des cartes créée par la mise à jour)
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Ajouter une carte de fidélité' })).toBeVisible();
  expect(erreurs).toEqual([]);
});
