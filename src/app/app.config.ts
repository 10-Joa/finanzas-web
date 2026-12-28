import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withNavigationErrorHandler,
} from '@angular/router';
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
    { provide: LOCALE_ID, useValue: APP_LOCALE },
    { provide: TitleStrategy, useClass: PageTitle },
  ],
};
