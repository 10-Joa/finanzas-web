import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { provideApi } from './core/http/provide-api';
import { NewVersion } from './core/layout/new-version';
import { PageTitle } from './core/layout/page-title';
import { APP_LOCALE } from './shared/format/money';

registerLocaleData(localeEsPe);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withNavigationErrorHandler((failure) => {
        inject(NewVersion).navigationFailed(failure);
      }),
    ),
    provideApi(),
    // Guarda en el equipo los archivos de la app, nunca lo que responde el API (ngsw-config.json, ADR 0027)
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- es la forma que documenta Angular
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode() }),
    { provide: LOCALE_ID, useValue: APP_LOCALE },
    { provide: TitleStrategy, useClass: PageTitle },
  ],
};
