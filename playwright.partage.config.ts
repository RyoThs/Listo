import { defineConfig, devices } from '@playwright/test';

// Essais du partage en direct : deux téléphones (Alice et Bob) contre l'émulateur Firestore lancé sur l'ordinateur.
// Lancer : npm run test:partage  (démarre l'émulateur, construit l'appli, joue les essais, arrête l'émulateur).
const PORT = 4191;
const phone = (name: keyof typeof devices) => ({
  name,
  use: { ...devices[name], browserName: 'chromium' as const, defaultBrowserType: 'chromium' as const },
});

export default defineConfig({
  testDir: 'e2e-partage',
  fullyParallel: false,
  workers: 1, // une seule base d'essai partagée : un essai à la fois
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: `http://localhost:${PORT}/`, trace: 'off', locale: 'fr-FR', timezoneId: 'Europe/Paris' },
  projects: [phone('Pixel 7'), phone('iPhone 15')],
  webServer: {
    command: `npx vite build --outDir dist-e2e-partage && npx vite preview --outDir dist-e2e-partage --port ${PORT} --strictPort`,
    env: { VITE_COUNTER_TEST_PROJECT: 'listo-test' },
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
