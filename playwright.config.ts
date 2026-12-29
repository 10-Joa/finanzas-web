import { defineConfig } from '@playwright/test';

const PORT = 4300;

/** La app como se publica, en los tres tamaños del diseño. El API se simula en cada prueba. */
export default defineConfig({
  testDir: 'e2e',
  testIgnore: ['integration/**', 'asleep/**'],
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  // Con un navegador por cada dos núcleos (16), Windows los congela unos segundos al abrirlos y fallan pruebas al azar
  workers: process.env['CI'] ? undefined : 6,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'es-PE',
    // La app muestra la hora del dispositivo: sin fijarla, la CI (UTC) ve otra que en Perú
    timezoneId: 'America/Lima',
    // Lo que responde el service worker no pasa por las respuestas simuladas. Se prueba aparte, en installed.spec.ts
    serviceWorkers: 'block',
    actionTimeout: 8000,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'movil',
      use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
    },
    { name: 'tablet', use: { viewport: { width: 820, height: 1100 } } },
    {
      // Safari, el del iPhone: lo que más cambia entre navegadores es la sesión, los archivos y las versiones nuevas
      name: 'movil-safari',
      testMatch: /(access|backup|installed|published|transactions)\.spec\.ts/,
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    { name: 'escritorio', use: { viewport: { width: 1280, height: 760 } } },
  ],
  webServer: {
    // Los archivos que se publican, con sus cabeceras: lo que la CSP bloquee hace fallar las pruebas
    command: `npx ng build && node tools/serve-dist.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
  },
});
