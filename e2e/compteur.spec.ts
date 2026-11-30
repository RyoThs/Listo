import { test, expect } from './outils';

// Écran « Compteur » (réservé à Yoann) : « Actualiser » montre toujours un signe, et une panne réseau donne un message.
// Le serveur est simulé : aucun appel au vrai projet.
test('Actualiser : heure qui change, nouveau chiffre, panne expliquée', async ({ page, context, erreurs }) => {
  await context.addInitScript(() => localStorage.setItem('listo-compteur-admin-v1', JSON.stringify({
    uid: 'u', email: 'essai@test.fr', idToken: 't', refreshToken: 'r', expiresAt: Date.now() + 3600e3,
  })));
  let ios = 1;
  let panne = false;
  let lectures = 0;
  await context.route('https://firestore.googleapis.com/**', async (r) => {
    if (panne) return r.abort('internetdisconnected');
    lectures++;
    const cetteSemaine = r.request().url().endsWith('2026-11-23');
    return r.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ fields: { ios: { integerValue: String(cetteSemaine ? ios : 0) } } }) });
  });
  await page.clock.install({ time: new Date(2026, 10, 29, 10, 0, 0) });
  await page.goto('./');
  await page.getByRole('button', { name: 'Compteur' }).click();

  const heure = page.getByRole('status').filter({ hasText: 'Mis à jour' });
  await expect(heure).toHaveText(/^Mis à jour à \d\d:\d\d:\d\d$/);
  const t1 = await heure.innerText();

  await page.clock.runFor(5000);
  const avant = lectures;
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await expect(heure).not.toHaveText(t1);
  expect(lectures - avant).toBe(8); // les 8 semaines sont relues

  ios = 2;
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await expect(page.getByLabel('2 personnes cette semaine')).toBeVisible();

  panne = true;
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await expect(page.getByRole('alert')).toHaveText('Lecture impossible (réseau ?)');
  await expect(page.getByLabel('2 personnes cette semaine')).toBeVisible(); // les chiffres restent
  await expect(page.getByRole('button', { name: 'Actualiser' })).toBeEnabled();
  expect(erreurs).toEqual([]);
});
