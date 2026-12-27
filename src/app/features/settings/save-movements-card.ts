import { HttpContext } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError, displayable } from '../../core/http/api-error';
import { FOR_WORKSPACE } from '../../core/http/workspace.interceptor';
import { Api } from '../../shared/api/api';
import { exportCsv } from '../../shared/api/functions';
import { Workspace } from '../../shared/api/models';
import { csvFile, download } from '../../shared/format/csv';
import { addMonths, monthRange, todayIn } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Toaster } from '../../shared/ui/toast';

/** Un CSV por espacio, antes de eliminarlos. */
@Component({
  selector: 'app-save-movements-card',
  imports: [ErrorMessage],
  template: `
    <section class="card" aria-labelledby="copy">
      <h2 id="copy">Antes, guarda tus movimientos</h2>
      <p class="hint">Un archivo por espacio, que se abre con Excel. Trae los últimos 8 años.</p>
      <div class="buttons">
        @for (space of spaces(); track space.id) {
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="saving() || null"
            (click)="save(space)"
          >
            {{ saving() === space.id ? 'Descargando…' : 'Descargar «' + space.name + '»' }}
          </button>
        }
      </div>
      <app-error-message [error]="saveError()" />
    </section>
  `,
  styles: `
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-3);

      .btn {
        max-inline-size: 100%;
      }
    }
  `,
})
export class SaveMovementsCard {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  readonly spaces = input.required<readonly Workspace[]>();
  protected readonly saving = signal<string | null>(null);
  protected readonly saveError = signal<DisplayableError | null>(null);

  protected async save(space: Workspace): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(space.id);
    this.saveError.set(null);
    const month = todayIn(space.timezone).slice(0, 7);
    // El servidor admite 120 meses: 8 años atrás y 2 adelante, donde están los pagos programados
    const range = {
      from: monthRange(addMonths(month, -95)).from,
      to: monthRange(addMonths(month, 24)).to,
    };
    try {
      const context = new HttpContext().set(FOR_WORKSPACE, space.id);
      const text = await firstValueFrom(this.api.invoke(exportCsv, range, context));
      download(csvFile(text), `${space.name.replace(/[\\/:*?"<>|]/g, ' ')} - movimientos.csv`);
      this.toaster.show(`Descargado: «${space.name}».`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.saveError.set(displayable(error));
    } finally {
      this.saving.set(null);
    }
  }
}
