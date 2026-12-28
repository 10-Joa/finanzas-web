import { Component, computed, inject, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { Api } from '../../shared/api/api';
import { closeOtherSessions, closeSession, listSessions } from '../../shared/api/functions';
import { formatInstant } from '../../shared/format/dates';
import { deviceName } from '../../shared/format/devices';
import { ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { Toaster } from '../../shared/ui/toast';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    openSessions: 'Sesiones abiertas',
    ifYouDontRecognizeOne: 'Si no reconoces alguna, ciérrala y cambia tu contraseña.',
    lastUsed: (lastUsed: Value) => `Último uso: ${lastUsed}`,
    thisSession: 'Esta sesión',
    signOutOf: 'Cerrar la sesión de ',
    signOut: 'Cerrar',
    signOutOfTheOthers: 'Cerrar las demás',
    signedOut: 'Sesión cerrada.',
    youSignedOutOfThe: 'Cerraste las demás sesiones.',
  },
  en: {
    openSessions: 'Active sessions',
    ifYouDontRecognizeOne: 'If you don’t recognize one, sign it out and change your password.',
    lastUsed: (lastUsed: Value) => `Last used: ${lastUsed}`,
    thisSession: 'This session',
    signOutOf: 'Sign out of ',
    signOut: 'Sign out',
    signOutOfTheOthers: 'Sign out of all others',
    signedOut: 'Signed out.',
    youSignedOutOfThe: 'You signed out of all other sessions.',
  },
});

/** Dónde está abierta la cuenta. La de este navegador se cierra desde «Tu cuenta». */
@Component({
  selector: 'app-sessions-card',
  imports: [ErrorMessage, LoadState],
  host: { role: 'region', 'aria-labelledby': 'sessions' },
  template: `
    <h2 id="sessions">{{ t.openSessions }}</h2>
    <p class="hint">{{ t.ifYouDontRecognizeOne }}</p>
    <app-load-state [of]="sessions" />
    <ul class="rows">
      @for (session of rows(); track session.id) {
        <li>
          <div>
            <p>{{ session.device }}</p>
            <p class="hint">{{ t.lastUsed(session.lastUsed) }}</p>
          </div>
          @if (session.current) {
            <span class="tag">{{ t.thisSession }}</span>
          } @else {
            <button
              type="button"
              class="btn"
              [attr.aria-label]="t.signOutOf + session.device"
              [attr.aria-disabled]="busy() || null"
              (click)="close(session.id)"
            >
              {{ t.signOut }}
            </button>
          }
        </li>
      }
    </ul>
    <app-error-message [error]="error()" />
    @if (rows().length > 1) {
      <button
        type="button"
        class="btn"
        [attr.aria-disabled]="busy() || null"
        (click)="closeOthers()"
      >
        {{ t.signOutOfTheOthers }}
      </button>
    }
  `,
  styles: `
    h2 {
      margin-block-end: var(--space-2);
    }
    ul {
      margin-block: var(--space-2);
    }
  `,
})
export class SessionsCard {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  protected readonly busy = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly sessions = resource({
    loader: () => firstValueFrom(this.api.invoke(listSessions)),
  });

  protected readonly rows = computed(() =>
    (this.sessions.hasValue() ? this.sessions.value() : [])
      .map((session) => ({
        id: session.id,
        current: session.current,
        device: deviceName(session.device),
        lastUsed: formatInstant(session.lastUsedAt),
      }))
      .sort((a, b) => Number(b.current) - Number(a.current)),
  );

  protected close(sessionId: string): Promise<void> {
    return this.run(TEXT.signedOut, () =>
      firstValueFrom(this.api.invoke(closeSession, { sessionId })),
    );
  }

  protected closeOthers(): Promise<void> {
    return this.run(TEXT.youSignedOutOfThe, () =>
      firstValueFrom(this.api.invoke(closeOtherSessions)),
    );
  }

  private async run(done: string, action: () => Promise<unknown>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.toaster.show(done);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    } finally {
      this.busy.set(false);
      this.sessions.reload();
    }
  }
}
