import { defineConfig, devices } from '@playwright/test';

// Essais sur téléphones simulés (iPhone 15, iPhone SE, Pixel 7).
// Lancer : npm run e2e  (construit l'appli, la sert sur l'ordinateur, puis joue les essais sur les 3 téléphones).
// Les 3 téléphones utilisent le moteur Chromium avec la taille d'écran, le toucher et l'identité de chaque modèle.
const PORT = 4190;

const phone = (name: keyof typeof devices) => ({
  name,
  use: { ...devices[name], browserName: 'chromium' as const, defaultBrowserType: 'chromium' as const },
});

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: `http://localhost:${PORT}/`, trace: 'off', locale: 'fr-FR', timezoneId: 'Europe/Paris' },
  projects: [phone('iPhone 15'), phone('iPhone SE'), phone('Pixel 7')],
  webServer: {
    // VITE_COUNTER_TEST_PROJECT : faux projet pour le compteur (jamais le vrai pendant les essais)
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    env: { VITE_COUNTER_TEST_PROJECT: 'listo-test' },
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
