import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormField, FormRoot } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Account } from '../../core/auth/account';
import { Session } from '../../core/auth/session';
import { apiForm } from '../../core/forms/api-form';
import { newPassword, repeatedPassword } from '../../core/forms/password-rules';
import { ApiError } from '../../core/http/api-error';
import { Api } from '../../shared/api/api';
import { resetPassword } from '../../shared/api/functions';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    newPassword: 'Nueva contraseña',
    chooseOneYouDontUse: 'Elige una que no uses en otro sitio',
    newPasswordAtLeast8: 'Nueva contraseña (mínimo 8)',
    repeatPassword: 'Repetir contraseña',
    savePassword: 'Guardar contraseña',
    savingItWillSignYou: 'Al guardarla se cerrarán tus sesiones abiertas en otros dispositivos.',
    thisLinkNoLongerWorks: 'Este enlace ya no sirve',
    itExpiresAfter15Minutes:
      'Caduca a los 15 minutos y se usa una sola vez. Pide otro para crear tu contraseña.',
    requestAnotherLink: 'Pedir otro enlace',
    backToSignIn: 'Volver a entrar',
    passwordSavedSignInWith: 'Contraseña guardada. Entra con la nueva.',
  },
  en: {
    newPassword: 'New password',
    chooseOneYouDontUse: 'Choose one you don’t use anywhere else',
    newPasswordAtLeast8: 'New password (8+ characters)',
    repeatPassword: 'Confirm password',
    savePassword: 'Save password',
    savingItWillSignYou: 'You’ll be signed out on your other devices.',
    thisLinkNoLongerWorks: 'This link no longer works',
    itExpiresAfter15Minutes:
      'It expires after 15 minutes and works only once. Request a new one to create your password.',
    requestAnotherLink: 'Request a new link',
    backToSignIn: 'Back to sign in',
    passwordSavedSignInWith: 'Password saved. Sign in with the new one.',
  },
});

/** Destino del enlace del correo: `/reset-password#token=…`. */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    Control,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    PageHeader,
    RouterLink,
    SubmitButton,
  ],
  template: `
    @if (token()) {
      <app-page-header [heading]="t.newPassword" [subtitle]="t.chooseOneYouDontUse" />
      <form class="form" [formRoot]="form.fields">
        <app-field [label]="t.newPasswordAtLeast8">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.newPassword"
          />
        </app-field>
        <app-field [label]="t.repeatPassword">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.repeated"
          />
        </app-field>
        <app-error-message [error]="form.error()" />
        <app-submit-button [label]="t.savePassword" [busy]="form.busy()" [wait]="form.wait()" />
      </form>
      <p class="hint">{{ t.savingItWillSignYou }}</p>
    } @else {
      <div role="status">
        <app-page-header
          [heading]="t.thisLinkNoLongerWorks"
          [subtitle]="t.itExpiresAfter15Minutes"
        />
      </div>
      <div class="form">
        <a class="btn btn-primary" routerLink="/forgot-password">{{ t.requestAnotherLink }}</a>
      </div>
    }
    <a class="link" routerLink="/login">{{ t.backToSignIn }}</a>
  `,
})
export class ResetPasswordPage {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly account = inject(Account);
  private readonly toaster = inject(Toaster);
  protected readonly token = signal<string | null>(null);

  protected readonly form = apiForm({
    initial: { newPassword: '', repeated: '' },
    rules: (path) => {
      newPassword(path.newPassword);
      repeatedPassword(path.repeated, path.newPassword);
    },
    send: (value) => this.save(value.newPassword),
  });

  constructor() {
    const location = inject(Location);
    inject(ActivatedRoute)
      .fragment.pipe(takeUntilDestroyed())
      .subscribe((fragment) => {
        const token = new URLSearchParams(fragment ?? '').get('token');
        if (token) {
          this.token.set(token);
          // Que no quede en el historial ni en una captura de la barra de direcciones
          location.replaceState('/reset-password');
        }
      });
  }

  private async save(password: string): Promise<void> {
    try {
      await firstValueFrom(
        this.api.invoke(resetPassword, {
          body: { token: this.token() ?? '', newPassword: password },
        }),
      );
    } catch (error) {
      if (error instanceof ApiError && error.code === 'TOKEN_INVALID_OR_EXPIRED') {
        this.token.set(null);
        return;
      }
      throw error;
    }
    // El servidor cerró todas las sesiones de la cuenta, también la que hubiera en este navegador
    if (this.session.refreshToken()) {
      // Puede ser de otra cuenta, y el servidor solo cerró las de esta
      await this.account.signOut();
    } else {
      this.session.close('person');
    }
    this.toaster.show(TEXT.passwordSavedSignInWith);
    await this.router.navigateByUrl('/login');
  }
}
