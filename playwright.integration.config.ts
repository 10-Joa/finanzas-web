import { defineConfig } from '@playwright/test';

/** La app compilada contra el backend real. La lanza `npm run test:integration`; el 3000 es el origen que ese API acepta. */
export default defineConfig({
  testDir: 'e2e/integration',
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3000', locale: 'es-PE' },
  webServer: {
    command:
      'npx ng serve --configuration production --port 3000 --proxy-config tools/proxy.integration.json',
    url: 'http://localhost:3000',
    reuseExistingServer: false,
  },
});
