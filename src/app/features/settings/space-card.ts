import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace, isBeingDeleted } from '../../core/workspace/active-workspace';
import { currencyChoices, timezoneChoices } from '../../shared/format/regional';
import { Workspace } from '../../shared/api/models';
import { SpaceForm } from './space-form';

/** Datos del espacio: el dueño los edita, los demás los consultan. */
@Component({
  selector: 'app-space-card',
  imports: [RouterLink, SpaceForm],
  host: { role: 'region', 'aria-labelledby': 'space' },
  template: `
    <h2 id="space">Espacio</h2>
    @if (active.isOwner()) {
      <app-space-form />
      @if (!deleting(workspace())) {
        <div class="delete">
          @if (active.canDelete(workspace())) {
            <p class="hint">También puedes pasarlo a otro miembro.</p>
            <a class="btn btn-danger" [routerLink]="['/settings/delete-space', workspace().id]">
              Eliminar {{ workspace().name }}
            </a>
          } @else {
            <p class="hint">
              Es tu único espacio, y necesitas al menos uno. Para eliminarlo, crea otro antes.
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
      <p class="hint">Solo el dueño puede cambiar estos datos.</p>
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
  protected readonly active = inject(ActiveWorkspace);
  protected readonly deleting = isBeingDeleted;
  readonly workspace = input.required<Workspace>();

  protected readonly summary = computed(() => {
    const { name, baseCurrency, timezone, weekStartsOn, cardAccountingMode } = this.workspace();
    const label = (choices: { value: string; label: string }[], value: string) =>
      choices.find((choice) => choice.value === value)?.label ?? value;
    return [
      { label: 'Nombre', value: name },
      { label: 'Moneda base', value: label(currencyChoices(baseCurrency), baseCurrency) },
      { label: 'Zona horaria', value: label(timezoneChoices(timezone, ''), timezone) },
      { label: 'La semana empieza', value: weekStartsOn === 'SUNDAY' ? 'Domingo' : 'Lunes' },
      {
        label: 'Las compras con tarjeta cuentan',
        value: cardAccountingMode === 'ON_PURCHASE' ? 'Al comprar' : 'Al pagar la tarjeta',
      },
    ];
  });
}
