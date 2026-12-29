import { createHash } from 'node:crypto';
import { Server, createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { Page, expect, test } from '@playwright/test';
import { TOKENS, WORKSPACE, expectSound, signedIn } from './support';

/** Instalar la app, abrirla sin red y pasar a otra versión. */

test.describe('la tarjeta de Ajustes', () => {
  const card = (page: Page) => page.getByRole('region', { name: 'Instalar la app' });

  test('con el botón del navegador, y al terminar lo dice', async ({ page }) => {
    await signedIn(page);
    await page.goto('/summary');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // El navegador avisa al abrir la app, mucho antes de llegar a Ajustes
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(event, {
        prompt: () => {
          Object.assign(window, { asked: true });
          window.dispatchEvent(new Event('appinstalled'));
          return Promise.resolve({ outcome: 'accepted' });
        },
      });
      window.dispatchEvent(event);
      Object.assign(window, { quiet: event.defaultPrevented });
    });
    expect(await page.evaluate(() => (window as { quiet?: boolean }).quiet)).toBe(true);
    await page.evaluate(() => {
      history.pushState(null, '', '/settings');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await card(page).getByRole('button', { name: 'Instalar' }).click();
    expect(await page.evaluate(() => (window as { asked?: boolean }).asked)).toBe(true);
    await expect(card(page)).toContainText('Lista: búscala entre tus apps.');
    await expect(card(page).getByRole('button')).toHaveCount(0);
    await expectSound(page);
  });

  test('ya instalada no se ofrece', async ({ page }) => {
    await signedIn(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true });
    });
    await page.goto('/settings');
    await expect(page.getByRole('region', { name: 'Apariencia' })).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test('si el navegador no da el botón, dice dónde está', async ({ page }, { project }) => {
    test.skip(project.name === 'movil-safari', 'Es el caso del iPhone');
    await signedIn(page);
    await page.goto('/settings');
    await expect(card(page)).toContainText('Abre el menú del navegador');
  });

  test.describe('en un iPhone', () => {
    test.use({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1',
    });
    test('explica los pasos', async ({ page }) => {
      await signedIn(page);
      await page.goto('/settings');
      await expect(card(page).getByRole('listitem')).toHaveText([
        'Toca el botón Compartir del navegador.',
        'Elige «Añadir a pantalla de inicio».',
      ]);
      await expectSound(page);
    });
  });
});

/**
 * La app publicada, con su API, en un servidor que se puede apagar y cambiar de versión. Hace falta uno de verdad: lo que pide
 * el service worker no pasa por las respuestas simuladas de `support.ts`.
 */
class Published {
  /** Lo que se sirve en lugar del archivo compilado. `null`: ya no existe. */
  readonly changed = new Map<string, string | null>();
  private readonly server: Server;

  constructor(private readonly built: string) {
    this.server = createServer((request, response) => {
      const path = (request.url ?? '/').split('?', 1)[0];
      if (path.startsWith('/api/')) {
        const body = path.endsWith('/auth/refresh')
          ? TOKENS
          : path.endsWith('/workspaces')
            ? [WORKSPACE]
            : path.endsWith('/transactions')
              ? { items: [] }
              : [];
        response.setHeader('content-type', 'application/json').end(JSON.stringify(body));
        return;
      }
      const other = this.changed.get(path.includes('.') ? path : '/index.html');
      void fetch(this.built + path).then(async (answer) => {
        for (const name of ['content-type', 'content-security-policy']) {
          response.setHeader(name, answer.headers.get(name) ?? '');
        }
        // Sin la copia del propio navegador: solo cuenta lo que guarda el service worker
        response.setHeader('cache-control', 'no-store');
        response.statusCode = other === null ? 404 : answer.status;
        response.end(other ?? Buffer.from(await answer.arrayBuffer()));
      });
    });
  }

  async start(): Promise<string> {
    await new Promise<void>((done) => this.server.listen(0, done));
    return `http://localhost:${String((this.server.address() as AddressInfo).port)}`;
  }

  stop(): void {
    this.server.close();
    this.server.closeAllConnections();
  }

  async manifest(): Promise<{
    assetGroups: { urls: string[] }[];
    hashTable: Record<string, string>;
    timestamp: number;
  }> {
    return (await fetch(`${this.built}/ngsw.json`)).json() as ReturnType<Published['manifest']>;
  }

  /** Otra versión: la misma app con otro título en la página de partida. */
  async publishAnother(): Promise<void> {
    const html = (await (await fetch(`${this.built}/index.html`)).text()).replace(
      '<html ',
      '<html data-build="otra" ',
    );
    const manifest = await this.manifest();
    manifest.timestamp++;
    manifest.hashTable['/index.html'] = createHash('sha1').update(html).digest('hex');
    this.changed.set('/index.html', html);
    this.changed.set('/ngsw.json', JSON.stringify(manifest));
  }
}

