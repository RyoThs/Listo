import { test, expect, ouvrirAccueil } from './outils';

// Au magasin, sans réseau : l'appli doit se rouvrir et enregistrer les articles.
test('sans internet : l’appli se rouvre et on peut ajouter un article', async ({ page, context }) => {
  await ouvrirAccueil(page);
  await page.evaluate(() => navigator.serviceWorker.ready); // l'appli est rangée dans le téléphone
  await context.setOffline(true);
  await page.reload();
  await page.getByText('Courses de la semaine').click();
  await page.getByLabel('Ajouter un article').fill('Beurre');
  await page.getByLabel('Ajouter un article').press('Enter');
  await expect(page.getByRole('button', { name: 'Cocher Beurre' })).toBeVisible();
});
