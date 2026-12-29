import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';

/** Lo dan Chrome, Edge y otros cuando la app se puede instalar. Aún no está en los tipos de TypeScript. */
interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * - `open`: ya se está usando instalada.
 * - `done`: se acaba de instalar, y esto sigue siendo el navegador.
 * - `button`: el navegador deja instalarla con un botón.
 * - `iphone`: solo se puede desde el menú Compartir.
 * - `menu`: si se puede, es desde el menú del navegador.
 */
export type InstallWay = 'open' | 'done' | 'button' | 'iphone' | 'menu';

/** Se crea con la app: el navegador avisa una sola vez, al abrirla, y no cuando se llega a Ajustes. */
@Injectable({ providedIn: 'root' })
export class Install {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly prompt = signal<InstallPrompt | null>(null);
  private readonly installed = signal(false);
  private readonly standalone = isStandalone(this.window);
  private readonly iphone = isIphone(this.window?.navigator);

  readonly way = computed((): InstallWay => {
    if (this.standalone) return 'open';
    if (this.installed()) return 'done';
    if (this.prompt()) return 'button';
    return this.iphone ? 'iphone' : 'menu';
  });

  constructor() {
    this.window?.addEventListener('beforeinstallprompt', (event) => {
      // Sin esto, el navegador lo ofrece por su cuenta encima de la página
      event.preventDefault();
      this.prompt.set(event as InstallPrompt);
    });
    this.window?.addEventListener('appinstalled', () => {
      this.installed.set(true);
    });
  }

  async ask(): Promise<void> {
    const prompt = this.prompt();
    // Solo sirve una vez. Si la persona dice que no, el navegador da otro más adelante
    this.prompt.set(null);
    await prompt?.prompt();
  }
}

function isStandalone(window: Window | null): boolean {
  return (
    window?.matchMedia('(display-mode: standalone)').matches === true ||
    // Safari en el iPhone
    (window?.navigator as { standalone?: boolean } | undefined)?.standalone === true
  );
}

function isIphone(navigator: Navigator | undefined): boolean {
  const device = navigator?.userAgent ?? '';
  // El iPad dice ser un Mac, pero ningún Mac tiene pantalla táctil
  return (
    /iPhone|iPad/.test(device) || (device.includes('Mac') && (navigator?.maxTouchPoints ?? 0) > 1)
  );
}
