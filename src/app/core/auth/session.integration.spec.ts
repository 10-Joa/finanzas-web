import { TestBed } from '@angular/core/testing';
import { firstValueFrom, forkJoin } from 'rxjs';
import { Api } from '../../shared/api/api';
import { listAccounts, listWorkspaces, me, refresh, register } from '../../shared/api/functions';
import { ApiError } from '../http/api-error';
import { API_URL } from '../http/api-url';
import { provideApi } from '../http/provide-api';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Session } from './session';

/** Contra el backend real. Se ejecuta con `npm run test:integration`, que lo levanta con una base temporal. */
describe('Sesión contra el backend real', () => {
  let api: Api;
  let session: Session;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideApi(), { provide: API_URL, useValue: 'http://localhost:18080/api/v1' }],
    });
    api = TestBed.inject(Api);
    session = TestBed.inject(Session);
    const email = `web-${crypto.randomUUID()}@example.com`;
    session.open(
      await firstValueFrom(
        api.invoke(register, { body: { name: 'Ana', email, password: 'MiClave2026' } }),
      ),
    );
  });

  const refreshToken = () => session.refreshToken() ?? '';

  /** Como si hubieran pasado los 15 minutos: el servidor rechaza el token, pero la sesión sigue viva. */
  const expireAccessToken = () => {
    session.open({ accessToken: 'vencido', refreshToken: refreshToken(), expiresIn: 0 });
  };

  it('renueva una vez para ocho peticiones a la vez y no pierde ninguna', async () => {
    const before = session.refreshToken();
    expireAccessToken();
    const people = await firstValueFrom(forkJoin(Array.from({ length: 8 }, () => api.invoke(me))));
    expect(people.map((person) => person.name)).toEqual(Array(8).fill('Ana'));
    expect(session.refreshToken()).not.toBe(before);

    // Si se hubiera renovado dos veces con el mismo token, el servidor habría cerrado todas las sesiones
    expireAccessToken();
    expect((await firstValueFrom(api.invoke(me))).name).toBe('Ana');
  });

  it('cierra la sesión cuando el servidor rechaza el refresh token', async () => {
    const used = refreshToken();
    await firstValueFrom(api.invoke(refresh, { body: { refreshToken: used } }));
    expireAccessToken();
    await expect(firstValueFrom(api.invoke(me))).rejects.toMatchObject({
      code: 'AUTH_REFRESH_INVALID',
    });
    expect(session.active()).toBe(false);
  });

  it('manda el espacio activo y traduce el error si falta', async () => {
    const error = await firstValueFrom(api.invoke(listAccounts)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'WORKSPACE_HEADER_REQUIRED' });
    expect((error as ApiError).supportCode).toMatch(/^[0-9a-f-]{36}$/);

    const [workspace] = await firstValueFrom(api.invoke(listWorkspaces));
    TestBed.inject(ActiveWorkspace).select(workspace);
    expect(await firstValueFrom(api.invoke(listAccounts))).toEqual([]);
  });
});
