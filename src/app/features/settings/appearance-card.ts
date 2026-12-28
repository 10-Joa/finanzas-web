import { Component, inject, signal } from '@angular/core';
import { Account } from '../../core/auth/account';
import { ApiError } from '../../core/http/api-error';
import { Appearance, Theme } from '../../core/layout/appearance';
import { AccentColor } from '../../shared/api/models';
import { ErrorMessage } from '../../shared/ui/error-message';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    light: 'Claro',
    dark: 'Oscuro',
    sameAsDevice: 'Como el equipo',
    green: 'Verde',
    teal: 'Turquesa',
    blue: 'Azul',
    indigo: 'Índigo',
    purple: 'Morado',
    pink: 'Rosa',
    terracotta: 'Terracota',
    graphite: 'Grafito',
    appearance: 'Apariencia',
    themeThisDeviceOnly: 'Tema (solo en este equipo)',
    colorOnAllYourDevices: 'Color (en todos tus equipos)',
    thisOnlyChangesWhatYou:
      'Solo cambia lo que ves tú. Los ingresos, los egresos y los avisos conservan sus colores.',
  },
  en: {
    light: 'Light',
    dark: 'Dark',
    sameAsDevice: 'Match device',
    green: 'Green',
    teal: 'Teal',
    blue: 'Blue',
    indigo: 'Indigo',
    purple: 'Purple',
    pink: 'Pink',
    terracotta: 'Terracotta',
    graphite: 'Graphite',
    appearance: 'Appearance',
    themeThisDeviceOnly: 'Theme (this device only)',
    colorOnAllYourDevices: 'Color (on all your devices)',
    thisOnlyChangesWhatYou:
      'This only changes how the app looks for you. Income, expenses and warnings keep their colors.',
  },
});

const THEMES: readonly (readonly [Theme, string])[] = [
  ['light', TEXT.light],
  ['dark', TEXT.dark],
  ['system', TEXT.sameAsDevice],
];
const COLORS: readonly (readonly [AccentColor, string])[] = [
  ['GREEN', TEXT.green],
  ['TEAL', TEXT.teal],
  ['BLUE', TEXT.blue],
  ['INDIGO', TEXT.indigo],
  ['PURPLE', TEXT.purple],
  ['PINK', TEXT.pink],
  ['TERRACOTTA', TEXT.terracotta],
  ['GRAPHITE', TEXT.graphite],
];

/** Se ve al tocarlo, sin botón de guardar. */
@Component({
  selector: 'app-appearance-card',
  imports: [ErrorMessage],
  host: { role: 'region', 'aria-labelledby': 'appearance' },
  template: `
    <h2 id="appearance">{{ t.appearance }}</h2>
    <fieldset class="segmented">
      <legend>{{ t.themeThisDeviceOnly }}</legend>
      @for (theme of themes; track theme[0]) {
        <label>
          <input
            type="radio"
            name="theme"
            [checked]="appearance.theme() === theme[0]"
            (change)="appearance.choose(theme[0])"
          />
          <span>{{ theme[1] }}</span>
        </label>
      }
    </fieldset>
    <fieldset class="colors">
      <legend>{{ t.colorOnAllYourDevices }}</legend>
      @for (color of colors; track color[0]) {
        <label [attr.data-color]="color[0]">
          <input
            type="radio"
            name="color"
            [checked]="appearance.color() === color[0]"
            (change)="choose(color[0])"
          />
          {{ color[1] }}
        </label>
      }
    </fieldset>
    <p class="hint">
      {{ t.thisOnlyChangesWhatYou }}
    </p>
    <app-error-message [error]="error()" />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }
    .colors {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;

      legend {
        margin-block-end: var(--space-1);
        padding: 0;
        color: var(--color-text-muted);
        font-size: var(--text-sm);
      }
      label {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-block-size: var(--touch);
        padding-inline: var(--space-3);
        border: 1px solid var(--color-primary-border);
        border-radius: var(--radius-control);
        background: var(--color-primary-soft);
        color: var(--color-primary-strong);
        font-weight: 600;
        cursor: pointer;

        &:has(:checked) {
          border-color: var(--color-primary);
          box-shadow: inset 0 0 0 1px var(--color-primary);
        }
      }
      /* La casilla es la muestra: un círculo lleno de su color, con un punto en el elegido */
      input {
        display: grid;
        flex: none;
        place-items: center;
        inline-size: 1.25rem;
        block-size: 1.25rem;
        margin: 0;
        border-radius: 50%;
        background: var(--color-primary);
        appearance: none;
        cursor: pointer;

        &:checked::before {
          content: '';
          inline-size: 0.5rem;
          block-size: 0.5rem;
          border-radius: 50%;
          background: var(--color-on-primary);
        }
      }
    }
  `,
})
export class AppearanceCard {
  protected readonly t = TEXT;
  private readonly account = inject(Account);
  protected readonly appearance = inject(Appearance);
  protected readonly themes = THEMES;
  protected readonly colors = COLORS;
  protected readonly error = signal<ApiError | null>(null);
  private queue = Promise.resolve();

  protected choose(color: AccentColor): void {
    this.appearance.preview.set(color);
    this.error.set(null);
    // De uno en uno: dos cambios seguidos podrían llegar al servidor en otro orden
    this.queue = this.queue.then(() => this.save(color));
  }

  private async save(color: AccentColor): Promise<void> {
    if (this.appearance.preview() !== color) {
      return; // Ya se tocó otro
    }
    try {
      await this.account.paint(color);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (this.appearance.preview() === color) this.error.set(error);
    }
    // Si falló, vuelve al que había
    if (this.appearance.preview() === color) {
      this.appearance.preview.set(null);
    }
  }
}
