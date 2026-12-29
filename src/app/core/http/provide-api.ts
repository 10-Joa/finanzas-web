import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { ApiConfiguration } from '../../shared/api/api-configuration';
import { authInterceptor } from '../auth/auth.interceptor';
import { API_URL } from './api-url';
import { errorInterceptor } from './error.interceptor';
import { languageInterceptor } from './language.interceptor';
import { loadingInterceptor } from './loading.interceptor';
import { requestIdInterceptor } from './request-id.interceptor';
import { retryInterceptor } from './retry.interceptor';
import { wakeInterceptor } from './server-wake';
import { timeoutInterceptor } from './timeout.interceptor';
import { workspaceInterceptor } from './workspace.interceptor';

/**
 * El orden importa, de fuera hacia dentro. La barra lo cubre todo. Antes de nada se espera a que el servidor
 * esté despierto, y esa espera no gasta el límite de tiempo de nadie. La renovación de la sesión va **fuera** de los
 * reintentos: si falla por la red no se repite sola, porque el servidor pudo haberla recibido y vería el mismo refresh
 * token dos veces. Cada reintento lleva otro `X-Request-Id` y su propio límite de tiempo, y todos reciben el error ya traducido.
 */
export const API_INTERCEPTORS = [
  loadingInterceptor,
  wakeInterceptor,
  authInterceptor,
  retryInterceptor,
  requestIdInterceptor,
  languageInterceptor,
  workspaceInterceptor,
  timeoutInterceptor,
  errorInterceptor,
];

/** Cliente HTTP con los interceptores y el cliente generado apuntando al API. */
export function provideApi(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideHttpClient(withInterceptors(API_INTERCEPTORS)),
    provideEnvironmentInitializer(() => {
      inject(ApiConfiguration).rootUrl = inject(API_URL);
    }),
  ]);
}
