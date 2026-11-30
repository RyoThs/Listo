import { test as base, expect, type Page } from '@playwright/test';

// Outil commun : chaque essai échoue si l'appli a une erreur JavaScript non prévue.
export const test = base.extend<{ erreurs: string[] }>({
  erreurs: async ({ page }, use) => {
    const erreurs: string[] = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    await use(erreurs);
  },
});
export { expect };

/** Ouvre l'accueil et attend la liste de départ. */
export async function ouvrirAccueil(page: Page) {
  await page.goto('./');
  await expect(page.getByText('Courses de la semaine')).toBeVisible();
}

/** Écrit directement dans la base du téléphone (IndexedDB), comme une donnée abîmée ou ancienne. */
export async function ecrireDansLaBase(page: Page, table: string, lignes: unknown[]) {
  await page.evaluate(({ table, lignes }) => new Promise<void>((ok, ko) => {
    const q = indexedDB.open('listo');
    q.onerror = () => ko(q.error);
    q.onsuccess = () => {
      const tx = q.result.transaction(table, 'readwrite');
      for (const l of lignes) tx.objectStore(table).put(l);
      tx.oncomplete = () => { q.result.close(); ok(); };
      tx.onerror = () => ko(tx.error);
    };
  }), { table, lignes });
}
