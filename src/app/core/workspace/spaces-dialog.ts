import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { HttpContext } from '@angular/common/http';
import { Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { myInvitations } from '../../shared/api/functions';
import { Workspace } from '../../shared/api/models';
import { formatExpiry, formatInstant } from '../../shared/format/dates';
import { ROLE_LABELS } from '../../shared/format/labels';
import { liveNow } from '../../shared/format/live-now';
import { DialogFrame, FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { Session } from '../auth/session';
import { News } from '../history/news';
import { SILENT } from '../http/loading.interceptor';
import { ActiveWorkspace, isBeingDeleted } from './active-workspace';
import { CreateSpaceDialog } from './create-space-dialog';
import { askToLeave } from './leave-space-dialog';
import { Workspaces } from './workspaces';

@Component({
  selector: 'app-spaces-dialog',
  imports: [DialogFrame, RouterLink],
  template: `
    <app-dialog-frame heading="Tus espacios">
      <div class="form">
        <ul>
          @for (workspace of active.all(); track workspace.id) {
            <li class="card" [class.current]="workspace.id === active.id()">
              <div class="info">
                <header>
                  <h3>{{ workspace.name }}</h3>
                  @if (workspace.id === active.id()) {
                    <span class="tag">Actual</span>
                  } @else if (news.elsewhere().has(workspace.id)) {
                    <span class="news"><span class="dot"></span>Con novedades</span>
                  }
                </header>
                <p class="hint">{{ roles[workspace.role] }} · {{ workspace.baseCurrency }}</p>
                @if (workspace.deletionAt; as at) {
                  <p class="hint">Se borrará el {{ day(at) }}.</p>
                }
              </div>
              <div class="buttons">
                @if (workspace.id !== active.id()) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="'Cambiar a ' + workspace.name"
                    (click)="open(workspace)"
                  >
                    Cambiar
                  </button>
                }
                @if (workspace.role !== 'OWNER') {
                  <button
                    type="button"
                    class="btn btn-danger"
                    [attr.aria-label]="'Salir de ' + workspace.name"
                    (click)="leave(workspace)"
                  >
                    Salir
                  </button>
                } @else if (active.canDelete(workspace) && !deleting(workspace)) {
                  <a
                    class="btn btn-danger"
                    [routerLink]="['/settings/delete-space', workspace.id]"
                    [attr.aria-label]="'Eliminar ' + workspace.name"
                    >Eliminar</a
                  >
                }
              </div>
            </li>
          }
        </ul>
        @if (invitations.hasValue()) {
          @for (invitation of invitations.value(); track $index) {
            <p class="notice">
              @if (expired(invitation.expiresAt)) {
                La invitación de {{ invitation.invitedBy }} a «{{ invitation.workspaceName }}» ya
                venció. Pídele otra para unirte.
              } @else {
                {{ invitation.invitedBy }} te invitó a «{{ invitation.workspaceName }}». Abre el
                enlace que te envió para aceptar.
                <strong>{{ expiry(invitation.expiresAt, now()) }}.</strong>
              }
            </p>
          }
        }
        <button type="button" class="btn" (click)="create()">+ Crear nuevo espacio</button>
        <p class="hint">Cada espacio tiene sus propios datos, moneda y miembros.</p>
      </div>
    </app-dialog-frame>
  `,
  styles: `
    ul {
      display: grid;
      gap: var(--space-3);
      list-style: none;
    }
    /* Los botones van al costado; en el celular, donde no caben, bajan */
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      overflow-wrap: anywhere;
    }
    .info {
      flex: 1 1 9rem;
      min-inline-size: 0;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-2);
    }
    .news {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--color-primary-strong);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);

      &:empty {
        display: none;
      }
    }
    .current {
      border-color: var(--color-primary);
      box-shadow: inset 0 0 0 1px var(--color-primary);
    }
    h3 {
      margin: 0;
      font-size: var(--text-h2);
    }
    .notice {
      margin: 0;
    }
  `,
})
export class SpacesDialog {
  private readonly api = inject(Api);
  private readonly dialogs = inject(Dialog);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly workspaces = inject(Workspaces);
  private readonly session = inject(Session);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly news = inject(News);
  protected readonly roles = ROLE_LABELS;
  protected readonly expiry = formatExpiry;
  protected readonly deleting = isBeingDeleted;
  protected readonly now = liveNow();

  /** Solo un aviso: si falla no se muestra nada. Sin el correo confirmado el servidor no responde. */
  protected readonly invitations = resource({
    params: () => (this.session.user()?.emailVerified ? true : undefined),
    loader: () =>
      firstValueFrom(
        this.api.invoke(myInvitations, undefined, new HttpContext().set(SILENT, true)),
      ),
  });

  protected expired(instant: string): boolean {
    return new Date(instant).getTime() <= this.now();
  }

  protected async open(workspace: Workspace): Promise<void> {
    await this.workspaces.open(workspace);
    this.dialog.close();
  }

  protected day(instant: string): string {
    return formatInstant(instant, { time: false });
  }

  protected leave(workspace: Workspace): void {
    this.dialog.close();
    askToLeave(this.dialogs, workspace);
  }

  protected create(): void {
    this.dialog.close();
    this.dialogs.open(CreateSpaceDialog, FORM_DIALOG);
  }
}
