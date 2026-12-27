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
    <app-page-header
      [heading]="space() ? 'Eliminar «' + space()?.name + '»' : 'Eliminar un espacio'"
    >
      <a class="link" routerLink="/settings">Volver a Ajustes</a>
    </app-page-header>
    @if (space(); as own) {
      @if (deleting(own)) {
        <p class="card">
          «{{ own.name }}» ya se va a borrar el {{ day(own.deletionAt) }}. Puedes conservarlo desde
          Ajustes, trabajando en ese espacio.
        </p>
      } @else if (!active.canDelete(own)) {
        <p class="card">
          «{{ own.name }}» es tu único espacio, y necesitas al menos uno. Para eliminarlo, crea otro
          antes.
        </p>
      } @else if (link(); as url) {
        <section class="card confirm" aria-labelledby="share">
          <h2 id="share">La invitación está creada, pero el correo no salió</h2>
          <label>
            <span class="hint">Comparte este enlace con {{ form.model().email.trim() }}</span>
            <input class="control" readonly [value]="url" (focus)="selectAll($event)" />
          </label>
          <p class="hint">
            Cópialo ahora: por seguridad no se vuelve a mostrar. Vence en 7 días, y el espacio sigue
            siendo tuyo hasta que acepte.
          </p>
          <div class="actions"><a class="btn btn-primary" routerLink="/settings">Listo</a></div>
        </section>
      } @else {
        <app-load-state [of]="members" />
        @if (members.hasValue()) {
          <form class="form" [formRoot]="form.fields">
            <section class="card" aria-labelledby="what">
              <h2 id="what">Qué pasará</h2>
              <ul>
                <li>
                  Se borrará con todo lo que contiene: cuentas, movimientos, proyectos y metas. Tus
                  otros espacios no cambian.
                </li>
                <li>
                  Tendrás <strong>14 días para arrepentirte</strong>. Mientras tanto todo sigue
                  igual; después no se podrá recuperar.
                </li>
                <li>Las invitaciones pendientes dejarán de servir.</li>
              </ul>
            </section>
            <app-save-spaces-card [spaces]="[own]" />
            <app-space-choice-card
              [space]="own"
              [others]="others()"
              [selected]="choice()"
              [disabled]="form.busy()"
              transferHint="Será su dueño desde este momento y tú saldrás. No se borra nada."
              guestHint="Le enviaremos una invitación. Cuando la acepte será su dueño y tú saldrás. Mientras tanto sigue siendo tuyo."
              [address]="form.model().email"
              (addressChange)="write($event)"
              (choose)="choose($event)"
            />
            <section class="card confirm" aria-labelledby="confirm">
              <h2 id="confirm">Confirma que eres tú</h2>
              <app-field label="Tu contraseña">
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
                <a class="btn" routerLink="/settings">Cancelar</a>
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
      <p class="card">Ese espacio no es tuyo o ya no existe.</p>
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
        this.choice()
          ? undefined
          : { kind: 'required', message: 'Falta elegir si lo pasas o lo borras.' },
      );
      validate(path.email, ({ value }) => {
        const problem =
          this.choice() === INVITE
            ? guestProblem(value(), this.others(), this.session.user()?.email)
            : '';
        return problem ? { kind: 'email', message: problem } : undefined;
      });
      required(path.password, { message: 'Escribe tu contraseña.' });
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
        this.toaster.show(`Invitación enviada a ${email.trim()}. Será su dueño cuando acepte.`);
        await this.router.navigateByUrl('/settings');
        return;
      }
      if (!heir) {
        await this.workspaces.requestDeletion(space, password);
        this.toaster.show('Listo. Tienes 14 días para arrepentirte.');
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
      ? `Pasar a ${heir.name}`
      : this.choice() === INVITE
        ? 'Enviar la invitación'
        : 'Eliminar el espacio';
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
