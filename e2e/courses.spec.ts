import { test, expect, ouvrirAccueil } from './outils';

// Le parcours de tous les jours : ajouter des articles, passer en mode Magasin, cocher, terminer.
test('faire ses courses de bout en bout', async ({ page, erreurs }) => {
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();

  const saisie = page.getByLabel('Ajouter un article');
  await saisie.fill('Lait (bio)');
  await saisie.press('Enter');
  await saisie.fill('pommes 2 kg');
  await saisie.press('Enter');
  await expect(page.getByRole('button', { name: 'Cocher Lait' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cocher pommes' })).toBeVisible();

  // Mode Magasin
  await page.getByRole('button', { name: 'Magasin' }).click();
  await expect(page.getByRole('button', { name: 'Magasin' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Cocher Lait' }).click();
  await expect(page.getByRole('button', { name: 'Remettre Lait' })).toBeVisible();

  // Les articles restent après un rechargement (ils sont bien enregistrés dans le téléphone)
  // (au rechargement, l'appli revient à l'accueil : c'est voulu)
  await page.reload();
  await expect(page.getByRole('button', { name: /Courses de la semaine 1 article à prendre/ })).toBeVisible();
  await page.getByText('Courses de la semaine').click();
  await expect(page.getByRole('button', { name: 'Cocher pommes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remettre Lait' })).toBeVisible();

  expect(erreurs).toEqual([]);
});
