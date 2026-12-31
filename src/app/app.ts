import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Appearance } from './core/layout/appearance';
import { AppUpdates } from './core/layout/app-updates';
import { Install } from './core/layout/install';
import { LoadingBar } from './core/layout/loading-bar';
import { Visits } from './core/layout/visits';
import { WakeNotice } from './core/layout/wake-notice';
import { Toast } from './shared/ui/toast';

@Component({
  selector: 'app-root',
  imports: [LoadingBar, RouterOutlet, Toast, WakeNotice],
  template: '<app-loading-bar /><app-wake-notice /><router-outlet /><app-toast />',
})
export class App {
  /** Se crea con la app: también viste las páginas de entrar. */
  protected readonly appearance = inject(Appearance);
  protected readonly install = inject(Install);
  /** Desde el principio: una versión que termina de bajar antes de entrar también se avisa. */
  protected readonly updates = inject(AppUpdates);
  /** Antes de la primera navegación, para contarla. */
  protected readonly visits = inject(Visits);
}
