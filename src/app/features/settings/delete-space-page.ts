import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace, isBeingDeleted } from '../../core/workspace/active-workspace';
import { Workspaces } from '../../core/workspace/workspaces';
import { Api } from '../../shared/api/api';
import { listMembers } from '../../shared/api/functions';
import { formatInstant } from '../../shared/format/dates';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { SaveSpacesCard } from '../../core/backup/save-spaces-card';
import { DELETE, HEIR_GONE, INVITE, SpaceChoiceCard, guestProblem } from './space-choice-card';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    deleteSpace: (name: Value) => `Eliminar «${name}»`,
    deleteASpace: 'Eliminar un espacio',
    backToSettings: 'Volver a Ajustes',
    isAlreadyGoingToBe: (name: Value, day: Value) =>
      `«${name}» ya se va a borrar el ${day}. Puedes conservarlo desde Ajustes, trabajando en ese espacio.`,
    isYourOnlySpaceAnd: (name: Value) =>
      `«${name}» es tu único espacio, y necesitas al menos uno. Para eliminarlo, crea otro antes.`,
    theInvitationIsReadyBut: 'La invitación está creada, pero el correo no salió',
    shareThisLinkWith: (email: Value) => `Comparte este enlace con ${email}`,
    copyItNowForSecurity:
      'Cópialo ahora: por seguridad no se vuelve a mostrar. Vence en 7 días, y el espacio sigue siendo tuyo hasta que acepte.',
    done: 'Listo',
    whatWillHappen: 'Qué pasará',
    itWillBeDeletedWith:
      'Se borrará con todo lo que contiene: cuentas, movimientos, proyectos y metas. Tus otros espacios no cambian.',
    youllHave: 'Tendrás',
    fourteenDays: '14 días para arrepentirte',
    everythingStaysTheSameUntil:
      '. Mientras tanto todo sigue igual; después no se podrá recuperar.',
    pendingInvitationsWillStopWorking: 'Las invitaciones pendientes dejarán de servir.',
    confirmItsYou: 'Confirma que eres tú',
    yourPassword: 'Tu contraseña',
    cancel: 'Cancelar',
    thatSpaceIsntYoursOr: 'Ese espacio no es tuyo o ya no existe.',
    chooseWhetherToHandIt: 'Falta elegir si lo pasas o lo borras.',
    enterYourPassword: 'Escribe tu contraseña.',
    invitationSentToTheyllBe: (email: Value) =>
      `Invitación enviada a ${email}. Será su dueño cuando acepte.`,
    doneYouHave14Days: 'Listo. Tienes 14 días para arrepentirte.',
    handOverTo: (name: Value) => `Pasar a ${name}`,
    sendTheInvitation: 'Enviar la invitación',
    deleteTheSpace: 'Eliminar el espacio',
    transferHint: 'Será su dueño desde este momento y tú saldrás. No se borra nada.',
    guestHint:
      'Le enviaremos una invitación. Cuando la acepte será su dueño y tú saldrás. Mientras tanto sigue siendo tuyo.',
  },
  en: {
    deleteSpace: (name: Value) => `Delete “${name}”`,
    deleteASpace: 'Delete a space',
    backToSettings: 'Back to Settings',
    isAlreadyGoingToBe: (name: Value, day: Value) =>
      `“${name}” is already going to be deleted on ${day}. You can keep it from Settings, while working in that space.`,
    isYourOnlySpaceAnd: (name: Value) =>
      `“${name}” is your only space, and you need at least one. To delete it, create another one first.`,
    theInvitationIsReadyBut: 'The invitation is ready, but the email wasn’t sent',
    shareThisLinkWith: (email: Value) => `Share this link with ${email}`,
    copyItNowForSecurity:
      'Copy it now: for security it won’t be shown again. It expires in 7 days, and the space is still yours until they accept.',
    done: 'Done',
    whatWillHappen: 'What will happen',
    itWillBeDeletedWith:
      'It will be deleted with everything in it: accounts, transactions, projects and goals. Your other spaces don’t change.',
    youllHave: 'You’ll have',
    fourteenDays: '14 days to change your mind',
    everythingStaysTheSameUntil:
      '. Everything stays the same until then; after that it can’t be recovered.',
    pendingInvitationsWillStopWorking: 'Pending invitations will stop working.',
    confirmItsYou: 'Confirm it’s you',
    yourPassword: 'Your password',
    cancel: 'Cancel',
    thatSpaceIsntYoursOr: 'That space isn’t yours or no longer exists.',
    chooseWhetherToHandIt: 'Choose whether to hand it over or delete it.',
    enterYourPassword: 'Enter your password.',
    invitationSentToTheyllBe: (email: Value) =>
      `Invitation sent to ${email}. They’ll be the owner once they accept.`,
    doneYouHave14Days: 'Done. You have 14 days to change your mind.',
    handOverTo: (name: Value) => `Hand over to ${name}`,
    sendTheInvitation: 'Send the invitation',
    deleteTheSpace: 'Delete the space',
    transferHint: 'They’ll be the owner from this moment and you’ll leave. Nothing is deleted.',
    guestHint:
      'We’ll send them an invitation. When they accept it, they’ll be the owner and you’ll leave. Until then it’s still yours.',
  },
});

