import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Appearance } from './core/layout/appearance';
import { Install } from './core/layout/install';
import { LoadingBar } from './core/layout/loading-bar';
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
}
