import { Dialog } from '@angular/cdk/dialog';
import { Component, inject, input, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Session } from '../../core/auth/session';
import { ApiError } from '../../core/http/api-error';
import { isBeingDeleted } from '../../core/workspace/active-workspace';
import { askToLeave } from '../../core/workspace/leave-space-dialog';
import { Api } from '../../shared/api/api';
import {
  listInvitations,
  listMembers,
  removeMember,
  revokeInvitation,
  updateMemberRole,
} from '../../shared/api/functions';
import { Invitation, InviteRole, Member, Workspace } from '../../shared/api/models';
import { formatExpiry } from '../../shared/format/dates';
import { ROLE_LABELS } from '../../shared/format/labels';
import { liveNow } from '../../shared/format/live-now';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { Toaster } from '../../shared/ui/toast';
import { InviteDialog } from './invite-dialog';

@Component({
  selector: 'app-members-card',
  imports: [ErrorMessage, LoadState],
  host: { role: 'region', 'aria-labelledby': 'members' },
  template: `
    <header>
      <h2 id="members">Miembros y roles</h2>
      @if (owner() && session.user()?.emailVerified && !closing()) {
        <button type="button" class="btn btn-primary" (click)="invite()">+ Invitar</button>
      } @else if (!owner()) {
        <button type="button" class="btn btn-danger" (click)="leave()">Salir del espacio</button>
      }
    </header>
    @if (owner() && closing()) {
      <p class="hint">Mientras se vaya a eliminar, nadie más puede entrar a este espacio.</p>
    } @else if (owner() && !session.user()?.emailVerified) {
      <p class="hint">Para invitar, primero confirma tu correo.</p>
    }
    <app-load-state [of]="members" />
    <ul class="rows">
      @for (member of members.hasValue() ? members.value() : []; track member.userId) {
        @let me = member.userId === session.user()?.id;
        <li>
          <div>
            <p>{{ me ? 'Tú' : member.name }}</p>
            <p class="hint">{{ member.email }}</p>
          </div>
          @if (owner() && member.role !== 'OWNER') {
            <select
              class="control"
              [attr.aria-label]="'Rol de ' + member.name"
              (change)="changeRole(member, $event)"
            >
              @for (role of assignable; track role) {
                <option [value]="role" [selected]="role === member.role">{{ roles[role] }}</option>
              }
            </select>
            <button
              type="button"
              class="btn"
              [attr.aria-label]="'Quitar a ' + member.name"
              (click)="remove(member)"
            >
              Quitar
            </button>
          } @else {
            <span>{{ roles[member.role] }}</span>
          }
        </li>
      }
    </ul>
    <app-error-message [error]="error()" />
    <p class="hint">
      Dueño: todo. Editor: registra y edita. Visualizador: consulta reportes y saldos.
    </p>
    @if (owner()) {
      @if (invitations.error()) {
        <app-load-state [of]="invitations" />
      }
      @if (invitations.hasValue() && invitations.value().length > 0) {
        <h3>Invitaciones pendientes</h3>
        <ul class="rows">
          @for (invitation of invitations.value(); track invitation.id) {
            <li>
              <div>
                <p>{{ invitation.email }}</p>
                <p class="hint">
                  {{ roles[invitation.role] }} · {{ expiry(invitation.expiresAt, now()) }}
                </p>
              </div>
              <button
                type="button"
                class="btn"
                [attr.aria-label]="'Anular la invitación a ' + invitation.email"
                (click)="revoke(invitation)"
              >
                Anular
              </button>
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-block-size: var(--touch);
      margin-block-end: var(--space-2);
    }
    select {
      inline-size: auto;
    }
    ul + app-error-message + .hint {
      padding-block-start: var(--space-2);
    }
    h3 {
      margin: var(--space-4) 0 var(--space-2);
      font-size: var(--text-h2);
    }
  `,
})
export class MembersCard {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  protected readonly session = inject(Session);
  readonly workspace = input.required<Workspace>();
  protected readonly owner = () => this.workspace().role === 'OWNER';
  protected readonly closing = () => isBeingDeleted(this.workspace());
  protected readonly roles = ROLE_LABELS;
  protected readonly expiry = formatExpiry;
  protected readonly now = liveNow();
  protected readonly assignable: readonly InviteRole[] = ['EDITOR', 'VIEWER'];
  protected readonly error = signal<ApiError | null>(null);

  protected readonly members = resource({
    params: () => this.workspace().id,
    loader: ({ params: workspaceId }) =>
      firstValueFrom(this.api.invoke(listMembers, { workspaceId })),
  });
  /** Solo las ve el dueño. */
  protected readonly invitations = resource({
    params: () => (this.owner() ? this.workspace().id : undefined),
    loader: ({ params: workspaceId }) =>
      firstValueFrom(this.api.invoke(listInvitations, { workspaceId })),
  });

  protected leave(): void {
    askToLeave(this.dialog, this.workspace());
  }

  protected async changeRole(member: Member, event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const role = select.value as InviteRole;
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.invoke(updateMemberRole, {
          workspaceId: this.workspace().id,
          userId: member.userId,
          body: { role },
        }),
      );
      this.members.update((all) =>
        all?.map((known) => (known.userId === member.userId ? { ...known, role } : known)),
      );
      this.toaster.show(`${member.name} ahora es ${ROLE_LABELS[role].toLowerCase()}.`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      select.value = member.role;
      this.error.set(error);
      this.members.reload(); // Quizá ya no es miembro
    }
  }

  protected remove(member: Member): void {
    askToConfirm(this.dialog, {
      heading: `Quitar a ${member.name}`,
      message: `Dejará de ver «${this.workspace().name}» de inmediato. Lo que registró se conserva.`,
      action: 'Quitar',
      run: async () => {
        await firstValueFrom(
          this.api.invoke(removeMember, {
            workspaceId: this.workspace().id,
            userId: member.userId,
          }),
        );
        this.members.reload();
        this.toaster.show(`Quitaste a ${member.name}.`);
      },
    });
  }

  protected invite(): void {
    this.dialog
      .open(InviteDialog, { ...FORM_DIALOG, data: this.workspace() })
      .closed.subscribe(() => this.invitations.reload());
  }

  protected revoke(invitation: Invitation): void {
    askToConfirm(this.dialog, {
      heading: 'Anular la invitación',
      message: `El enlace que recibió ${invitation.email} dejará de servir.`,
      action: 'Anular',
      run: async () => {
        await firstValueFrom(
          this.api.invoke(revokeInvitation, {
            workspaceId: this.workspace().id,
            invitationId: invitation.id,
          }),
        );
        this.invitations.reload();
        this.toaster.show('Invitación anulada.');
      },
    });
  }
}
