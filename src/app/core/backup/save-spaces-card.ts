import { HttpContext } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FileAccess } from '../auth/file-access';
import { ApiError, displayable } from '../http/api-error';
import { FOR_WORKSPACE } from '../http/workspace.interceptor';
import { Api } from '../../shared/api/api';
import { downloadBackup } from '../../shared/api/functions';
import { Workspace } from '../../shared/api/models';
import { download } from '../../shared/format/csv';
import { todayIn } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Toaster } from '../../shared/ui/toast';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    oneFilePerSpaceWith:
      'Un archivo por espacio con todo lo que tiene: cuentas, movimientos, cuotas, fijos, metas con sus fotos, proyectos, presupuestos y categorías. Con él puedes volver a cargarlo.',
    itDoesntIncludeMembersOr:
      'No lleva los miembros ni el historial de cambios. Guárdalo en un lugar seguro: quien tenga el archivo puede ver tus datos.',
    downloading: 'Descargando…',
    download: (name: Value) => `Descargar «${name}»`,
    firstSaveABackup: 'Antes, guarda una copia',
    backupOfFinanzas: (name: Value, todayIn: Value) => `Copia de ${name} - ${todayIn}.finanzas`,
    downloaded: (name: Value) => `Descargado: «${name}».`,
  },
  en: {
    oneFilePerSpaceWith:
      'One file per space with everything in it: accounts, transactions, installments, recurring transactions, goals and their photos, projects, budgets and categories. Use it to restore the space later.',
    itDoesntIncludeMembersOr:
      'It doesn’t include members or the change history. Keep it somewhere safe: anyone with the file can see your data.',
    downloading: 'Downloading…',
    download: (name: Value) => `Download “${name}”`,
    firstSaveABackup: 'First, save a backup',
    backupOfFinanzas: (name: Value, todayIn: Value) => `Backup of ${name} - ${todayIn}.finanzas`,
    downloaded: (name: Value) => `Downloaded: “${name}”.`,
  },
});

/** Descargar la copia de cada espacio propio: en su página, y antes de eliminarlos. */
@Component({
  selector: 'app-save-spaces-card',
  imports: [ErrorMessage],
  template: `
    <section class="card" aria-labelledby="copy">
      <h2 id="copy">{{ heading() }}</h2>
      <p>
        {{ t.oneFilePerSpaceWith }}
      </p>
      <p class="hint">
        {{ t.itDoesntIncludeMembersOr }}
      </p>
      <div class="buttons">
        @for (space of spaces(); track space.id) {
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="saving() || null"
            (click)="save(space)"
          >
            {{ saving() === space.id ? t.downloading : t.download(space.name) }}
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
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly files = inject(FileAccess);
  readonly spaces = input.required<readonly Workspace[]>();
  readonly heading = input(TEXT.firstSaveABackup);
  protected readonly saving = signal<string | null>(null);
  protected readonly saveError = signal<DisplayableError | null>(null);

  protected async save(space: Workspace): Promise<void> {
    if (this.saving() || !this.files.canDownload()) {
      return;
    }
    this.saving.set(space.id);
    this.saveError.set(null);
    try {
      const context = new HttpContext().set(FOR_WORKSPACE, space.id);
      const file = await firstValueFrom(this.api.invoke(downloadBackup, undefined, context));
      const name = space.name.replace(/[\\/:*?"<>|]/g, ' ');
      download(file, TEXT.backupOfFinanzas(name, todayIn(space.timezone)));
      this.toaster.show(TEXT.downloaded(space.name));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.saveError.set(displayable(error));
    } finally {
      this.saving.set(null);
    }
  }
}
