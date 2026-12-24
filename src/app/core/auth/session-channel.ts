import { DestroyRef, Injectable, inject } from '@angular/core';
import { User } from '../../shared/api/models';

/** Quién terminó la sesión: la persona, o el servidor (venció o se cerró desde otro equipo). */
export type ClosedBy = 'person' | 'server';

export type SessionMessage =
  { type: 'open'; accessToken: string; user: User } | { type: 'close'; by: ClosedBy };

/** Avisos entre las pestañas de este navegador. Una pestaña no recibe los suyos. */
@Injectable({ providedIn: 'root' })
export class SessionChannel {
  private readonly channel = new BroadcastChannel('finanzas.session');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.channel.close());
  }

  send(message: SessionMessage): void {
    this.channel.postMessage(message);
  }

  listen(receive: (message: SessionMessage) => void): void {
    this.channel.onmessage = (event: MessageEvent<SessionMessage>) => receive(event.data);
  }
}
