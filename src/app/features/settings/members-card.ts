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
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    membersAndRoles: 'Miembros y roles',
    invite: '+ Invitar',
    leaveTheSpace: 'Salir del espacio',
    nobodyElseCanJoinThis: 'Mientras se vaya a eliminar, nadie más puede entrar a este espacio.',
    toInvitePeopleConfirmYour: 'Para invitar, primero confirma tu correo.',
    you: 'Tú',
    roleOf: 'Rol de ',
    removeMember: (name: Value) => `Quitar a ${name}`,
    remove: 'Quitar',
    ownerEverythingEditorRecordsAnd:
      'Dueño: todo. Editor: registra y edita. Visualizador: consulta reportes y saldos.',
    pendingInvitations: 'Invitaciones pendientes',
    revokeTheInvitationTo: 'Anular la invitación a ',
    revoke: 'Anular',
    isNow: (name: Value, role: Value) => `${name} ahora es ${role}.`,
    theyllStopSeeingRightAway: (name: Value) =>
      `Dejará de ver «${name}» de inmediato. Lo que registró se conserva.`,
    youRemoved: (name: Value) => `Quitaste a ${name}.`,
    revokeTheInvitation: 'Anular la invitación',
    theLinkSentToWill: (email: Value) => `El enlace que recibió ${email} dejará de servir.`,
    invitationRevoked: 'Invitación anulada.',
  },
  en: {
    membersAndRoles: 'Members and roles',
    invite: '+ Invite',
    leaveTheSpace: 'Leave space',
    nobodyElseCanJoinThis: 'No one else can join while this space is set to be deleted.',
    toInvitePeopleConfirmYour: 'To invite people, confirm your email first.',
    you: 'You',
    roleOf: 'Role for ',
    removeMember: (name: Value) => `Remove ${name}`,
    remove: 'Remove',
    ownerEverythingEditorRecordsAnd:
      'Owner: full access. Editor: can add and edit. Viewer: can see reports and balances.',
    pendingInvitations: 'Pending invitations',
    revokeTheInvitationTo: 'Revoke the invitation to ',
    revoke: 'Revoke',
    isNow: (name: Value, role: Value) => `${name}’s role is now ${role}.`,
    theyllStopSeeingRightAway: (name: Value) =>
      `They’ll lose access to “${name}” right away. Everything they added is kept.`,
    youRemoved: (name: Value) => `You removed ${name}.`,
    revokeTheInvitation: 'Revoke invitation',
    theLinkSentToWill: (email: Value) => `The link sent to ${email} will stop working.`,
    invitationRevoked: 'Invitation revoked.',
  },
});

@Component({
  selector: 'app-members-card',
  imports: [ErrorMessage, LoadState],
  host: { role: 'region', 'aria-labelledby': 'members' },
  template: `
    <header>
      <h2 id="members">{{ t.membersAndRoles }}</h2>
      @if (owner() && session.user()?.emailVerified && !closing()) {
        <button type="button" class="btn btn-primary" (click)="invite()">{{ t.invite }}</button>
      } @else if (!owner()) {
        <button type="button" class="btn btn-danger" (click)="leave()">
          {{ t.leaveTheSpace }}
        </button>
      }
    </header>
    @if (owner() && closing()) {
      <p class="hint">{{ t.nobodyElseCanJoinThis }}</p>
    } @else if (owner() && !session.user()?.emailVerified) {
      <p class="hint">{{ t.toInvitePeopleConfirmYour }}</p>
    }
    <app-load-state [of]="members" />
    <ul class="rows">
      @for (member of members.hasValue() ? members.value() : []; track member.userId) {
        @let me = member.userId === session.user()?.id;
        <li>
          <div>
            <p>{{ me ? t.you : member.name }}</p>
            <p class="hint">{{ member.email }}</p>
          </div>
          @if (owner() && member.role !== 'OWNER') {
            <select
              class="control"
              [attr.aria-label]="t.roleOf + member.name"
              (change)="changeRole(member, $event)"
            >
              @for (role of assignable; track role) {
                <option [value]="role" [selected]="role === member.role">{{ roles[role] }}</option>
              }
            </select>
            <button
              type="button"
              class="btn"
              [attr.aria-label]="t.removeMember(member.name)"
              (click)="remove(member)"
            >
              {{ t.remove }}
            </button>
          } @else {
            <span>{{ roles[member.role] }}</span>
          }
        </li>
      }
    </ul>
    <app-error-message [error]="error()" />
    <p class="hint">
      {{ t.ownerEverythingEditorRecordsAnd }}
    </p>
    @if (owner()) {
      @if (invitations.error()) {
        <app-load-state [of]="invitations" />
      }
      @if (invitations.hasValue() && invitations.value().length > 0) {
        <h3>{{ t.pendingInvitations }}</h3>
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
                [attr.aria-label]="t.revokeTheInvitationTo + invitation.email"
                (click)="revoke(invitation)"
              >
                {{ t.revoke }}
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
  protected readonly t = TEXT;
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
      this.toaster.show(TEXT.isNow(member.name, ROLE_LABELS[role].toLowerCase()));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      select.value = member.role;
      this.error.set(error);
      this.members.reload(); // Quizá ya no es miembro
    }
  }

  protected remove(member: Member): void {
    askToConfirm(this.dialog, {
      heading: TEXT.removeMember(member.name),
      message: TEXT.theyllStopSeeingRightAway(this.workspace().name),
      action: TEXT.remove,
      run: async () => {
        await firstValueFrom(
          this.api.invoke(removeMember, {
            workspaceId: this.workspace().id,
            userId: member.userId,
          }),
        );
        this.members.reload();
        this.toaster.show(TEXT.youRemoved(member.name));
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
      heading: TEXT.revokeTheInvitation,
      message: TEXT.theLinkSentToWill(invitation.email),
      action: TEXT.revoke,
      run: async () => {
        await firstValueFrom(
          this.api.invoke(revokeInvitation, {
            workspaceId: this.workspace().id,
            invitationId: invitation.id,
          }),
        );
        this.invitations.reload();
        this.toaster.show(TEXT.invitationRevoked);
      },
    });
  }
}
