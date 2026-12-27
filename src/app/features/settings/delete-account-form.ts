import { Component, computed, inject, resource, signal } from '@angular/core';
import { FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { isBeingDeleted } from '../../core/workspace/active-workspace';
import { Workspaces } from '../../core/workspace/workspaces';
import { Api } from '../../shared/api/api';
import { listMembers, listWorkspaces } from '../../shared/api/functions';
import { Member, SpaceChoice, Workspace } from '../../shared/api/models';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { LoadState } from '../../shared/ui/load-state';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { SaveSpacesCard } from '../../core/backup/save-spaces-card';
import { DELETE, HEIR_GONE, INVITE, SpaceChoiceCard, guestProblem } from './space-choice-card';

const NOTHING: Record<string, string | undefined> = {};
/** Alguien entró o salió de un espacio mientras se decidía. */
const OUTDATED = ['SPACE_DECISION_REQUIRED', ...HEIR_GONE];

const sameEmail = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase();

interface OwnSpace {
  space: Workspace;
  others: Member[];
}

/**
 * Dice qué pasa con cada espacio propio y deja elegir a quién pasa. Lo usan quien va a eliminar su cuenta y
 * quien ya lo pidió y quiere cambiar lo que eligió.
 */
@Component({
  selector: 'app-delete-account-form',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    LoadState,
    RouterLink,
    SaveSpacesCard,
    SpaceChoiceCard,
    SubmitButton,
  ],
  template: `
    <app-load-state [of]="data" />
    @if (data.hasValue()) {
      <form class="form" [formRoot]="form.fields">
        @if (!again()) {
          <section class="card" aria-labelledby="what">
            <h2 id="what">Qué pasará</h2>
            <ul>
              <li>Se cerrará tu sesión en todos tus dispositivos.</li>
              <li>
                Tendrás <strong>14 días para arrepentirte</strong>: entra con tu correo y tu
                contraseña, y recupérala tal como la dejaste.
              </li>
              <li>Después no se podrá recuperar, y tu correo quedará libre.</li>
              @if (erased().length > 0) {
                <li>
                  Se borrará con todo lo que contiene:
                  <strong>{{ names(erased()) }}</strong>.
                </li>
              }
              @if (data.value().guest.length > 0) {
                <li>
                  Saldrás de <strong>{{ names(data.value().guest) }}</strong>. Lo que anotaste se
                  queda allí, a nombre de «Usuario eliminado» y un número.
                </li>
              }
            </ul>
          </section>
        }

        @if (data.value().own.length > 0) {
          <app-save-spaces-card [spaces]="ownSpaces()" />
        }

        @for (own of open(); track own.space.id) {
          <app-space-choice-card
            [space]="own.space"
            [others]="own.others"
            [selected]="chosen(own)"
            [disabled]="form.busy()"
            transferHint="Será su dueño ese día. Si sale antes o también elimina su cuenta, te avisaremos y tendrás al menos 3 días para elegir a otra persona."
            guestHint="Le enviaremos una invitación. Si la acepta antes, será su dueño ese día. Si no la acepta, el espacio se borrará."
            [address]="form.model().emails[own.space.id] ?? ''"
            (addressChange)="write(own, $event)"
            (choose)="choose(own, $event)"
          />
        }

        @if (open().length > 1) {
          <section class="card confirm" aria-labelledby="same">
            <div>
              <h2 id="same">¿Todos para la misma persona?</h2>
              <p class="hint">
                Escribe su correo y será la elegida en todos tus espacios. Si es de fuera, le
                llegará una sola invitación. Arriba puedes cambiar los que quieras.
              </p>
            </div>
            <div class="same">
              <label>
                <span class="hint">Correo de la nueva persona dueña</span>
                <input
                  class="control"
                  type="email"
                  autocomplete="off"
                  maxlength="254"
                  placeholder="carla@correo.com"
                  [disabled]="form.busy()"
                  [value]="heir()"
                  (input)="heir.set(valueOf($event))"
                  (keydown.enter)="$event.preventDefault(); giveAll()"
                />
              </label>
              <button type="button" class="btn" [disabled]="form.busy()" (click)="giveAll()">
                Pasarle todos
              </button>
            </div>
            <p class="problem" role="alert">{{ heirProblem() }}</p>
            <p class="given" role="status">{{ given() }}</p>
          </section>
        }

        @if (!again() || open().length > 0) {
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
              @if (!again()) {
                <a class="btn" routerLink="/settings">Cancelar</a>
              }
              <app-submit-button
                [label]="again() ? 'Guardar lo elegido' : 'Eliminar mi cuenta'"
                [danger]="!again()"
                [busy]="form.busy()"
                [wait]="form.wait()"
              />
            </div>
          </section>
        }
      </form>
    }
  `,
  styles: `
    :host {
      display: block;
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
    .same {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2);

      label {
        display: grid;
        flex: 1 1 14rem;
        gap: var(--space-1);
      }
    }
    .given:empty {
      display: none;
    }
    .problem {
      color: var(--color-danger);

      &:empty {
        display: none;
      }
    }
  `,
})
export class DeleteAccountForm {
  private readonly api = inject(Api);
  private readonly account = inject(Account);
  private readonly workspaces = inject(Workspaces);
  private readonly toaster = inject(Toaster);
  private readonly session = inject(Session);
  /** Ya lo pidió: solo cambia lo que eligió. */
  protected readonly again = computed(() => !!this.session.user()?.deletionAt);

