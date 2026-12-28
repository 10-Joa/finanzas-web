import { TokenResponse, User, Workspace } from '../app/shared/api/models';

/** Datos completos, como los envía el servidor. Cada prueba cambia solo lo que le importa. */
export function aWorkspace(changes: Partial<Workspace> = {}): Workspace {
  return {
    id: '1',
    name: 'Mis finanzas',
    baseCurrency: 'PEN',
    timezone: 'America/Lima',
    weekStartsOn: 'MONDAY',
    cardAccountingMode: 'ON_PAYMENT',
    enabledModules: ['PROJECTS', 'SAVINGS', 'INSTALLMENTS'],
    role: 'OWNER',
    ...changes,
  };
}

export function aUser(changes: Partial<User> = {}): User {
  return {
    id: '1',
    email: 'ana@correo.com',
    name: 'Ana',
    locale: 'es-PE',
    emailVerified: true,
    accentColor: 'GREEN',
    ...changes,
  };
}

export function someTokens(changes: Partial<TokenResponse> = {}): TokenResponse {
  return {
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    expiresIn: 900,
    user: aUser(),
    ...changes,
  };
}
