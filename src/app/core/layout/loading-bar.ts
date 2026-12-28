import { Component, inject } from '@angular/core';
import { LoadingTracker } from '../http/loading-tracker';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    loading: 'Cargando',
  },
  en: {
    loading: 'Loading',
  },
});

@Component({
  selector: 'app-loading-bar',
  template: `
    @if (loading.active()) {
      <div role="progressbar" [attr.aria-label]="t.loading"></div>
    }
  `,
  styles: `
    div {
      position: fixed;
      inset: 0 0 auto;
      z-index: 1100;
      block-size: 3px;
      background: var(--color-primary);
      transform-origin: left;
      animation: loading 1.2s ease-in-out infinite;
    }
    @keyframes loading {
      from {
        transform: scaleX(0);
      }
      to {
        transform: scaleX(1);
      }
    }
  `,
})
export class LoadingBar {
  protected readonly t = TEXT;
  protected readonly loading = inject(LoadingTracker);
}
