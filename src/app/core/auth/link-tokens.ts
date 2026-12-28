import { DOCUMENT, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { readStored, writeStored } from '../storage/browser-storage';

const VERIFICATION = 'finanzas.verification';
const INVITATION = 'finanzas.invitation';
/** En un equipo compartido no debe quedar para siempre. El enlace del correo sigue sirviendo. */
const INVITATION_MS = 24 * 60 * 60 * 1000;

export interface PendingInvitation {
  token: string;
  /** La persona ya dijo que sí: falta entrar, crear la cuenta o confirmar el correo. */
  accept: boolean;
}

/**
 * Tokens de los enlaces que llegan por correo, mientras la persona entra o confirma su cuenta. El de la invitación va en
 * `localStorage`: el enlace para confirmar el correo se abre en otra pestaña y desde ella se sigue.
 */
@Injectable({ providedIn: 'root' })
export class LinkTokens {
  private readonly verificationToken = signal(readStored('session', VERIFICATION));
  private readonly pending = signal(readInvitation());

  readonly verification = this.verificationToken.asReadonly();
  readonly invitation = this.pending.asReadonly();

  constructor() {
    const window = inject(DOCUMENT).defaultView;
    // Otra pestaña la aceptó o la rechazó
    const changed = (event: StorageEvent) => {
      if (event.key === INVITATION || event.key === null) this.pending.set(readInvitation());
    };
    window?.addEventListener('storage', changed);
    inject(DestroyRef).onDestroy(() => window?.removeEventListener('storage', changed));
  }

  keepVerification(token: string | null): void {
    writeStored('session', VERIFICATION, token);
    this.verificationToken.set(token);
  }

  /** Lo guardado ahora mismo: el aviso de otra pestaña puede no haber llegado todavía. */
  rereadInvitation(): PendingInvitation | null {
    this.pending.set(readInvitation());
    return this.pending();
  }

  keepInvitation(invitation: PendingInvitation | null): void {
    writeStored(
      'local',
      INVITATION,
      invitation && JSON.stringify({ ...invitation, until: Date.now() + INVITATION_MS }),
    );
    this.pending.set(invitation);
  }
}

function readInvitation(): PendingInvitation | null {
  try {
    const saved = JSON.parse(readStored('local', INVITATION) ?? 'null') as
      (PendingInvitation & { until?: number }) | null;
    if (typeof saved?.token !== 'string') {
      return null;
    }
    if ((saved.until ?? 0) < Date.now()) {
      writeStored('local', INVITATION, null);
      return null;
    }
    return { token: saved.token, accept: saved.accept };
  } catch {
    return null;
  }
}
