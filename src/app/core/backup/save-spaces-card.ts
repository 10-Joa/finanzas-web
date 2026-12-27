import { HttpContext } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError, displayable } from '../http/api-error';
import { FOR_WORKSPACE } from '../http/workspace.interceptor';
import { Api } from '../../shared/api/api';
import { downloadBackup } from '../../shared/api/functions';
import { Workspace } from '../../shared/api/models';
import { download } from '../../shared/format/csv';
import { todayIn } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Toaster } from '../../shared/ui/toast';

/** Descargar la copia de cada espacio propio: en su página, y antes de eliminarlos. */
@Component({
  selector: 'app-save-spaces-card',
  imports: [ErrorMessage],
  template: `
    <section class="card" aria-labelledby="copy">
      <h2 id="copy">{{ heading() }}</h2>
      <p>
        Un archivo por espacio con todo lo que tiene: cuentas, movimientos, cuotas, fijos, metas con
        sus fotos, proyectos, presupuestos y categorías. Con él puedes volver a cargarlo.
      </p>
      <p class="hint">
        No lleva los miembros ni el historial de cambios. Guárdalo en un lugar seguro: quien tenga
        el archivo puede ver tus datos.
      </p>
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
    section {
      display: grid;
      gap: var(--space-2);
      overflow-wrap: anywhere;
    }
    app-error-message:empty {
      display: none;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-2);

      .btn {
        max-inline-size: 100%;
      }
    }
  `,
})
export class SaveSpacesCard {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  readonly spaces = input.required<readonly Workspace[]>();
  readonly heading = input('Antes, guarda una copia');
  protected readonly saving = signal<string | null>(null);
  protected readonly saveError = signal<DisplayableError | null>(null);

  protected async save(space: Workspace): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(space.id);
    this.saveError.set(null);
    try {
      const context = new HttpContext().set(FOR_WORKSPACE, space.id);
      const file = await firstValueFrom(this.api.invoke(downloadBackup, undefined, context));
      const name = space.name.replace(/[\\/:*?"<>|]/g, ' ');
      download(file, `Copia de ${name} - ${todayIn(space.timezone)}.finanzas`);
      this.toaster.show(`Descargado: «${space.name}».`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.saveError.set(displayable(error));
    } finally {
      this.saving.set(null);
    }
  }
}
