import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Account } from '../../core/auth/account';
import { EmailConfirmation } from '../../core/auth/email-confirmation';
import { LinkTokens } from '../../core/auth/link-tokens';
import { ResendEmail } from '../../core/auth/resend-email';
import { Session } from '../../core/auth/session';
import { SessionLock } from '../../core/auth/session-lock';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Workspaces } from '../../core/workspace/workspaces';
import { Api } from '../../shared/api/api';
import { acceptInvitation, declineInvitation, previewInvitation } from '../../shared/api/functions';
import { InvitationPreview, Role } from '../../shared/api/models';
import { formatExpiry, formatInstant } from '../../shared/format/dates';
import { ROLE_LABELS } from '../../shared/format/labels';
import { liveNow } from '../../shared/format/live-now';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { JoinForm } from './join-form';
import { LANGUAGE, Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    theSpaceWillBeYours:
      'El espacio será tuyo, con todo lo que contiene: decides quién entra y qué se hace con él.',
    youllBeAbleToRecord: 'Podrás registrar y editar movimientos. No podrás gestionar miembros.',
    youllBeAbleToSee: 'Podrás consultar saldos y reportes. No podrás registrar ni editar.',
    invitationDeclined: 'Invitación rechazada',
    youDidntJoinTheSpace: 'No te uniste al espacio. El enlace ya no sirve.',
    goToMyFinances: 'Ir a mis finanzas',
    thisInvitationNoLongerWorks: 'Esta invitación ya no sirve',
    itExpiresAfter7Days: 'Caduca a los 7 días y se usa una sola vez. Pide otra a quien te invitó.',
    youveBeenInvited: 'Te invitaron',
    join: 'Únete a ',
    wantsToHandThisSpace: ' quiere pasarte este espacio',
    invitedYouAs: ' te invitó como ',
    createYourAccountToJoin: '. Crea tu cuenta para entrar.',
    theInvitation: (expiry: Value) => `La invitación ${expiry}.`,
    youDontNeedToCreate:
      'No necesitas crear nada más. Si luego quieres un espacio solo tuyo, lo creas en «Tus espacios».',
    declineTheInvitation: 'Rechazar la invitación',
    confirmYourEmailToJoin: 'Confirma tu correo para entrar a ',
    weSentALinkTo: 'Te enviamos un enlace a ',
    openItInThisBrowser: '. Al abrirlo en este navegador te unes.',
    ifYouOpenItOn: 'Si lo abres en otro equipo, vuelve después al enlace de la invitación.',
    thisInvitationIsForAnother: 'Esta invitación es para otra cuenta',
    itsFor: 'Es para ',
    andYoureSignedInAs: ' y entraste como ',
    oneMoment: 'Un momento…',
    signOutAndUseThat: 'Cerrar sesión y usar esa cuenta',
    continueWithMyAccount: 'Seguir con mi cuenta',
    wantsToHandTheirSpaces: ' quiere pasarte sus espacios',
    wantsToHandASpace: ' quiere pasarte un espacio',
    wantsToShareASpace: ' quiere compartir un espacio contigo',
    spaces: 'Espacios',
    space: 'Espacio',
    yourRole: 'Tu rol',
    joinAndAccept: 'Entrar y aceptar',
    acceptInvitation: 'Aceptar invitación',
    decline: 'Rechazar',
    ifYouHaveOtherSpaces:
      'Si tienes otros espacios, siguen aparte. Podrás cambiar entre ellos cuando quieras.',
    youllJoinAsAnEditor: (whose: Value, date: Value, invitedBy: Value) =>
      `Entrarás como editor y ${whose} el ${date}, cuando se elimine la cuenta de ${invitedBy}, salvo que cambie de idea.`,
    theyllBeYours: 'serán tuyos',
    itWillBeYours: 'será tuyo',
    itWillBeYoursWhen: (invitedBy: Value) => `Será tuyo al aceptar, y ${invitedBy} saldrá.`,
    isNowYours: (name: Value) => `«${name}» ahora es tuyo.`,
    youreNowPartOf: (name: Value) => `Ya formas parte de «${name}».`,
    youWereAlreadyPartOf: 'Ya eras parte de ese espacio.',
    theLinkWillStopWorking:
      'El enlace dejará de servir. Para unirte después tendrán que invitarte otra vez.',
  },
  en: {
    theSpaceWillBeYours:
      'The space will be yours, with everything in it: you decide who joins and what happens to it.',
    youllBeAbleToRecord:
      'You’ll be able to record and edit transactions. You won’t be able to manage members.',
    youllBeAbleToSee:
      'You’ll be able to see balances and reports. You won’t be able to record or edit.',
    invitationDeclined: 'Invitation declined',
    youDidntJoinTheSpace: 'You didn’t join the space. The link no longer works.',
    goToMyFinances: 'Go to my finances',
    thisInvitationNoLongerWorks: 'This invitation no longer works',
    itExpiresAfter7Days:
      'It expires after 7 days and can be used only once. Ask the person who invited you for another one.',
    youveBeenInvited: 'You’ve been invited',
    join: 'Join ',
    wantsToHandThisSpace: ' wants to hand this space over to you',
    invitedYouAs: ' invited you as ',
    createYourAccountToJoin: '. Create your account to join.',
    theInvitation: (expiry: Value) => `The invitation ${expiry}.`,
    youDontNeedToCreate:
      'You don’t need to create anything else. If you want a space of your own later, create it in “Your spaces”.',
    declineTheInvitation: 'Decline the invitation',
    confirmYourEmailToJoin: 'Confirm your email to join ',
    weSentALinkTo: 'We sent a link to ',
    openItInThisBrowser: '. Open it in this browser to join.',
    ifYouOpenItOn: 'If you open it on another device, come back to the invitation link afterwards.',
    thisInvitationIsForAnother: 'This invitation is for another account',
    itsFor: 'It’s for ',
    andYoureSignedInAs: ' and you’re signed in as ',
    oneMoment: 'One moment…',
    signOutAndUseThat: 'Sign out and use that account',
    continueWithMyAccount: 'Continue with my account',
    wantsToHandTheirSpaces: ' wants to hand their spaces over to you',
    wantsToHandASpace: ' wants to hand a space over to you',
    wantsToShareASpace: ' wants to share a space with you',
    spaces: 'Spaces',
    space: 'Space',
    yourRole: 'Your role',
    joinAndAccept: 'Join and accept',
    acceptInvitation: 'Accept invitation',
    decline: 'Decline',
    ifYouHaveOtherSpaces:
      'If you have other spaces, they stay separate. You can switch between them anytime.',
    youllJoinAsAnEditor: (whose: Value, date: Value, invitedBy: Value) =>
      `You’ll join as an editor and ${whose} on ${date}, when ${invitedBy}’s account is deleted, unless they change their mind.`,
    theyllBeYours: 'they’ll be yours',
    itWillBeYours: 'it will be yours',
    itWillBeYoursWhen: (invitedBy: Value) =>
      `It will be yours when you accept, and ${invitedBy} will leave.`,
    isNowYours: (name: Value) => `“${name}” is now yours.`,
    youreNowPartOf: (name: Value) => `You’re now part of “${name}”.`,
    youWereAlreadyPartOf: 'You were already part of that space.',
    theLinkWillStopWorking:
      'The link will stop working. To join later, they’ll have to invite you again.',
  },
});

