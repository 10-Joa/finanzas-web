import { HttpRequest } from '@angular/common/http';
import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Dirección base del API, sin barra final. */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => environment.apiUrl,
});

/**
 * Ruta del contrato a la que va la petición (`/accounts`), o `null` si no es del API.
 * Los interceptores solo actúan sobre el API: un token nunca debe viajar a otro servidor.
 */
export function apiPath(req: HttpRequest<unknown>, apiUrl: string): string | null {
  if (!req.url.startsWith(`${apiUrl}/`)) {
    return null;
  }
  return req.url.slice(apiUrl.length).split(/[?#]/, 1)[0];
}
