import { Injectable } from '@angular/core';

/**
 * Turno entre pestañas para todo lo que cambia el refresh token. Quien lo tiene no debe volver a pedirlo: se quedaría
 * esperándose a sí mismo.
 */
@Injectable({ providedIn: 'root' })
export class SessionLock {
  run<T>(task: () => Promise<T>): Promise<T> {
    // Solo existe en https y en localhost. Sin él, el margen de 60 s del backend cubre el choque
    const { locks } = navigator as Partial<Navigator>;
    return locks ? locks.request('finanzas.session', task) : task();
  }
}