  protected readonly data = resource({
    loader: async () => {
      const spaces = await firstValueFrom(this.api.invoke(listWorkspaces));
      const own = await Promise.all(
        spaces.filter(({ role }) => role === 'OWNER').map((space) => this.withMembers(space)),
      );
      return { own, guest: spaces.filter(({ role }) => role !== 'OWNER') };
    },
  });
  private readonly own = computed(() => (this.data.hasValue() ? this.data.value().own : []));
  /** Sobre un espacio que ya se va a borrar no hay nada que decidir. */
  protected readonly open = computed(() =>
    this.own().filter(({ space }) => !isBeingDeleted(space)),
  );
  /** Lo que solo es suyo y no pasa a nadie. Lo de otros se elige abajo. */
  protected readonly erased = computed(() =>
    this.own()
      .filter(
        (own) =>
          isBeingDeleted(own.space) || (own.others.length === 0 && this.chosen(own) === DELETE),
      )
      .map(({ space }) => space),
  );
  protected readonly ownSpaces = computed(() => this.own().map(({ space }) => space));

  /** Por espacio, a quién pasa, `INVITE` o `DELETE`. Lo de otros no viene marcado: borrarlo no puede ser un descuido. */
  protected readonly form = apiForm({
    initial: { choices: NOTHING, emails: NOTHING, password: '' },
    rules: (path) => {
      validate(path.choices, () => {
        const missing = this.open().filter((own) => !this.chosen(own));
        if (missing.length > 0) {
          return {
            kind: 'required',
            message: `Falta elegir qué hacer con ${this.names(missing.map(({ space }) => space))}.`,
          };
        }
        for (const own of this.open().filter((one) => this.chosen(one) === INVITE)) {
          const problem = guestProblem(this.emailFor(own), own.others, this.session.user()?.email);
          if (problem) {
            return { kind: 'email', message: `«${own.space.name}»: ${problem}` };
          }
        }
        return undefined;
      });
      required(path.password, { message: 'Escribe tu contraseña.' });
    },
    fieldOfCode: { CURRENT_PASSWORD_INCORRECT: 'password' },
    send: async ({ password }) => {
      const again = this.again();
      // Lo que solo usa ella se borra sin tener que decirlo
      const told = this.open().filter(
        (own) => own.others.length > 0 || this.chosen(own) !== DELETE,
      );
      const spaces = told.map((own): SpaceChoice => {
        const choice = this.chosen(own);
        const workspaceId = own.space.id;
        return choice === DELETE
          ? { workspaceId, action: 'DELETE' }
          : choice === INVITE
            ? { workspaceId, action: 'INVITE', email: this.emailFor(own) }
            : { workspaceId, action: 'TRANSFER', newOwnerId: choice };
      });
      try {
        await this.account.requestDeletion({ password, spaces });
      } catch (error) {
        if (error instanceof ApiError && OUTDATED.includes(error.code)) {
          this.data.reload();
        }
        throw error;
      }
      if (again) {
        // Qué espacios se borrarán lo dice el servidor
        await this.workspaces.refresh();
        this.form.model.set({ choices: NOTHING, emails: NOTHING, password: '' });
        this.heir.set('');
        this.asked.set(false);
        this.toaster.show('Guardado. La fecha no cambia.');
        return;
      }
      this.toaster.show('Listo. Tienes 14 días para recuperar tu cuenta: entra cuando quieras.');
    },
  });
  protected readonly undecided = computed(() => {
    const choices = this.form.fields.choices();
    return choices.dirty() ? (choices.errors().at(0)?.message ?? '') : '';
  });

