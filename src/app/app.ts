import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoadingBar } from './core/layout/loading-bar';
import { Toast } from './shared/ui/toast';

@Component({
  selector: 'app-root',
  imports: [LoadingBar, RouterOutlet, Toast],
  template: '<app-loading-bar /><router-outlet /><app-toast />',
})
export class App {}
