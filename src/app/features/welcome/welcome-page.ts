import { Component, effect, inject, input, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Account } from '../../core/auth/account';
import { loginUrl } from '../../core/auth/guards';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { MODULES, ModuleChoice } from '../../core/workspace/module-choice';
import { SpaceData, SpaceFields, spaceData, spaceRules } from '../../core/workspace/space-fields';
import { Workspaces } from '../../core/workspace/workspaces';
import { Api } from '../../shared/api/api';
import { createAccount } from '../../shared/api/functions';
import { AccountInput } from '../../shared/api/models';
import { parseAmount } from '../../shared/format/amounts';
import { ACCOUNT_TYPE_LABELS } from '../../shared/format/labels';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';

/** Las tarjetas y los tipos propios se crean en Cuentas. */
type FirstType = 'CASH' | 'SAVINGS';

interface FirstSteps extends SpaceData {
  accountName: string;
  accountType: FirstType;
  openingBalance: string;
}

/** Para quien no tiene ningún espacio: recién registrado, o salió del único que compartía. */
@Component({
  selector: 'app-welcome-page',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    ModuleChoice,
    PageHeader,
    RouterLink,
    SpaceFields,
    SubmitButton,
  ],
  template: `
    <app-page-header
      heading="Crea tu primer espacio"
      subtitle="Paso 1 de 2. Ponle nombre y elige qué usar. Todo se puede cambiar luego en Ajustes."
    />
    <form class="form" [formRoot]="form.fields">
      <app-space-fields [fields]="form.fields" [initial]="initial" [brandNew]="true" />
      <app-module-choice [(selected)]="modules" [disabled]="form.busy()" />
      <app-field label="Tu primera cuenta (opcional, nómbrala como quieras)">
        <input
          appControl
          autocomplete="off"
          placeholder="Ej.: efectivo o tu banco"
          [formField]="form.fields.accountName"
        />
      </app-field>
      @if (form.model().accountName.trim()) {
        <app-field label="Tipo de cuenta">
          <select appControl [formField]="form.fields.accountType">
            @for (type of accountTypes; track type) {
              <option [value]="type">{{ typeLabels[type] }}</option>
            }
          </select>
        </app-field>
        <app-field [label]="'Saldo inicial (' + form.model().baseCurrency + ')'">
          <input
            appControl
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            [formField]="form.fields.openingBalance"
          />
        </app-field>
      }
      <app-error-message [error]="form.error()" />
      <app-submit-button label="Continuar" [busy]="form.busy()" [wait]="form.wait()" />
      <p class="hint">
        ¿Te invitaron a un espacio? No necesitas crear uno: abre el enlace de la invitación.
      </p>
      <a class="btn" routerLink="/welcome/backup">Tengo una copia de seguridad</a>
      <button
        type="button"
        class="btn"
        [attr.aria-disabled]="account.signingOut() || null"
        (click)="account.signOut()"
      >
        {{ account.signingOut() ? 'Cerrando…' : 'Cerrar sesión' }}
      </button>
    </form>
  `,
})
export class WelcomePage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly workspaces = inject(Workspaces);
  private readonly active = inject(ActiveWorkspace);
  protected readonly account = inject(Account);
  protected readonly modules = signal(MODULES);
  /** De la dirección: a dónde se iba antes de crear la cuenta. */
  readonly returnUrl = input<string>();

  /** Las tarjetas piden más datos: se crean en Cuentas. */
  protected readonly accountTypes: readonly FirstType[] = ['CASH', 'SAVINGS'];
  protected readonly typeLabels = ACCOUNT_TYPE_LABELS;
  protected readonly initial = spaceData();

  protected readonly form = apiForm<FirstSteps>({
    initial: { ...this.initial, accountName: '', accountType: 'CASH', openingBalance: '' },
    rules: (path) => {
      spaceRules(path);
      maxLength(path.accountName, 80, { message: 'Usa hasta 80 caracteres.' });
      validate(path.openingBalance, ({ value, valueOf }) =>
        valueOf(path.accountName).trim() && value().trim() && parseAmount(value()) === null
          ? { kind: 'amount', message: 'Escribe un monto como 1,500.00.' }
          : undefined,
      );
    },
    fieldOfCode: { ACCOUNT_NAME_TAKEN: 'accountName' },
    send: (value) => this.save(value),
  });

  constructor() {
    // Fuera del marco con menú nadie más lleva a Entrar cuando la sesión termina, aquí o en otra pestaña
    const session = inject(Session);
    effect(() => {
      if (!session.active()) {
        void this.router.navigateByUrl(loginUrl(this.router, null));
      }
    });
  }

  private async save({ accountName, accountType, openingBalance, ...space }: FirstSteps) {
    const data = { ...space, name: space.name.trim(), enabledModules: [...this.modules()] };
    // Si lo que falló fue la cuenta, el espacio ya existe: reintentar no crea otro
    const created = this.active.id();
    await (created ? this.workspaces.save(created, data) : this.workspaces.add(data));
    if (accountName.trim()) {
      await this.createAccount({
        name: accountName.trim(),
        type: accountType,
        currency: space.baseCurrency,
        openingBalance: parseAmount(openingBalance) ?? 0,
      });
    }
    // Reemplaza a esta: volver atrás y guardar otra vez crearía otra cuenta
    await this.router.navigate(['/welcome/categories'], {
      queryParams: { returnUrl: this.returnUrl() },
      replaceUrl: true,
    });
  }

  private async createAccount(body: AccountInput): Promise<void> {
    try {
      await firstValueFrom(this.api.invoke(createAccount, { body }));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // Aquí `name` es el del espacio: el de la cuenta tiene otro campo
      throw new ApiError(
        error.message,
        error.status,
        error.code,
        error.requestId,
        error.fieldErrors.map((failure) =>
          failure.field === 'name' ? { ...failure, field: 'accountName' } : failure,
        ),
        error.retryAfter,
      );
    }
  }
}