  /** Lo elegido, si esa persona aún puede recibirlo. */
  protected chosen({ space, others }: OwnSpace): string | undefined {
    // En lo que solo usa ella se da por hecho que se borra, salvo que ya hubiera invitado a alguien
    const usual =
      others.length === 0 && !space.deletionReason?.startsWith('NEW_OWNER') ? DELETE : undefined;
    const choice = this.form.model().choices[space.id] ?? usual;
    return choice === DELETE ||
      choice === INVITE ||
      others.some(({ userId, leaving }) => userId === choice && !leaving)
      ? choice
      : undefined;
  }

  protected choose({ space }: OwnSpace, choice: string): void {
    this.form.model.update((model) => ({
      ...model,
      choices: { ...model.choices, [space.id]: choice },
    }));
  }

  protected write({ space }: OwnSpace, address: string): void {
    this.form.model.update((model) => ({
      ...model,
      emails: { ...model.emails, [space.id]: address },
    }));
  }

  private emailFor({ space }: OwnSpace): string {
    return (this.form.model().emails[space.id] ?? '').trim();
  }

  /** El correo de quien se quedaría con todo. */
  protected readonly heir = signal('');
  private readonly asked = signal(false);
  protected readonly heirProblem = computed(() => {
    if (!this.asked()) {
      return '';
    }
    const leaving = this.open().some(({ others }) => this.member(others)?.leaving);
    return leaving
      ? 'Esa persona también va a eliminar su cuenta. Elige a otra.'
      : guestProblem(this.heir(), [], this.session.user()?.email);
  });
  /** Solo mientras siga siendo cierto: después se puede cambiar alguno. */
  protected readonly given = computed(() =>
    this.asked() && !this.heirProblem() && this.open().every((own) => this.isForHeir(own))
      ? `${this.names(this.open().map(({ space }) => space))} pasarán a ${this.heir().trim()}. Falta confirmar abajo.`
      : '',
  );

  /** Donde ya es miembro se le pasa sin invitarla. */
  protected giveAll(): void {
    this.asked.set(true);
    if (this.heirProblem()) {
      return;
    }
    for (const own of this.open()) {
      this.choose(own, this.member(own.others)?.userId ?? INVITE);
      this.write(own, this.heir().trim());
    }
  }

  private isForHeir(own: OwnSpace): boolean {
    const member = this.member(own.others);
    return member
      ? this.chosen(own) === member.userId
      : this.chosen(own) === INVITE && sameEmail(this.emailFor(own), this.heir());
  }

  private member(others: readonly Member[]): Member | undefined {
    return others.find(({ email }) => sameEmail(email, this.heir()));
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected names(spaces: readonly Workspace[]): string {
    return new Intl.ListFormat('es').format(spaces.map(({ name }) => `«${name}»`));
  }

  private async withMembers(space: Workspace): Promise<OwnSpace> {
    const members = await firstValueFrom(this.api.invoke(listMembers, { workspaceId: space.id }));
    return { space, others: members.filter(({ role }) => role !== 'OWNER') };
  }
}
