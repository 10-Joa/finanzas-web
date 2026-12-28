import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { ApiError, displayable } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Workspaces } from '../../core/workspace/workspaces';
import { Workspace } from '../../shared/api/models';
import { formatInstant } from '../../shared/format/dates';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { DeleteAccountForm } from './delete-account-form';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    yourAccountWillBeDeleted: 'Tu cuenta se eliminará el ',
    untilThatDayYouCan:
      'Hasta ese día puedes recuperarla y todo volverá a estar como lo dejaste. Después no habrá forma de hacerlo.',
    oneMoment: 'Un momento…',
    recoverMyAccount: 'Recuperar mi cuenta',
    signingOut: 'Cerrando…',
    signOut: 'Cerrar sesión',
    thePersonYouWereHanding: (name: Value, day: Value) =>
      `La persona a la que ibas a pasar «${name}» no lo quiso, salió del espacio o también va a eliminar su cuenta. Si no eliges a otra, se borrará para todos el ${day}.`,
    youInvitedSomeoneToTake: (name: Value, day: Value) =>
      `Invitaste a alguien a quedarse con «${name}» y aún no acepta. Si no lo hace antes del ${day}, se borrará.`,
    youRecoveredYourAccountEverything: 'Recuperaste tu cuenta. Todo está como lo dejaste.',
  },
  en: {
    yourAccountWillBeDeleted: 'Your account will be deleted on ',
    untilThatDayYouCan:
      'Until that day you can recover it and everything will be as you left it. After that there will be no way to do it.',
    oneMoment: 'One moment…',
    recoverMyAccount: 'Recover my account',
    signingOut: 'Signing out…',
    signOut: 'Sign out',
    thePersonYouWereHanding: (name: Value, day: Value) =>
      `The person you were handing “${name}” to declined it, left the space or is also deleting their account. If you don’t choose someone else, it will be deleted for everyone on ${day}.`,
    youInvitedSomeoneToTake: (name: Value, day: Value) =>
      `You invited someone to take over “${name}” and they haven’t accepted yet. If they don’t before ${day}, it will be deleted.`,
    youRecoveredYourAccountEverything: 'You recovered your account. Everything is as you left it.',
  },
});

/** Lo único que ve quien pidió eliminar su cuenta y vuelve a entrar antes del día. */
@Component({
  selector: 'app-recover-account-page',
  imports: [DeleteAccountForm, ErrorMessage, PageHeader],
  template: `
    @if (session.user()?.deletionAt; as at) {
      <app-page-header [heading]="t.yourAccountWillBeDeleted + day(at)" />
      <p>
        {{ t.untilThatDayYouCan }}
      </p>
      <app-error-message [error]="error()" />
      <div class="buttons">
        <button
          type="button"
          class="btn btn-primary"
          [attr.aria-disabled]="busy() || null"
          (click)="recover()"
        >
          {{ busy() ? t.oneMoment : t.recoverMyAccount }}
        </button>
        <button
          type="button"
          class="btn"
          [attr.aria-disabled]="account.signingOut() || null"
          (click)="account.signOut()"
        >
          {{ account.signingOut() ? t.signingOut : t.signOut }}
        </button>
      </div>
      @for (space of orphans(); track space.id) {
        <p class="notice warning" role="status">
          {{ t.thePersonYouWereHanding(space.name, day(at)) }}
        </p>
      }
      @for (space of waiting(); track space.id) {
        <p class="notice" role="status">
          {{ t.youInvitedSomeoneToTake(space.name, day(at)) }}
        </p>
      }
      <app-delete-account-form />
    }
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block: var(--space-4) var(--space-6);
    }
    .notice {
      margin-block-end: var(--space-3);
    }
  `,
})
export class RecoverAccountPage {
  protected readonly t = TEXT;
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private readonly workspaces = inject(Workspaces);
  private readonly active = inject(ActiveWorkspace);
  protected readonly account = inject(Account);
  protected readonly session = inject(Session);
  protected readonly busy = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);
  /** Los suyos sin nadie que los reciba: aún puede elegir. */
  protected readonly orphans = computed(() => this.mine('NEW_OWNER_LEFT'));
  /** Los que esperan a que alguien de fuera acepte. */
  protected readonly waiting = computed(() => this.mine('NEW_OWNER_PENDING'));

  constructor() {
    // La recuperó o cerró la sesión, aquí o en otra pestaña: sin sesión, de «/» se pasa a Entrar
    effect(() => {
      if (!this.session.user()?.deletionAt) {
        void this.router.navigateByUrl('/');
      }
    });
  }

  private mine(reason: Workspace['deletionReason']): Workspace[] {
    return this.active
      .all()
      .filter(({ role, deletionReason }) => role === 'OWNER' && deletionReason === reason);
  }

  protected async recover(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      // Sus espacios ya no se borran
      await this.account.recover(() => this.workspaces.refresh());
      this.toaster.show(TEXT.youRecoveredYourAccountEverything);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(displayable(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected day(instant: string): string {
    return formatInstant(instant, { time: false });
  }
}
