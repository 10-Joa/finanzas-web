import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Workspace } from '../../shared/api/models';
import { formatInstant } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Toaster } from '../../shared/ui/toast';
import { ApiError, displayable } from '../http/api-error';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Workspaces } from '../workspace/workspaces';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    thisSpaceWillBeDeleted: 'Este espacio se borrará',
    willBeDeletedForEveryone: (name: Value, day: Value) =>
      `«${name}» se borrará para todos el ${day}. Hasta entonces puedes seguir usándolo.`,
    oneMoment: 'Un momento…',
    keepTheSpace: 'Conservar el espacio',
    willBeDeletedByOwner: (name: Value, day: Value, reason: Value) =>
      `«${name}» se borrará para todos el ${day}, porque su dueño ${reason}.`,
    deletedIt: 'lo eliminó',
    deletedTheirAccount: 'eliminó su cuenta',
    itWontBeDeletedIf: 'No se borrará si la persona a la que invitó acepta quedárselo.',
    ifYouNeedItsTransactions: 'Si necesitas sus movimientos, descárgalos antes.',
    goToReports: 'Ir a Reportes',
    staysNothingWasDeleted: (name: Value) => `«${name}» se queda. No se borró nada.`,
  },
  en: {
    thisSpaceWillBeDeleted: 'This space will be deleted',
    willBeDeletedForEveryone: (name: Value, day: Value) =>
      `“${name}” will be deleted for everyone on ${day}. You can keep using it until then.`,
    oneMoment: 'One moment…',
    keepTheSpace: 'Keep the space',
    willBeDeletedByOwner: (name: Value, day: Value, reason: Value) =>
      `“${name}” will be deleted for everyone on ${day}, because its owner ${reason}.`,
    deletedIt: 'deleted it',
    deletedTheirAccount: 'deleted their account',
    itWontBeDeletedIf: 'It won’t be deleted if the person they invited agrees to take it over.',
    ifYouNeedItsTransactions: 'If you need the transactions, download them first.',
    goToReports: 'Go to Reports',
    staysNothingWasDeleted: (name: Value) => `“${name}” is staying. Nothing was deleted.`,
  },
});

/** Franja sobre las páginas mientras el espacio en que se trabaja esté por eliminarse. */
@Component({
  selector: 'app-deletion-notice',
  imports: [ErrorMessage, RouterLink],
  template: `
    @if (leaving(); as space) {
      <aside class="notice warning" [attr.aria-label]="t.thisSpaceWillBeDeleted">
        @if (active.isOwner()) {
          <p>
            {{ t.willBeDeletedForEveryone(space.name, day(space.deletionAt)) }}
          </p>
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="keep(space)"
          >
            {{ busy() ? t.oneMoment : t.keepTheSpace }}
          </button>
          <app-error-message [error]="error()" />
        } @else {
          <p>
            {{
              t.willBeDeletedByOwner(
                space.name,
                day(space.deletionAt),
                space.deletionReason === 'SPACE' ? t.deletedIt : t.deletedTheirAccount
              )
            }}
            @if (space.deletionReason === 'NEW_OWNER_PENDING') {
              {{ t.itWontBeDeletedIf }}
            }
            {{ t.ifYouNeedItsTransactions }}
          </p>
          @if (active.hasModule('REPORTS')) {
            <a class="btn" routerLink="/reports">{{ t.goToReports }}</a>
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
  protected readonly t = TEXT;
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
      this.toaster.show(TEXT.staysNothingWasDeleted(space.name));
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
