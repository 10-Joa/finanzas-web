import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** La hora actual, que avanza cada segundo mientras viva el componente. Para cuentas atrás. */
export function liveNow(): Signal<number> {
  const now = signal(Date.now());
  const timer = setInterval(() => now.set(Date.now()), 1000);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return now.asReadonly();
}