test.describe('guardada en el equipo', () => {
  test.use({ serviceWorkers: 'allow' });
  let published: Published;
  let url: string;

  test.beforeEach(async ({ page, baseURL }) => {
    published = new Published(baseURL ?? '');
    url = await published.start();
    await page.clock.install();
    await page.addInitScript(() => {
      localStorage.setItem('finanzas.refresh-token', 'r');
    });
    await page.goto(`${url}/more`);
    await expect(page.getByRole('heading', { level: 1, name: 'Más' })).toBeVisible();
    // Se guarda por detrás: hay que esperar a que esté entera
    const files = (await published.manifest()).assetGroups[0].urls;
    await expect
      .poll(async () => (await stored(page)).filter((file) => files.includes(file)).length, {
        timeout: 15_000,
      })
      .toBe(files.length);
  });
  test.afterEach(() => {
    published.stop();
  });

  /** Las rutas de todo lo que hay guardado, menos las notas internas del service worker. */
  const stored = (page: Page) =>
    page.evaluate(async () => {
      const paths: string[] = [];
      for (const name of await caches.keys()) {
        for (const { url } of await (await caches.open(name)).keys()) {
          paths.push(new URL(url).pathname);
        }
      }
      return paths;
    });
  const HOUR = 3_600_000;

  test('sin red se abre y lo dice; al volver, sigue donde estaba', async ({ page }) => {
    published.stop();
    await page.reload();
    await page.clock.runFor(30_000); // los reintentos
    await expect(page.getByRole('heading', { name: 'No pudimos conectar' })).toBeVisible();
    await expect(page).toHaveURL(`${url}/more`);
  });

  test('no guarda nada de lo que responde el API', async ({ page }) => {
    await page.goto(`${url}/accounts`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const paths = await stored(page);
    expect(paths).toContain('/index.html');
    expect(paths.filter((path) => path.startsWith('/api'))).toEqual([]);
  });

  test('avisa de la versión nueva y no recarga hasta que se pide', async ({ page }) => {
    const notice = page.getByText('Hay una versión nueva de la app.');
    // La segunda vez ya se abre la guardada: la primera página aún venía del servidor
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Más' })).toBeVisible();
    await published.publishAnother();
    let loads = 0;
    page.on('load', () => loads++);
    await page.clock.fastForward(HOUR + 1000);
    await expect(notice).toBeVisible();
    expect(loads).toBe(0);
    await expectSound(page);
    // Seguir usándola no la quita
    await page.getByRole('link', { name: 'Resumen' }).first().click();
    await expect(page).toHaveURL(`${url}/summary`);
    await expect(notice).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`${url}/more`);
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-build', 'otra');
    await expect(page.getByRole('heading', { level: 1, name: 'Más' })).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  test('si el equipo pierde un trozo que ya no existe, lo dice y deja recargar', async ({
    page,
  }) => {
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Más' })).toBeVisible();
    await published.publishAnother();
    for (const file of (await published.manifest()).assetGroups[0].urls) {
      if (file.includes('/chunk-')) published.changed.set(file, null);
    }
    await page.evaluate(async () => {
      sessionStorage.setItem('finanzas.reloaded', String(Date.now()));
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          if (request.url.includes('/chunk-')) await cache.delete(request);
        }
      }
    });
    await page.getByRole('link', { name: 'Semana' }).first().click();
    await expect(page.getByText('Hay una versión nueva. Recarga para seguir.')).toBeVisible();
  });

  test('se puede desactivar desde el servidor', async ({ page }) => {
    // Lo que pasa al publicar sin `serviceWorker` en angular.json
    published.changed.set('/ngsw.json', null);
    published.changed.set('/ngsw-worker.js', null);
    await page.clock.fastForward(HOUR + 1000);
    await expect
      .poll(() =>
        page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
      )
      .toBe(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Más' })).toBeVisible();
  });

  test('el navegador la da por instalable', async ({ page }, { project }) => {
    test.skip(project.name === 'movil-safari', 'Solo lo dice Chromium');
    const chrome = await page.context().newCDPSession(page);
    const { installabilityErrors } = await chrome.send('Page.getInstallabilityErrors');
    // Las pruebas usan una ventana de incógnito, donde no se instala nada
    expect(installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito')).toEqual(
      [],
    );
    const { errors, url: manifest } = await chrome.send('Page.getAppManifest');
    expect(manifest).toBe(`${url}/manifest.json`);
    expect(errors).toEqual([]);
  });
});
