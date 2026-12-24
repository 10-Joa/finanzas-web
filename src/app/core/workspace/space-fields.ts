import { Component, computed, input, signal } from '@angular/core';
import { FieldTree, FormField, SchemaPathTree, maxLength, required } from '@angular/forms/signals';
import { CardAccountingMode, Workspace } from '../../shared/api/models';
import { currencyChoices, deviceTimezone, timezoneChoices } from '../../shared/format/regional';
import { currencyOfZone } from '../../shared/format/zone-currency';
import { Control, Field } from '../../shared/ui/field';

export interface SpaceData {
  name: string;
  baseCurrency: string;
  timezone: string;
  cardAccountingMode: CardAccountingMode;
}

/** Datos de un espacio nuevo, o los del que se va a cambiar. */
export function spaceData(from?: Workspace): SpaceData {
  const timezone = from?.timezone ?? deviceTimezone();
  return {
    name: from?.name ?? '',
    baseCurrency: from?.baseCurrency ?? currencyOfZone(timezone),
    timezone,
    cardAccountingMode: from?.cardAccountingMode ?? 'ON_PAYMENT',
  };
}

export function spaceRules(path: SchemaPathTree<SpaceData>): void {
  required(path.name, { message: 'Escribe el nombre del espacio.' });
  maxLength(path.name, 120, { message: 'Usa hasta 120 caracteres.' });
}

/** Campos comunes a configurar, crear y cambiar un espacio. */
@Component({
  selector: 'app-space-fields',
  imports: [Control, Field, FormField],
  host: { class: 'form' },
  template: `
    <app-field label="Nombre del espacio">
      <input
        appControl
        autocomplete="off"
        placeholder="Ej.: Hogar o Negocio"
        [formField]="fields().name"
      />
    </app-field>
    <app-field label="Moneda base">
      <select appControl [formField]="fields().baseCurrency">
        @for (currency of currencies(); track currency.value) {
          <option [value]="currency.value">{{ currency.label }}</option>
        }
      </select>
    </app-field>
    <app-field label="Zona horaria">
      <select appControl [formField]="fields().timezone" (change)="suggest($event)">
        @for (zone of timezones(); track zone.value) {
          <option [value]="zone.value">{{ zone.label }}</option>
        }
      </select>
    </app-field>
    <p class="hint" role="status">
      @if (suggested(); as currency) {
        También cambiamos la moneda base a {{ currency }}. Si usas otra, elígela arriba.
      }
    </p>
    <ng-content />
    <fieldset class="segmented">
      <legend>¿Cuándo cuenta una compra con tarjeta en tu balance?</legend>
      <label>
        <input type="radio" value="ON_PAYMENT" [formField]="fields().cardAccountingMode" />
        <span>Al pagar la tarjeta</span>
      </label>
      <label>
        <input type="radio" value="ON_PURCHASE" [formField]="fields().cardAccountingMode" />
        <span>Al comprar</span>
      </label>
    </fieldset>
    <p class="hint">
      @if (fields().cardAccountingMode().value() === 'ON_PAYMENT') {
        Recomendado: la compra se ve en Semana, pero suma al balance cuando pagas la tarjeta.
      } @else {
        La compra suma el día que la haces, y el pago de la tarjeta no suma.
      }
    </p>
  `,
})
export class SpaceFields {
  readonly fields = input.required<{ [K in keyof SpaceData]: FieldTree<SpaceData[K]> }>();
  /** Los valores con los que se abrió: pueden no estar en la lista. */
  readonly initial = input.required<SpaceData>();
  /** Al estrenar un espacio, la moneda sigue a la zona. En uno en marcha no: ya tiene montos. */
  readonly brandNew = input(false);
  protected readonly suggested = signal<string | null>(null);
  protected readonly currencies = computed(() => currencyChoices(this.initial().baseCurrency));
  protected readonly timezones = computed(() => timezoneChoices(this.initial().timezone));

  protected suggest(event: Event): void {
    const field = this.fields().baseCurrency();
    // Si ya la eligió a mano, manda la suya
    if (!this.brandNew() || field.dirty()) {
      return;
    }
    const currency = currencyOfZone((event.target as HTMLSelectElement).value);
    if (currency !== field.value()) {
      field.value.set(currency);
      this.suggested.set(currency);
    }
  }
}
