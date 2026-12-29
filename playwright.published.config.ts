import { defineConfig } from '@playwright/test';

/** La versión que se publica, con el servidor en otro dominio. La lanza `npm run test:published`, que la compila aparte. */
export default defineConfig({
  testDir: 'e2e/asleep',
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4301',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    serviceWorkers: 'block',
    actionTimeout: 8000,
  },
  webServer: {
    command: 'node tools/serve-dist.mjs 4301 dist/publicada/browser',
    url: 'http://localhost:4301',
    reuseExistingServer: false,
  },
});