const ABILITIES: Record<Role, string> = {
  OWNER: TEXT.theSpaceWillBeYours,
  EDITOR: TEXT.youllBeAbleToRecord,
  VIEWER: TEXT.youllBeAbleToSee,
};

/**
 * Destino del enlace de invitación: `/invitations#token=…`. Según quién lo abra: entrar, crear la cuenta, cambiar de
 * cuenta, confirmar el correo o decidir. Si ya había dicho que sí, al llegar aquí se une sola.
 */
@Component({
  selector: 'app-invitation-page',
  imports: [ErrorMessage, JoinForm, LoadState, PageHeader, ResendEmail, RouterLink],
  template: `
    @if (declined()) {
      <div role="status">
        <app-page-header [heading]="t.invitationDeclined" [subtitle]="t.youDidntJoinTheSpace" />
      </div>
      <div class="form">
        <a class="btn btn-primary" routerLink="/">{{ t.goToMyFinances }}</a>
      </div>
    } @else if (!links.invitation()) {
      <div role="status">
        <app-page-header
          [heading]="t.thisInvitationNoLongerWorks"
          [subtitle]="t.itExpiresAfter7Days"
        />
      </div>
      <div class="form">
        <a class="btn btn-primary" routerLink="/">{{ t.goToMyFinances }}</a>
      </div>
    } @else if (!invitation.hasValue()) {
      <app-page-header [heading]="t.youveBeenInvited" />
      <app-load-state [of]="invitation" />
    } @else {
      @let invited = invitation.value();
      @switch (step()) {
        @case ('join') {
          <app-page-header
            [heading]="t.join + invited.workspaceName"
            [subtitle]="
              (invited.role === 'OWNER'
                ? invited.invitedBy + t.wantsToHandThisSpace
                : invited.invitedBy + t.invitedYouAs + roles[invited.role]) +
              t.createYourAccountToJoin
            "
          />
          @if (!expired()) {
            <p class="hint">
              {{ t.theInvitation(expiry(invited.expiresAt, now(), { inside: true })) }}
            </p>
          }
          <app-join-form [email]="invited.email" (joining)="intend(true)" />
          <p class="hint">
            {{ t.youDontNeedToCreate }}
          </p>
          <button type="button" class="link" (click)="decline()">
            {{ t.declineTheInvitation }}
          </button>
        }
        @case ('waiting') {
          <div role="status">
            <app-page-header
              [heading]="t.confirmYourEmailToJoin + invited.workspaceName"
              [subtitle]="t.weSentALinkTo + invited.email + t.openItInThisBrowser"
            />
          </div>
          <div class="form">
            <app-resend-email />
            <p class="hint">
              {{ t.ifYouOpenItOn }}
            </p>
            @if (!expired()) {
              <p class="hint">
                {{ t.theInvitation(expiry(invited.expiresAt, now(), { inside: true })) }}
              </p>
            }
          </div>
        }
        @case ('other') {
          <app-page-header
            [heading]="t.thisInvitationIsForAnother"
            [subtitle]="
              t.itsFor + invited.email + t.andYoureSignedInAs + (session.user()?.email ?? '') + '.'
            "
          />
          <div class="form">
            <button
              type="button"
              class="btn btn-primary"
              [attr.aria-disabled]="busy() || null"
              (click)="switchAccount()"
            >
              {{ busy() ? t.oneMoment : t.signOutAndUseThat }}
            </button>
            <a class="btn" routerLink="/">{{ t.continueWithMyAccount }}</a>
          </div>
        }
        @default {
          <app-page-header
            [heading]="t.youveBeenInvited"
            [subtitle]="
              invited.invitedBy +
              (invited.role === 'OWNER'
                ? invited.otherWorkspaces
                  ? t.wantsToHandTheirSpaces
                  : t.wantsToHandASpace
                : t.wantsToShareASpace)
            "
          />
          <div class="form">
            <div class="card">
              <dl>
                <dt>{{ invited.otherWorkspaces ? t.spaces : t.space }}</dt>
                <dd>{{ spaces(invited) }}</dd>
                <dt>{{ t.yourRole }}</dt>
                <dd>{{ roles[invited.role] }}</dd>
              </dl>
              <p class="hint">{{ abilities[invited.role] }}</p>
              @if (invited.role === 'OWNER') {
                <p>{{ since(invited) }}</p>
              }
              @if (!expired()) {
                <p>{{ expiry(invited.expiresAt, now()) }}.</p>
              }
            </div>
            <app-error-message [error]="error()" />
            <button
              type="button"
              class="btn btn-primary"
              [attr.aria-disabled]="busy() || null"
              (click)="accept()"
            >
              {{ busy() ? t.oneMoment : step() === 'login' ? t.joinAndAccept : t.acceptInvitation }}
            </button>
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="busy() || null"
              (click)="decline()"
            >
              {{ t.decline }}
            </button>
            <p class="hint">
              {{ t.ifYouHaveOtherSpaces }}
            </p>
          </div>
        }
      }
    }
  `,
  styles: `
    :host {
      overflow-wrap: anywhere;
    }
    dl {
      margin: 0;
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0 0 var(--space-2);
      font-weight: 700;
    }
  `,
})
export class InvitationPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly account = inject(Account);
  private readonly active = inject(ActiveWorkspace);
  private readonly workspaces = inject(Workspaces);
  private readonly toaster = inject(Toaster);
  private readonly lock = inject(SessionLock);
  private readonly confirmation = inject(EmailConfirmation);
  protected readonly session = inject(Session);
  protected readonly links = inject(LinkTokens);
  protected readonly roles = ROLE_LABELS;
  protected readonly expiry = formatExpiry;
  protected readonly now = liveNow();
  protected readonly abilities = ABILITIES;
  protected readonly busy = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly declined = signal(false);
  /** Esta pestaña la terminó: lo que quede guardado ya no manda. */
  private finished = false;

  private readonly token = computed(() => this.links.invitation()?.token);
  protected readonly invitation = resource({
    params: () => this.token(),
    loader: async ({ params: token }) => {
      try {
        return await firstValueFrom(this.api.invoke(previewInvitation, { body: { token } }));
      } catch (error) {
        this.discardIfInvalid(error);
        throw error;
      }
    },
  });

  /** Según el reloj de este equipo, que puede estar mal: solo quita el plazo. Si ya no sirve lo dice el servidor. */
  protected readonly expired = computed(
    () =>
      this.invitation.hasValue() &&
      new Date(this.invitation.value().expiresAt).getTime() <= this.now(),
  );

  protected readonly step = computed(() => {
    const user = this.session.user();
    const invited = this.invitation.hasValue() ? this.invitation.value() : null;
    if (!user) {
      return invited?.hasAccount ? 'login' : 'join';
    }
    if (invited?.email.toLowerCase() !== user.email.toLowerCase()) {
      return 'other';
    }
    return this.links.invitation()?.accept && !user.emailVerified ? 'waiting' : 'decide';
  });

  constructor() {
    // Al llegar a cero se pregunta al servidor, y se insiste por si su reloj va algo más atrasado
    let wait = 1000;
    effect((onCleanup) => {
      if (this.expired() && this.invitation.status() === 'resolved' && !this.busy()) {
        const timer = setTimeout(() => this.invitation.reload(), wait);
        wait = 15_000;
        onCleanup(() => clearTimeout(timer));
      }
    });
    // Viene de confirmar el correo: si ya no hay invitación es que otra ventana terminó antes, no que haya vencido
    let hadToken = this.router.currentNavigation()?.extras.state?.['joining'] === true;
    let waited = false;
    effect(() => {
      const pending = this.links.invitation();
      const ready = this.invitation.hasValue() && this.step() === 'decide';
      waited ||= this.step() === 'waiting';
      // Si esperaba y el correo se confirmó en otra pestaña, se une aquella, que es la que se está mirando
      const mine = !waited || this.confirmation.here();
      untracked(() => {
        if (pending) {
          hadToken = true;
          this.finished = false;
          this.declined.set(false);
          if (pending.accept && ready && mine) {
            void this.accept();
          }
        } else if (hadToken && !this.finished) {
          // Se terminó en otra pestaña
          void this.leave();
        }
      });
    });
  }

  /** El enlace responde por todos. */
  protected spaces({ workspaceName, otherWorkspaces }: InvitationPreview): string {
    return new Intl.ListFormat(LANGUAGE).format([workspaceName, ...(otherWorkspaces ?? [])]);
  }

  /** Desde cuándo sería suyo. */
  protected since({ invitedBy, handoverAt, otherWorkspaces }: InvitationPreview): string {
    return handoverAt
      ? TEXT.youllJoinAsAnEditor(
          otherWorkspaces ? TEXT.theyllBeYours : TEXT.itWillBeYours,
          formatInstant(handoverAt, { time: false }),
          invitedBy,
        )
      : TEXT.itWillBeYoursWhen(invitedBy);
  }

  protected intend(accept: boolean): void {
    const token = this.token();
    if (token) {
      this.links.keepInvitation({ token, accept });
    }
  }

  protected async accept(): Promise<void> {
    const token = this.token();
    if (this.busy() || !token) {
      return;
    }
    const user = this.session.user();
    if (!user?.emailVerified) {
      this.intend(true);
      if (!user) {
        await this.router.navigate(['/login'], { queryParams: { returnUrl: '/invitations' } });
      }
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    // Por turnos: la invitación puede estar abierta en dos ventanas
    await this.lock.run(() => this.join(token), 'finanzas.invitation');
    this.busy.set(false);
  }

  private async join(token: string): Promise<void> {
    if (this.links.rereadInvitation()?.token !== token) {
      return; // Otra pestaña ya terminó
    }
    try {
      const workspace = await firstValueFrom(
        this.api.invoke(acceptInvitation, { body: { token } }),
      );
      this.finish();
      this.toaster.show(
        workspace.role === 'OWNER'
          ? TEXT.isNowYours(workspace.name)
          : TEXT.youreNowPartOf(workspace.name),
      );
      await this.workspaces.open(workspace);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'ALREADY_MEMBER') {
        this.finish();
        this.toaster.show(TEXT.youWereAlreadyPartOf);
        await this.leave();
      } else if (!this.discardIfInvalid(error)) {
        this.intend(false);
        this.error.set(error);
      }
    }
  }

  protected decline(): void {
    const token = this.token();
    if (this.busy() || !token) {
      return;
    }
    askToConfirm(this.dialog, {
      heading: TEXT.declineTheInvitation,
      message: TEXT.theLinkWillStopWorking,
      action: TEXT.decline,
      run: async () => {
        try {
          await firstValueFrom(this.api.invoke(declineInvitation, { body: { token } }));
        } catch (error) {
          if (!this.discardIfInvalid(error)) throw error;
          return;
        }
        this.declined.set(true);
        this.finish();
      },
    });
  }

  protected async switchAccount(): Promise<void> {
    if (!this.busy()) {
      this.busy.set(true);
      await this.account.signOut();
      this.busy.set(false);
    }
  }

  /** La lista de espacios pudo cambiar. */
  private async leave(): Promise<void> {
    if (this.active.loaded()) {
      await this.workspaces.refresh();
    }
    await this.router.navigateByUrl('/');
  }

  private finish(): void {
    this.finished = true;
    this.links.keepInvitation(null);
  }

  private discardIfInvalid(error: unknown): boolean {
    const invalid = error instanceof ApiError && error.code === 'TOKEN_INVALID_OR_EXPIRED';
    if (invalid) {
      this.finish();
    }
    return invalid;
  }
}
