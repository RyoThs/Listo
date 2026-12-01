import { test, expect } from './outils';

// Lien « Ouvrir dans LISTO » reçu par message : la liste s'ajoute ; un lien abîmé ou piégé donne un message.
const lien = (donnees: unknown) =>
  './#liste=' + Buffer.from(JSON.stringify(donnees)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

test('ouvrir un lien reçu ajoute la liste, une seule fois', async ({ page, erreurs }) => {
  await page.goto(lien({ v: 1, t: 'Apéro chez Léa', c: '#5B8C6E', i: 'basket', a: [['Chips', 2, '', 'other'], ['Tomates cerises', 1, 'kg', 'produce', 'bio']] }));
  const fenetre = page.getByRole('dialog', { name: 'Liste reçue' });
  await expect(fenetre.getByText('Chips')).toBeVisible();
  await fenetre.getByRole('button', { name: 'Ajouter à mes listes' }).click();
  await expect(page.getByRole('button', { name: 'Cocher Tomates cerises' })).toBeVisible();

  // Le lien est effacé de l'adresse : recharger n'ajoute pas la liste une 2e fois
  expect(page.url()).not.toContain('#liste=');
  await page.reload();
  await expect(page.getByText('Apéro chez Léa')).toHaveCount(1);
  expect(erreurs).toEqual([]);
});

test('lien abîmé : message clair, l’appli reste utilisable', async ({ page, erreurs }) => {
  await page.goto('./#liste=abime!!');
  await page.goto('./#liste=eyJ2IjoxLCJ0IjoiQ291cn');
  await expect(page.getByText(/Ce lien de liste est abîmé/)).toBeVisible();
  await expect(page.getByText('Courses de la semaine')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('lien piégé (__proto__, code dans le nom) : rien d’exécuté, le texte reste du texte', async ({ page, erreurs }) => {
  let alerte = false;
  page.on('dialog', (d) => { alerte = true; void d.dismiss(); });
  await page.goto(lien({ v: 1, t: '<img src=x onerror=alert(1)>', c: 'red', i: '__proto__', __proto__: { pirate: true },
    a: [['<script>alert(1)</script>', 1, '', '__proto__'], ['Pain', 1, '', 'bakery']] }));
  const fenetre = page.getByRole('dialog', { name: 'Liste reçue' });
  await expect(fenetre.getByText('Pain')).toBeVisible();
  await fenetre.getByRole('button', { name: 'Ajouter à mes listes' }).click();
  await expect(page.getByRole('button', { name: 'Cocher Pain' })).toBeVisible();
  expect(await page.evaluate(() => ({} as Record<string, unknown>).pirate)).toBeUndefined();
  expect(alerte).toBe(false);
  expect(erreurs).toEqual([]);
});
