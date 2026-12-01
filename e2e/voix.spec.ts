import { test, expect, ouvrirAccueil } from './outils';
import type { Page } from '@playwright/test';

// Saisie à la voix. Le micro est simulé : un faux « SpeechRecognition » qui dit ce qu'on lui demande.
async function fauxMicro(page: Page, comportement: { dire?: string; erreur?: string }) {
  await page.addInitScript((c) => {
    class FauxMicro {
      lang = ''; interimResults = false; continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          if (c.erreur) this.onerror?.({ error: c.erreur });
          else {
            const morceau = (t: string, fin: boolean) => Object.assign([{ transcript: t }], { isFinal: fin });
            this.onresult?.({ resultIndex: 0, results: [morceau(c.dire!.slice(0, 4), false)] }); // texte provisoire
            this.onresult?.({ resultIndex: 0, results: [morceau(c.dire!, true)] });
          }
          this.onend?.();
        }, 50);
      }
      stop() { this.onend?.(); }
      abort() {}
    }
    // Chromium a son propre micro : on remplace les deux noms possibles
    const w = window as unknown as Record<string, unknown>;
    w.SpeechRecognition = FauxMicro;
    w.webkitSpeechRecognition = FauxMicro;
  }, comportement);
}

test('dicter un article l’ajoute à la liste', async ({ page, erreurs }) => {
  await fauxMicro(page, { dire: 'pommes 2 kg' });
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();
  await page.getByRole('button', { name: 'Dicter des articles' }).click();
  await expect(page.getByRole('button', { name: 'Cocher pommes' })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('micro refusé : message clair, le clavier marche encore', async ({ page, erreurs }) => {
  await fauxMicro(page, { erreur: 'not-allowed' });
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();
  await page.getByRole('button', { name: 'Dicter des articles' }).click();
  await expect(page.getByText('Autorise le micro dans les réglages du navigateur.')).toBeVisible();
  await page.getByLabel('Ajouter un article').fill('Pain');
  await page.getByLabel('Ajouter un article').press('Enter');
  await expect(page.getByRole('button', { name: 'Cocher Pain' })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('téléphone sans reconnaissance vocale : pas de bouton micro, rien ne casse', async ({ page, erreurs }) => {
  await page.addInitScript(() => {
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
  });
  await ouvrirAccueil(page);
  await page.getByText('Courses de la semaine').click();
  await expect(page.getByLabel('Ajouter un article')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dicter des articles' })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});
