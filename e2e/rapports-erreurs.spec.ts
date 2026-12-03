import { test, expect, ouvrirAccueil } from './outils';

// Rapports d'erreurs (v0.17.0) : notés sur le téléphone ; envoyés SEULEMENT avec un compte et la case cochée.
// Le serveur est simulé : aucun appel au vrai projet. Les erreurs sont provoquées exprès (pas de « erreurs » vide ici).

const provoquerErreur = (page: import('@playwright/test').Page, texte: string) =>
  page.evaluate((t) => { setTimeout(() => { throw new Error(t); }); }, texte);

test('sans compte : l’erreur est notée sur le téléphone, rien ne part', async ({ page, context }) => {
  const envois: string[] = [];
  await context.route('https://firestore.googleapis.com/**', (r) => { envois.push(r.request().url()); return r.fulfill({ status: 200, body: '{}' }); });
  await ouvrirAccueil(page);
  await provoquerErreur(page, 'essai e2e sans compte');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('listo-erreurs-v1') ?? '')).toContain('essai e2e sans compte');
  await page.waitForTimeout(4000);                                // l'envoi est tenté 3 s après une erreur
  expect(envois.filter((u) => u.includes('/documents/erreurs'))).toEqual([]);
});

test('compte + case cochée : le rapport part, avec seulement les champs prévus', async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem('listo-compte-v1', JSON.stringify({
    uid: 'essai-uid', email: 'essai@test.fr', idToken: 'jeton-essai', refreshToken: 'r', expiresAt: Date.now() + 3600e3, verified: true,
  })));
  const rapports: Record<string, unknown>[] = [];
  await context.route('https://firestore.googleapis.com/**', (r) => {
    if (r.request().url().includes('/documents/erreurs') && r.request().method() === 'POST') rapports.push(JSON.parse(r.request().postData() ?? '{}').fields);
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await context.route(/identitytoolkit|securetoken/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ouvrirAccueil(page);

  await page.getByRole('button', { name: /^Sauvegarde/ }).click();
  const caseRapports = page.getByRole('checkbox', { name: /Envoyer les rapports d’erreur/ });
  await expect(caseRapports).not.toBeChecked();                   // désactivée par défaut
  await caseRapports.check();
  await expect(caseRapports).toBeChecked();

  await provoquerErreur(page, 'essai e2e avec compte');
  await expect.poll(() => rapports.length, { timeout: 10_000 }).toBeGreaterThan(0);
  const r = rapports.find((x) => JSON.stringify(x).includes('essai e2e avec compte'))!;
  expect(Object.keys(r).sort()).toEqual(['app', 'appareil', 'n', 'ou', 'quand', 'titre', 'uid', 'ver']);
  expect(r.uid).toEqual({ stringValue: 'essai-uid' });
  expect(JSON.stringify(rapports)).not.toMatch(/Courses de la semaine|essai@test\.fr|jeton-essai/);   // ni liste, ni e-mail, ni jeton
});
