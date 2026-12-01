import { test, expect, ouvrirAccueil } from './outils';
import type { Page } from '@playwright/test';

// Mode Magasin : panier en direct, bilan en sortant, « Retirer les articles pris » + Annuler, historique.
async function ajouter(page: Page, ...noms: string[]) {
  const saisie = page.getByLabel('Ajouter un article');
  for (const n of noms) { await saisie.fill(n); await saisie.press('Enter'); }
  await expect(page.getByRole('button', { name: `Cocher ${noms.at(-1)}` })).toBeVisible();
}

test('courses au magasin : panier, bilan, retirer puis annuler, historique', async ({ page, erreurs }) => {
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();
  await ajouter(page, 'Lait', 'Pain', 'Beurre');

  await page.getByRole('button', { name: 'Magasin' }).click();
  await expect(page.getByText('0 / 3 articles')).toBeVisible();
  await page.getByRole('button', { name: 'Cocher Lait' }).click();
  await page.getByRole('button', { name: 'Cocher Pain' }).click();
  await expect(page.getByText('2 / 3 articles')).toBeVisible();

  // Sortir du mode Magasin → bilan
  await page.getByRole('button', { name: 'Magasin' }).click();
  const bilan = page.getByRole('dialog', { name: 'Bilan des courses' });
  await expect(bilan).toBeVisible();
  await expect(bilan.getByText('Courses terminées')).toBeVisible();
  await expect(bilan.getByText('Pas pris (1)', { exact: false })).toBeVisible();
  await expect(bilan.getByText('Beurre')).toBeVisible();

  await bilan.getByRole('button', { name: 'Retirer les articles pris' }).click();
  await expect(page.getByText('2 articles pris retirés')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remettre Lait' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('button', { name: 'Remettre Lait' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remettre Pain' })).toBeVisible();

  // Historique sur l'accueil
  await page.getByRole('button', { name: 'Retour aux listes' }).click();
  await page.getByRole('button', { name: /courses passées/i }).click();
  await expect(page.getByRole('dialog', { name: 'Mes courses passées' }).getByText('Courses de la semaine')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('aller-retour dans le mode Magasin sans rien cocher : pas de bilan', async ({ page }) => {
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();
  await ajouter(page, 'Lait');
  await page.getByRole('button', { name: 'Magasin' }).click();
  await page.getByRole('button', { name: 'Magasin' }).click();
  await expect(page.getByRole('button', { name: 'Magasin' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('dialog', { name: 'Bilan des courses' })).toHaveCount(0);
});
