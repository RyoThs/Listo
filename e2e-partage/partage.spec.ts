import fs from 'node:fs';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';

// Partage en direct (v0.18.0) : Alice partage une liste, Bob la rejoint par le lien, les changements passent dans
// les deux sens, sans réseau rien n'est perdu, une fiche piégée ne casse rien, et la suppression prévient Bob.
// Les appels à Firestore sont détournés vers l'émulateur local (vraies règles firestore.rules), l'identité anonyme est simulée.

const EMU = 'http://127.0.0.1:8089';
const PROJET = 'listo-test';
const DOCS = `${EMU}/v1/projects/${PROJET}/databases/(default)/documents`;

test.beforeAll(async () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const r = await fetch(`${EMU}/emulator/v1/projects/${PROJET}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ content: rules }] } }) });
  expect(r.ok).toBe(true);
});
test.beforeEach(async () => {
  await fetch(`${EMU}/emulator/v1/projects/${PROJET}/databases/(default)/documents`, { method: 'DELETE' });
});

/** Jeton d'identité non signé, accepté par l'émulateur (comme @firebase/rules-unit-testing). */
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = (uid: string) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  sub: uid, user_id: uid, aud: PROJET, iss: `https://securetoken.google.com/${PROJET}`,
  iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, auth_time: Math.floor(Date.now() / 1000),
  firebase: { sign_in_provider: 'anonymous', identities: {} },
})}.`;

/** Un téléphone : identité anonyme simulée, Firestore → émulateur, menu « Partager » qui garde le texte envoyé. */
const horsLigne = new Set<BrowserContext>();
/** Coupe ou rend le réseau (le détour vers l'émulateur ne voit pas setOffline : on le coupe aussi). */
async function reseau(context: BrowserContext, marche: boolean) {
  if (marche) horsLigne.delete(context); else horsLigne.add(context);
  await context.setOffline(!marche);
}

async function telephone(context: BrowserContext, uid: string): Promise<Page> {
  await context.route('https://identitytoolkit.googleapis.com/**', (r) => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ localId: uid, idToken: jeton(uid), refreshToken: 'r', expiresIn: '3600' }),
  }));
  await context.route('https://firestore.googleapis.com/**', async (r) => {
    if (horsLigne.has(context)) return r.abort('internetdisconnected');
    // (en-têtes redonnés à la main : Playwright retire « Authorization » quand l'adresse change de serveur)
    const response = await r.fetch({ url: r.request().url().replace('https://firestore.googleapis.com', EMU), headers: await r.request().allHeaders() });
    if (process.env.DEBUG_PARTAGE && response.status() >= 400) console.log('FS', JSON.stringify(await r.request().allHeaders()), r.request().method(), r.request().url(), r.request().postData()?.slice(0, 600), await response.text());
    await r.fulfill({ response });
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { text: string }) => { (window as any).__envoye = d.text; } });
  });
  const page = await context.newPage();
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  if (process.env.DEBUG_PARTAGE) { page.on('console', (m) => console.log(uid, m.type(), m.text())); page.on('requestfailed', (q) => console.log(uid, 'ÉCHEC', q.url(), q.failure()?.errorText)); }
  (page as any).erreurs = erreurs;
  await page.goto('./');
  await expect(page.getByText('Courses de la semaine')).toBeVisible();
  return page;
}

async function ajouter(page: Page, nom: string) {
  const saisie = page.getByLabel('Ajouter un article');
  await saisie.fill(nom);
  await saisie.press('Enter');
  await expect(page.getByRole('button', { name: `Cocher ${nom}` })).toBeVisible();
}

/** Alice partage « Courses de la semaine » (avec Lait) ; rend le lien d'invitation envoyé. */
async function alicePartage(alice: Page): Promise<string> {
  await alice.getByText('Courses de la semaine').click();
  await ajouter(alice, 'Lait');
  await alice.getByRole('button', { name: 'Options de la liste' }).click();
  await alice.getByRole('button', { name: 'Partager en direct avec ma famille' }).click();
  await alice.getByRole('button', { name: 'Partager et inviter' }).click();
  await expect(alice.getByRole('button', { name: 'Inviter quelqu’un' })).toBeVisible();
  await expect(alice.getByLabel('Personnes dans la liste')).toHaveText('👥 Seulement toi pour l’instant : invite quelqu’un');
  const texte = await alice.evaluate(() => (window as any).__envoye as string);
  const lien = /https?:\/\/\S+#rejoindre=\S+/.exec(texte)?.[0];
  expect(lien).toBeTruthy();
  await alice.getByRole('button', { name: 'Fermer' }).click();
  await expect(alice.getByRole('button', { name: 'Partage en direct', exact: true })).toBeVisible(); // ligne « Partagée · … » sous le titre
  return lien!;
}

async function bobRejoint(bob: Page, lien: string) {
  await bob.goto(lien);
  await bob.getByRole('button', { name: 'Rejoindre la liste' }).click();
  await expect(bob.getByRole('button', { name: 'Cocher Lait' })).toBeVisible();
}

async function fermer(...cs: BrowserContext[]) {
  for (const c of cs) { await c.unrouteAll({ behavior: 'ignoreErrors' }); await c.close(); }
}

const VITE = { timeout: 25_000 }; // une synchro toutes les 8 s au plus
test.describe.configure({ timeout: 120_000 });

test('Alice et Bob voient la même liste, en direct, même après une coupure réseau', async ({ browser }) => {
  const ca = await browser.newContext(test.info().project.use);
  const cb = await browser.newContext(test.info().project.use);
  const alice = await telephone(ca, 'alice');
  const bob = await telephone(cb, 'bob');

  const lien = await alicePartage(alice);
  await bobRejoint(bob, lien);

  await ajouter(bob, 'Pain');
  await expect(alice.getByRole('button', { name: 'Cocher Pain' })).toBeVisible(VITE);

  await alice.getByRole('button', { name: 'Cocher Lait' }).click();
  await expect(bob.getByRole('button', { name: 'Remettre Lait' })).toBeVisible(VITE);

  // Bob perd le réseau : il continue, puis tout part au retour
  await reseau(cb, false);
  await ajouter(bob, 'Beurre');
  await expect(bob.getByRole('button', { name: 'Partage en direct', exact: true })).toContainText('Hors ligne', VITE);
  await reseau(cb, true);
  await expect(alice.getByRole('button', { name: 'Cocher Beurre' })).toBeVisible(VITE);
  await expect(bob.getByRole('button', { name: 'Partage en direct', exact: true })).toContainText('à jour', VITE);

  // Accueil de Bob : pastille 👥 2 dans le coin de l'icône de la liste (Alice + Bob)
  await bob.getByRole('button', { name: 'Retour aux listes' }).click();
  await expect(bob.getByRole('img', { name: 'Partagée avec 2 personnes' })).toBeVisible();
  await expect(bob.getByRole('img', { name: 'Partagée avec 2 personnes' })).toHaveText('2');
  if (process.env.CAPTURE_PARTAGE) await bob.screenshot({ path: process.env.CAPTURE_PARTAGE });

  expect((alice as any).erreurs).toEqual([]);
  expect((bob as any).erreurs).toEqual([]);
  await fermer(ca, cb);
});

test('une fiche piégée en ligne ne casse rien ; un faux code ne fait pas entrer', async ({ browser }) => {
  const ca = await browser.newContext(test.info().project.use);
  const cb = await browser.newContext(test.info().project.use);
  const alice = await telephone(ca, 'alice');
  const lien = await alicePartage(alice);
  const pid = /#rejoindre=([A-Za-z0-9]{20})\./.exec(lien)![1];

  // Quelqu'un écrit directement dans la base (en contournant l'appli) : texte piégé, rayon inventé, date abîmée.
  const admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const ecrire = (id: string, fields: object) => fetch(`${DOCS}/partages/${pid}/articles/${id}`, { method: 'PATCH', headers: admin, body: JSON.stringify({ fields }) });
  const m = { timestampValue: new Date().toISOString() };
  await ecrire('piege1', { n: { stringValue: '<img src=x onerror=alert(1)>' }, r: { stringValue: '__proto__' }, q: { stringValue: 'beaucoup' }, u: { stringValue: 'tonne' }, k: { stringValue: 'oui' }, m });
  await ecrire('piege2', { n: { stringValue: 'Sans date' }, m: { stringValue: 'demain' } });
  await ecrire('piege3', { n: { integerValue: '42' }, m });

  await expect(alice.getByRole('button', { name: 'Cocher <img src=x onerror=alert(1)>' })).toBeVisible(VITE);
  await expect(alice.getByRole('button', { name: 'Cocher Lait' })).toBeVisible();
  await expect(alice.getByText('Sans date')).toHaveCount(0);
  await expect(alice.getByText('n’a pas pu s’afficher')).toHaveCount(0);

  // Bob avec un code inventé : refusé, message clair, aucune liste ajoutée
  const bob = await telephone(cb, 'bob');
  await bob.goto(lien.replace(/\.[0-9a-f]{32}$/, '.' + '0'.repeat(32)));
  await bob.getByRole('button', { name: 'Rejoindre la liste' }).click();
  await expect(bob.getByText('Cette liste partagée n’existe plus ou le lien n’est plus valable')).toBeVisible();

  expect((alice as any).erreurs).toEqual([]);
  expect((bob as any).erreurs).toEqual([]);
  await fermer(ca, cb);
});

test('Alice supprime pour tout le monde : Bob est prévenu et garde sa copie', async ({ browser }) => {
  const ca = await browser.newContext(test.info().project.use);
  const cb = await browser.newContext(test.info().project.use);
  const alice = await telephone(ca, 'alice');
  const bob = await telephone(cb, 'bob');
  const lien = await alicePartage(alice);
  await bobRejoint(bob, lien);

  await alice.getByRole('button', { name: 'Partage en direct', exact: true }).click();
  await expect(alice.getByLabel('Personnes dans la liste')).toHaveText('👥 2 personnes dans cette liste'); // Alice + Bob
  await alice.getByRole('button', { name: 'Supprimer pour tout le monde' }).click();
  await alice.getByRole('button', { name: 'Toucher encore : supprimer pour tous' }).click();
  await expect(alice.getByText('supprimée pour tout le monde')).toBeVisible();
  await expect(alice.getByRole('button', { name: 'Partage en direct', exact: true })).toHaveCount(0);

  await expect(bob.getByText('n’est plus partagée')).toBeVisible(VITE);
  await expect(bob.getByRole('button', { name: 'Cocher Lait' })).toBeVisible(); // sa copie reste
  await expect(bob.getByRole('button', { name: 'Partage en direct', exact: true })).toHaveCount(0);
  await fermer(ca, cb);
});
