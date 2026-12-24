import { defineConfig } from '@playwright/test';

const PORT = 4300;

/** La app compilada para producción, en los tres tamaños del diseño. El API se simula en cada prueba. */
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'integration/**',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, locale: 'es-PE', trace: 'on-first-retry' },
  projects: [
    {
      name: 'movil',
      use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
    },
    { name: 'tablet', use: { viewport: { width: 820, height: 1100 } } },
    { name: 'escritorio', use: { viewport: { width: 1280, height: 760 } } },
  ],
  webServer: {
    command: `npx ng serve --configuration production --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
  },
});
