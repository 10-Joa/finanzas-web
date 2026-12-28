import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace, isBeingDeleted } from '../../core/workspace/active-workspace';
import { currencyChoices, timezoneChoices } from '../../shared/format/regional';
import { Workspace } from '../../shared/api/models';
import { SpaceForm } from './space-form';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    space: 'Espacio',
    youCanAlsoHandIt: 'También puedes pasarlo a otro miembro.',
    deleteSpace: (name: Value) => `Eliminar ${name}`,
    itsYourOnlySpaceAnd:
      'Es tu único espacio, y necesitas al menos uno. Para eliminarlo, crea otro antes.',
    onlyTheOwnerCanChange: 'Solo el dueño puede cambiar estos datos.',
    name: 'Nombre',
    baseCurrency: 'Moneda base',
    timeZone: 'Zona horaria',
    weekStartsOn: 'La semana empieza',
    sunday: 'Domingo',
    monday: 'Lunes',
    cardPurchasesCount: 'Las compras con tarjeta cuentan',
    whenYouBuy: 'Al comprar',
    whenYouPayTheCard: 'Al pagar la tarjeta',
  },
  en: {
    space: 'Space',
    youCanAlsoHandIt: 'You can also hand it over to another member.',
    deleteSpace: (name: Value) => `Delete ${name}`,
    itsYourOnlySpaceAnd:
      'It’s your only space, and you need at least one. To delete it, create another one first.',
    onlyTheOwnerCanChange: 'Only the owner can change these details.',
    name: 'Name',
    baseCurrency: 'Base currency',
    timeZone: 'Time zone',
    weekStartsOn: 'Week starts on',
    sunday: 'Sunday',
    monday: 'Monday',
    cardPurchasesCount: 'Card purchases count',
    whenYouBuy: 'When you buy',
    whenYouPayTheCard: 'When you pay the card',
  },
});

/** Datos del espacio: el dueño los edita, los demás los consultan. */
@Component({
  selector: 'app-space-card',
  imports: [RouterLink, SpaceForm],
  host: { role: 'region', 'aria-labelledby': 'space' },
  template: `
    <h2 id="space">{{ t.space }}</h2>
    @if (active.isOwner()) {
      <app-space-form />
      @if (!deleting(workspace())) {
        <div class="delete">
          @if (active.canDelete(workspace())) {
            <p class="hint">{{ t.youCanAlsoHandIt }}</p>
            <a class="btn btn-danger" [routerLink]="['/settings/delete-space', workspace().id]">
              {{ t.deleteSpace(workspace().name) }}
            </a>
          } @else {
            <p class="hint">
              {{ t.itsYourOnlySpaceAnd }}
            </p>
          }
        </div>
      }
    } @else {
      <dl>
        @for (row of summary(); track row.label) {
          <div>
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </div>
        }
      </dl>
      <p class="hint">{{ t.onlyTheOwnerCanChange }}</p>
    }
  `,
  styles: `
    h2 {
      margin-block-end: var(--space-2);
    }
    .delete {
      display: grid;
      justify-items: start;
      gap: var(--space-2);
      margin-block-start: var(--space-4);
      padding-block-start: var(--space-4);
      border-block-start: 1px solid var(--color-border);

      .btn {
        max-inline-size: 100%;
      }
    }
    dl {
      display: grid;
      gap: var(--space-2);
      margin: 0 0 var(--space-3);
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
    }
  `,
})
export class SpaceCard {
  protected readonly t = TEXT;
  protected readonly active = inject(ActiveWorkspace);
  protected readonly deleting = isBeingDeleted;
  readonly workspace = input.required<Workspace>();

  protected readonly summary = computed(() => {
    const { name, baseCurrency, timezone, weekStartsOn, cardAccountingMode } = this.workspace();
    const label = (choices: { value: string; label: string }[], value: string) =>
      choices.find((choice) => choice.value === value)?.label ?? value;
    return [
      { label: TEXT.name, value: name },
      { label: TEXT.baseCurrency, value: label(currencyChoices(baseCurrency), baseCurrency) },
      { label: TEXT.timeZone, value: label(timezoneChoices(timezone, ''), timezone) },
      { label: TEXT.weekStartsOn, value: weekStartsOn === 'SUNDAY' ? TEXT.sunday : TEXT.monday },
      {
        label: TEXT.cardPurchasesCount,
        value: cardAccountingMode === 'ON_PURCHASE' ? TEXT.whenYouBuy : TEXT.whenYouPayTheCard,
      },
    ];
  });
}
