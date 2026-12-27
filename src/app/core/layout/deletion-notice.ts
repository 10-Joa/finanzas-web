import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workspace } from '../../shared/api/models';
import { formatInstant } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Toaster } from '../../shared/ui/toast';
import { ApiError, displayable } from '../http/api-error';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Workspaces } from '../workspace/workspaces';

/** Franja sobre las páginas mientras el espacio en que se trabaja esté por eliminarse. */
@Component({
  selector: 'app-deletion-notice',
  imports: [ErrorMessage, RouterLink],
  template: `
    @if (leaving(); as space) {
      <aside class="notice warning" aria-label="Este espacio se borrará">
        @if (active.isOwner()) {
          <p>
            «{{ space.name }}» se borrará para todos el {{ day(space.deletionAt) }}. Hasta entonces
            puedes seguir usándolo.
          </p>
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="keep(space)"
          >
            {{ busy() ? 'Un momento…' : 'Conservar el espacio' }}
          </button>
          <app-error-message [error]="error()" />
        } @else {
          <p>
            «{{ space.name }}» se borrará para todos el {{ day(space.deletionAt) }}, porque su dueño
            {{ space.deletionReason === 'SPACE' ? 'lo eliminó' : 'eliminó su cuenta' }}.
            @if (space.deletionReason === 'NEW_OWNER_PENDING') {
              No se borrará si la persona a la que invitó acepta quedárselo.
            }
            Si necesitas sus movimientos, descárgalos antes.
          </p>
          @if (active.hasModule('REPORTS')) {
            <a class="btn" routerLink="/reports">Ir a Reportes</a>
          }
        }
      </aside>
    }
  `,
  styles: `
    aside {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      margin-block-end: var(--space-4);
      overflow-wrap: anywhere;
    }
    p {
      flex: 1 1 14rem;
    }
    app-error-message:not(:empty) {
      flex-basis: 100%;
    }
  `,
})
export class DeletionNotice {
  private readonly toaster = inject(Toaster);
  private readonly workspaces = inject(Workspaces);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);

  protected readonly leaving = computed(() => {
    const space = this.active.workspace();
    return space?.deletionAt ? space : null;
  });

  protected async keep(space: Workspace): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.workspaces.keep(space);
      this.toaster.show(`«${space.name}» se queda. No se borró nada.`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(displayable(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected day(instant = ''): string {
    return formatInstant(instant, { time: false });
  }
}
