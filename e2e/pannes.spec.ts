import { test, expect, ouvrirAccueil, ecrireDansLaBase } from './outils';

// Pannes volontaires : une donnée abîmée ne doit faire tomber QUE sa zone, jamais toute l'appli.
test('favori abîmé : seule la zone Favoris tombe, le reste marche', async ({ page }) => {
  await ouvrirAccueil(page);
  await ecrireDansLaBase(page, 'favorites', [{ id: 'F', title: 'Fav cassé', color: '#000', items: null, createdAt: 1, updatedAt: 1 }]);
  await page.reload();

  await expect(page.getByText("« Favoris » n'a pas pu s'afficher.")).toBeVisible();
  await expect(page.getByText('Mes listes')).toBeVisible();
  await page.getByText('Courses de la semaine').click();
  await page.getByLabel('Ajouter un article').fill('Pain');
  await page.getByLabel('Ajouter un article').press('Enter');
  await expect(page.getByRole('button', { name: 'Cocher Pain' })).toBeVisible();
});

test('carte de fidélité abîmée : les autres cartes restent visibles', async ({ page }) => {
  await ouvrirAccueil(page);
  await ecrireDansLaBase(page, 'cards', [
    { id: 'a', name: 12345, color: '#000', number: '1', createdAt: 1, updatedAt: 1 },
    { id: 'b', name: 'Lidl', color: '#000', number: '2', createdAt: 1, updatedAt: 1 },
  ]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Afficher la carte Lidl' })).toBeVisible();
  await expect(page.getByText('Courses de la semaine')).toBeVisible();
});

test('action ratée en arrière-plan : un message prévient au lieu du silence', async ({ page }) => {
  await ouvrirAccueil(page);
  await page.evaluate(() => { void Promise.reject(new Error('panne volontaire')); });
  await expect(page.getByText("Oups, ça n'a pas marché. Réessaie.")).toBeVisible();
});

test('stockage refusé (navigation privée, mémoire pleine) : l’appli s’ouvre quand même', async ({ page, erreurs }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Plein', 'QuotaExceededError'); };
  });
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();
  await expect(page.getByLabel('Ajouter un article')).toBeVisible();
  expect(erreurs).toEqual([]);
});
