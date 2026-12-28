import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { AccentColor } from '../../shared/api/models';
import { Session } from '../auth/session';
import { readStored, writeStored } from '../storage/browser-storage';

export type Theme = 'light' | 'dark' | 'system';

// Las mismas claves que `public/theme.js`
const THEME = 'finanzas.theme';
const COLOR = 'finanzas.color';

const readTheme = (): Theme => {
  const stored = readStored('local', THEME);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
};

/**
 * Cómo se ve la app. Claro u oscuro se recuerda en cada equipo; el color es de la cuenta, y aquí solo se guarda para que al
 * abrir la app no se vea antes otro.
 */
@Injectable({ providedIn: 'root' })
export class Appearance {
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(Session);
  private readonly wanted = signal(readTheme());
  private readonly systemDark = signal(false);

  readonly theme = this.wanted.asReadonly();
  /** El color que se acaba de tocar y aún se está guardando. */
  readonly preview = signal<AccentColor | null>(null);
  readonly color = computed(() => this.preview() ?? this.session.user()?.accentColor ?? null);
  private readonly dark = computed(
    () => this.wanted() === 'dark' || (this.wanted() === 'system' && this.systemDark()),
  );

  constructor() {
    const { defaultView: window, documentElement: root } = this.document;
    const system = window?.matchMedia('(prefers-color-scheme: dark)');
    this.systemDark.set(system?.matches ?? false);
    system?.addEventListener('change', ({ matches }) => {
      this.systemDark.set(matches);
    });
    // Se cambió en otra pestaña
    window?.addEventListener('storage', ({ key }) => {
      if (key === THEME || key === null) {
        this.wanted.set(readTheme());
      }
    });

    effect(() => {
      root.dataset['theme'] = this.dark() ? 'dark' : 'light';
      // La barra del navegador, en el celular
      this.document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', this.dark() ? '#101513' : '#f6f7f5');
    });
    effect(() => {
      const color = this.color();
      if (color) {
        root.dataset['color'] = color;
        writeStored('local', COLOR, color);
      } else if (this.session.closedBy()) {
        // Quien entre después puede ser otra persona. Mientras se comprueba la sesión, en cambio, sigue el que había
        root.dataset['color'] = 'GREEN';
        writeStored('local', COLOR, null);
      }
    });
  }

  choose(theme: Theme): void {
    this.wanted.set(theme);
    writeStored('local', THEME, theme === 'system' ? null : theme);
  }
}
