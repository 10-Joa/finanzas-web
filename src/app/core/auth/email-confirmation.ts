import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { me, resendVerification, verifyEmail } from '../../shared/api/functions';
import { ApiError } from '../http/api-error';
import { SILENT } from '../http/loading.interceptor';
import { Session } from './session';

/** Confirmar el correo: hace falta para invitar, aceptar invitaciones y usar archivos. */
@Injectable({ providedIn: 'root' })
export class EmailConfirmation {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly noticed = signal(false);

  /** Se confirmó, o se comprobó, en esta pestaña; no en otra que lo contó. */
  readonly here = this.noticed.asReadonly();

  async confirm(token: string): Promise<void> {
    await firstValueFrom(this.api.invoke(verifyEmail, { body: { token } }));
    this.noticed.set(true);
    this.session.confirmEmail();
  }

  /** `false`: el servidor no pudo enviarlo, o ya estaba confirmado. */
  async resend(): Promise<boolean> {
    const { emailSent } = await firstValueFrom(this.api.invoke(resendVerification));
    return emailSent;
  }

  /** Pudo confirmarlo en otro equipo, por ejemplo al abrir el correo en el celular. */
  async check(): Promise<void> {
    try {
      const user = await firstValueFrom(
        this.api.invoke(me, undefined, new HttpContext().set(SILENT, true)),
      );
      if (user.emailVerified && user.id === this.session.user()?.id) {
        this.noticed.set(true);
        this.session.confirmEmail();
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    }
  }
}
