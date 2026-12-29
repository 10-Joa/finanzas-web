import { DOCUMENT, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { AccentColor, TokenResponse, User } from '../../shared/api/models';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { RefreshTokenStore } from './refresh-token-store';
import { ClosedBy, SessionChannel } from './session-channel';

/** Vuelve a cargar la app. Es la forma segura de no dejar en pantalla ni en memoria datos de otra persona. */
export const RESTART_APP = new InjectionToken<() => void>('RESTART_APP', {
  providedIn: 'root',
  factory: () => {
    const { defaultView } = inject(DOCUMENT);
    return () => defaultView?.location.reload();
  },
});

/** Sesión de la persona en este navegador, igual en todas sus pestañas. El access token vive solo en memoria. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly store = inject(RefreshTokenStore);
  private readonly channel = inject(SessionChannel);
  private readonly workspace = inject(ActiveWorkspace);
  private readonly restart = inject(RESTART_APP);
  private readonly token = signal<string | null>(null);
  private readonly currentUser = signal<User | null>(null);
  private readonly lastClosedBy = signal<ClosedBy | null>(null);

  readonly accessToken = this.token.asReadonly();
  readonly user = this.currentUser.asReadonly();
  readonly active = computed(() => this.token() !== null);
  /** Quién cerró la última sesión. `null` si no se ha cerrado ninguna desde que se abrió la app. */
  readonly closedBy = this.lastClosedBy.asReadonly();

  constructor() {
    this.channel.listen((message) => {
      if (message.type === 'open') {
        this.set(message.accessToken, message.user);
      } else {
        this.clear(message.by);
      }
    });
  }

  refreshToken(): string | null {
    return this.store.read();
  }

  open({ accessToken, refreshToken, user }: TokenResponse): void {
    this.store.write(refreshToken);
    this.channel.send({ type: 'open', accessToken, user });
    this.set(accessToken, user);
  }

  close(reason: ClosedBy): void {
    // Si ya la cerró la persona, en otra pestaña, que el servidor no la acepte después no cambia quién fue
    const by = !this.active() && this.lastClosedBy() === 'person' ? 'person' : reason;
    this.store.write(null);
    this.channel.send({ type: 'close', by });
    this.clear(by);
    // También si se cierra al abrir la app, antes de haberla recuperado
    this.lastClosedBy.set(by);
  }

  confirmEmail(): void {
    if (!this.currentUser()?.emailVerified) {
      this.update({ emailVerified: true });
    }
  }

  rename(name: string): void {
    this.update({ name });
  }

  speak(locale: string): void {
    this.update({ locale });
  }

  paint(accentColor: AccentColor): void {
    this.update({ accentColor });
  }

  cancelDeletion(): void {
    this.update({ deletionAt: undefined });
  }

  /** En todas las pestañas. Tras recargar ya lo dice el servidor. */
  private update(change: Partial<User>): void {
    const [accessToken, person] = [this.token(), this.currentUser()];
    if (accessToken && person) {
      const user = { ...person, ...change };
      this.channel.send({ type: 'open', accessToken, user });
      this.set(accessToken, user);
    }
  }

  private set(accessToken: string, user: User): void {
    const previous = this.currentUser();
    if (previous && previous.id !== user.id) {
      // Otra persona entró desde otra pestaña mientras esta seguía abierta
      this.clear('person');
      this.restart();
      return;
    }
    this.token.set(accessToken);
    this.currentUser.set(user);
    this.lastClosedBy.set(null);
  }

  private clear(by: ClosedBy): void {
    if (this.active()) {
      this.lastClosedBy.set(by);
    }
    this.token.set(null);
    this.currentUser.set(null);
    this.workspace.select(null);
  }
}
