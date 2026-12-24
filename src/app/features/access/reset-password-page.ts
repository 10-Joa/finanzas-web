import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormField, FormRoot } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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
      <app-page-header heading="Nueva contraseña" subtitle="Elige una que no uses en otro sitio" />
      <form class="form" [formRoot]="form.fields">
        <app-field label="Nueva contraseña (mínimo 8)">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.newPassword"
          />
        </app-field>
        <app-field label="Repetir contraseña">
          <input
            appControl
            type="password"
            autocomplete="new-password"
            [formField]="form.fields.repeated"
          />
        </app-field>
        <app-error-message [error]="form.error()" />
        <app-submit-button label="Guardar contraseña" [busy]="form.busy()" [wait]="form.wait()" />
      </form>
      <p class="hint">Al guardarla se cerrarán tus sesiones abiertas en otros dispositivos.</p>
    } @else {
      <div role="status">
        <app-page-header
          heading="Este enlace ya no sirve"
          subtitle="Caduca a los 15 minutos y se usa una sola vez. Pide otro para crear tu contraseña."
        />
      </div>
      <div class="form">
        <a class="btn btn-primary" routerLink="/forgot-password">Pedir otro enlace</a>
      </div>
    }
    <a class="link" routerLink="/login">Volver a entrar</a>
  `,
})
export class ResetPasswordPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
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
    this.session.close('person');
    this.toaster.show('Contraseña guardada. Entra con la nueva.');
    await this.router.navigateByUrl('/login');
  }
}
