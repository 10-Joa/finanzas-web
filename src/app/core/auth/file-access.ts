import { Injectable, inject } from '@angular/core';
import { Value, texts } from '../../shared/i18n/language';
import { Toaster } from '../../shared/ui/toast';
import { ApiError } from '../http/api-error';
import { EmailConfirmation } from './email-confirmation';
import { Session } from './session';

const TEXT = texts({
  es: {
    confirmFirst: 'Confirma tu correo para subir o descargar archivos.',
    resendEmail: 'Reenviar correo',
    weSentAnotherLinkTo: (email: Value) => `Te enviamos otro enlace a ${email}.`,
    weCouldntSendItTry: 'No pudimos enviarlo. Inténtalo más tarde.',
  },
  en: {
    confirmFirst: 'Confirm your email to upload or download files.',
    resendEmail: 'Resend email',
    weSentAnotherLinkTo: (email: Value) => `We sent another link to ${email}.`,
    weCouldntSendItTry: 'We couldn’t send it. Try again later.',
  },
});

/** Los archivos exigen el correo confirmado: son lo que más ocupa. El servidor también lo comprueba. */
@Injectable({ providedIn: 'root' })
export class FileAccess {
  private readonly session = inject(Session);
  private readonly confirmation = inject(EmailConfirmation);
  private readonly toaster = inject(Toaster);

  /** Si se puede subir. Si no, lo explica y ofrece otro correo. */
  canUpload(): boolean {
    if (this.session.user()?.emailVerified !== false) {
      return true;
    }
    this.toaster.show(TEXT.confirmFirst, {
      label: TEXT.resendEmail,
      run: () => void this.resend(),
    });
    // Pudo confirmarlo en otro equipo: al volver a pulsar ya se podrá
    void this.confirmation.check();
    return false;
  }

  /** Quien ya pidió eliminar su cuenta siempre puede llevarse sus datos. */
  canDownload(): boolean {
    return !!this.session.user()?.deletionAt || this.canUpload();
  }

  private async resend(): Promise<void> {
    try {
      const sent = await this.confirmation.resend();
      this.toaster.show(
        sent ? TEXT.weSentAnotherLinkTo(this.session.user()?.email ?? '') : TEXT.weCouldntSendItTry,
      );
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    }
  }
}