/** Borrar un espacio propio dentro de 14 días, pasarlo a otro miembro en el momento o invitar a alguien de fuera a quedárselo. */
@Component({
  selector: 'app-delete-space-page',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    LoadState,
    PageHeader,
    RouterLink,
    SaveSpacesCard,
    SpaceChoiceCard,
    SubmitButton,
  ],
  template: `
    <app-page-header [heading]="space() ? t.deleteSpace(space()?.name ?? '') : t.deleteASpace">
      <a class="link" routerLink="/settings">{{ t.backToSettings }}</a>
    </app-page-header>
    @if (space(); as own) {
      @if (deleting(own)) {
        <p class="card">
          {{ t.isAlreadyGoingToBe(own.name, day(own.deletionAt)) }}
        </p>
      } @else if (!active.canDelete(own)) {
        <p class="card">
          {{ t.isYourOnlySpaceAnd(own.name) }}
        </p>
      } @else if (link(); as url) {
        <section class="card confirm" aria-labelledby="share">
          <h2 id="share">{{ t.theInvitationIsReadyBut }}</h2>
          <label>
            <span class="hint">{{ t.shareThisLinkWith(form.model().email.trim()) }}</span>
            <input class="control" readonly [value]="url" (focus)="selectAll($event)" />
          </label>
          <p class="hint">
            {{ t.copyItNowForSecurity }}
          </p>
          <div class="actions">
            <a class="btn btn-primary" routerLink="/settings">{{ t.done }}</a>
          </div>
        </section>
      } @else {
        <app-load-state [of]="members" />
        @if (members.hasValue()) {
          <form class="form" [formRoot]="form.fields">
            <section class="card" aria-labelledby="what">
              <h2 id="what">{{ t.whatWillHappen }}</h2>
              <ul>
                <li>
                  {{ t.itWillBeDeletedWith }}
                </li>
                <li>
                  {{ t.youllHave }} <strong>{{ t.fourteenDays }}</strong>{{
                    t.everythingStaysTheSameUntil
                  }}
                </li>
                <li>{{ t.pendingInvitationsWillStopWorking }}</li>
              </ul>
            </section>
            <app-save-spaces-card [spaces]="[own]" />
            <app-space-choice-card
              [space]="own"
              [others]="others()"
              [selected]="choice()"
              [disabled]="form.busy()"
              [transferHint]="t.transferHint"
              [guestHint]="t.guestHint"
              [address]="form.model().email"
              (addressChange)="write($event)"
              (choose)="choose($event)"
            />
            <section class="card confirm" aria-labelledby="confirm">
              <h2 id="confirm">{{ t.confirmItsYou }}</h2>
              <app-field [label]="t.yourPassword">
                <input
                  appControl
                  type="password"
                  autocomplete="current-password"
                  [formField]="form.fields.password"
                />
              </app-field>
              <p class="problem" role="alert">{{ undecided() }}</p>
              <app-error-message [error]="form.error()" />
              <div class="actions">
                <a class="btn" routerLink="/settings">{{ t.cancel }}</a>
                <app-submit-button
                  [label]="action()"
                  [danger]="choice() !== guest"
                  [busy]="form.busy()"
                  [wait]="form.wait()"
                />
              </div>
            </section>
          </form>
        }
      }
    } @else {
      <p class="card">{{ t.thatSpaceIsntYoursOr }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      max-inline-size: 44rem;
      overflow-wrap: anywhere;
    }
    ul {
      display: grid;
      gap: var(--space-2);
      margin-block-start: var(--space-2);
      padding-inline-start: var(--space-4);
    }
    .confirm {
      display: grid;
      gap: var(--space-3);
    }
    .problem {
      color: var(--color-danger);

      &:empty {
        display: none;
      }
    }
  `,
})
export class DeleteSpacePage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly workspaces = inject(Workspaces);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private readonly session = inject(Session);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly deleting = isBeingDeleted;
  /** De la ruta. */
  readonly workspaceId = input.required<string>();

  protected readonly space = computed(() =>
    this.active.all().find(({ id, role }) => id === this.workspaceId() && role === 'OWNER'),
  );
  protected readonly members = resource({
    params: () => this.space()?.id,
    loader: ({ params: workspaceId }) =>
      firstValueFrom(this.api.invoke(listMembers, { workspaceId })),
  });
  protected readonly others = computed(() =>
    this.members.hasValue() ? this.members.value().filter(({ role }) => role !== 'OWNER') : [],
  );

  protected readonly form = apiForm({
    initial: { choice: '', email: '', password: '' },
    rules: (path) => {
      validate(path.choice, () =>
        this.choice() ? undefined : { kind: 'required', message: TEXT.chooseWhetherToHandIt },
      );
      validate(path.email, ({ value }) => {
        const problem =
          this.choice() === INVITE
            ? guestProblem(value(), this.others(), this.session.user()?.email)
            : '';
        return problem ? { kind: 'email', message: problem } : undefined;
      });
      required(path.password, { message: TEXT.enterYourPassword });
    },
    fieldOfCode: { CURRENT_PASSWORD_INCORRECT: 'password' },
    send: async ({ email, password }) => {
      const space = this.space();
      const heir = this.heir();
      if (!space) {
        return;
      }
      if (this.choice() === INVITE) {
        const link = await this.workspaces.offer(space, email.trim(), password).catch(this.recheck);
        if (link) {
          this.link.set(link);
          return;
        }
        this.toaster.show(TEXT.invitationSentToTheyllBe(email.trim()));
        await this.router.navigateByUrl('/settings');
        return;
      }
      if (!heir) {
        await this.workspaces.requestDeletion(space, password);
        this.toaster.show(TEXT.doneYouHave14Days);
        await this.router.navigateByUrl('/settings');
        return;
      }
      await this.workspaces.transfer(space, heir, password).catch(this.recheck);
    },
  });
  /** Alguien entró o salió mientras se decidía: hay que volver a mirar quién hay. */
  private readonly recheck = (error: unknown): never => {
    if (error instanceof ApiError && HEIR_GONE.includes(error.code)) {
      this.members.reload();
    }
    throw error;
  };
  /** El enlace, si el correo no salió. */
  protected readonly link = signal<string | null>(null);
  protected readonly guest = INVITE;
  protected readonly action = computed(() => {
    const heir = this.heir();
    return heir
      ? TEXT.handOverTo(heir.name)
      : this.choice() === INVITE
        ? TEXT.sendTheInvitation
        : TEXT.deleteTheSpace;
  });
  /** A quién pasa, si aún puede recibirlo. */
  protected readonly heir = computed(() =>
    this.others().find(({ userId, leaving }) => userId === this.form.model().choice && !leaving),
  );
  protected readonly undecided = computed(() => {
    const { choice, email } = this.form.fields;
    const wrong = [choice(), email()].find((field) => field.dirty() && field.errors().length > 0);
    return wrong?.errors().at(0)?.message ?? '';
  });

  protected choice(): string | undefined {
    const { choice } = this.form.model();
    return choice === DELETE || choice === INVITE
      ? choice
      : // Si solo lo usa ella no hay a quién preguntar: se borra, salvo que diga otra cosa
        this.others().length === 0
        ? DELETE
        : this.heir()?.userId;
  }

  protected choose(choice: string): void {
    this.form.model.update((model) => ({ ...model, choice }));
  }

  protected write(email: string): void {
    this.form.model.update((model) => ({ ...model, email }));
  }

  protected selectAll(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  protected day(instant = ''): string {
    return formatInstant(instant, { time: false });
  }
}
