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

const ABILITIES: Record<Role, string> = {
  OWNER:
    'El espacio será tuyo, con todo lo que contiene: decides quién entra y qué se hace con él.',
  EDITOR: 'Podrás registrar y editar movimientos. No podrás gestionar miembros.',
  VIEWER: 'Podrás consultar saldos y reportes. No podrás registrar ni editar.',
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
        <app-page-header
          heading="Invitación rechazada"
          subtitle="No te uniste al espacio. El enlace ya no sirve."
        />
      </div>
      <div class="form"><a class="btn btn-primary" routerLink="/">Ir a mis finanzas</a></div>
    } @else if (!links.invitation()) {
      <div role="status">
        <app-page-header
          heading="Esta invitación ya no sirve"
          subtitle="Caduca a los 7 días y se usa una sola vez. Pide otra a quien te invitó."
        />
      </div>
      <div class="form"><a class="btn btn-primary" routerLink="/">Ir a mis finanzas</a></div>
    } @else if (!invitation.hasValue()) {
      <app-page-header heading="Te invitaron" />
      <app-load-state [of]="invitation" />
    } @else {
      @let invited = invitation.value();
      @switch (step()) {
        @case ('join') {
          <app-page-header
            [heading]="'Únete a ' + invited.workspaceName"
            [subtitle]="
              (invited.role === 'OWNER'
                ? invited.invitedBy + ' quiere pasarte este espacio'
                : invited.invitedBy + ' te invitó como ' + roles[invited.role]) +
              '. Crea tu cuenta para entrar.'
            "
          />
          @if (!expired()) {
            <p class="hint">La invitación {{ expiry(invited.expiresAt, now()).toLowerCase() }}.</p>
          }
          <app-join-form [email]="invited.email" (joining)="intend(true)" />
          <p class="hint">
            No necesitas crear nada más. Si luego quieres un espacio solo tuyo, lo creas en «Tus
            espacios».
          </p>
          <button type="button" class="link" (click)="decline()">Rechazar la invitación</button>
        }
        @case ('waiting') {
          <div role="status">
            <app-page-header
              [heading]="'Confirma tu correo para entrar a ' + invited.workspaceName"
              [subtitle]="
                'Te enviamos un enlace a ' +
                invited.email +
                '. Al abrirlo en este navegador te unes.'
              "
            />
          </div>
          <div class="form">
            <app-resend-email />
            <p class="hint">
              Si lo abres en otro equipo, vuelve después al enlace de la invitación.
            </p>
            @if (!expired()) {
              <p class="hint">
                La invitación {{ expiry(invited.expiresAt, now()).toLowerCase() }}.
              </p>
            }
          </div>
        }
        @case ('other') {
          <app-page-header
            heading="Esta invitación es para otra cuenta"
            [subtitle]="
              'Es para ' + invited.email + ' y entraste como ' + (session.user()?.email ?? '') + '.'
            "
          />
          <div class="form">
            <button
              type="button"
              class="btn btn-primary"
              [attr.aria-disabled]="busy() || null"
              (click)="switchAccount()"
            >
              {{ busy() ? 'Un momento…' : 'Cerrar sesión y usar esa cuenta' }}
            </button>
            <a class="btn" routerLink="/">Seguir con mi cuenta</a>
          </div>
        }
        @default {
          <app-page-header
            heading="Te invitaron"
            [subtitle]="
              invited.invitedBy +
              (invited.role === 'OWNER'
                ? invited.otherWorkspaces
                  ? ' quiere pasarte sus espacios'
                  : ' quiere pasarte un espacio'
                : ' quiere compartir un espacio contigo')
            "
          />
          <div class="form">
            <div class="card">
              <dl>
                <dt>{{ invited.otherWorkspaces ? 'Espacios' : 'Espacio' }}</dt>
                <dd>{{ spaces(invited) }}</dd>
                <dt>Tu rol</dt>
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
              {{
                busy()
                  ? 'Un momento…'
                  : step() === 'login'
                    ? 'Entrar y aceptar'
                    : 'Aceptar invitación'
              }}
            </button>
            <button
              type="button"
              class="btn"
              [attr.aria-disabled]="busy() || null"
              (click)="decline()"
            >
              Rechazar
            </button>
            <p class="hint">
              Si tienes otros espacios, siguen aparte. Podrás cambiar entre ellos cuando quieras.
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
    return new Intl.ListFormat('es').format([workspaceName, ...(otherWorkspaces ?? [])]);
  }

  /** Desde cuándo sería suyo. */
  protected since({ invitedBy, handoverAt, otherWorkspaces }: InvitationPreview): string {
    return handoverAt
      ? `Entrarás como editor y ${otherWorkspaces ? 'serán tuyos' : 'será tuyo'} el ${formatInstant(handoverAt, { time: false })}, cuando se elimine la cuenta de ${invitedBy}, salvo que cambie de idea.`
      : `Será tuyo al aceptar, y ${invitedBy} saldrá.`;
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
          ? `«${workspace.name}» ahora es tuyo.`
          : `Ya formas parte de «${workspace.name}».`,
      );
      await this.workspaces.open(workspace);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'ALREADY_MEMBER') {
        this.finish();
        this.toaster.show('Ya eras parte de ese espacio.');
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
      heading: 'Rechazar la invitación',
      message: 'El enlace dejará de servir. Para unirte después tendrán que invitarte otra vez.',
      action: 'Rechazar',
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
