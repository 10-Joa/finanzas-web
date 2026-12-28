import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { aUser, aWorkspace, someTokens } from '../../../testing/samples';
import { API_URL } from '../http/api-url';
import { provideApi } from '../http/provide-api';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Account } from './account';
import { AppLanguage } from './app-language';
import { guestGuard, returnUrl, sessionGuard } from './guards';
import { RESTART_APP, Session } from './session';
import { SessionMessage } from './session-channel';
import { SessionLock } from './session-lock';
import { SessionStarter } from './session-starter';
import { TokenRefresher } from './token-refresher';

const API = 'http://api.test/api/v1';
const KEY = 'finanzas.refresh-token';

@Component({ template: '' })
class Page {}

describe('Acceso', () => {
  let backend: HttpTestingController;
  let session: Session;
  let workspace: ActiveWorkspace;
  const restart = vi.fn();

  beforeEach(() => {
    restart.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: Page, canActivate: [guestGuard] },
          { path: 'unavailable', component: Page },
          { path: '', component: Page, canActivate: [sessionGuard], pathMatch: 'full' },
          { path: 'week', component: Page, canActivate: [sessionGuard] },
        ]),
        { provide: API_URL, useValue: API },
        { provide: RESTART_APP, useValue: restart },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
    workspace = TestBed.inject(ActiveWorkspace);
  });

  afterEach(() => backend.verify());

  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const next = async (path: string) => {
    await settle();
    return backend.expectOne(`${API}${path}`);
  };
  const reject = (code: string, status = 401) =>
    [
      { status, code, detail: code },
      { status, statusText: 'x' },
    ] as const;

  describe('pestañas', () => {
    let other: BroadcastChannel;
    let received: SessionMessage[];
    beforeEach(() => {
      received = [];
      other = new BroadcastChannel('finanzas.session');
      other.onmessage = (event: MessageEvent<SessionMessage>) => received.push(event.data);
    });
    afterEach(() => other.close());
    const tell = async (message: SessionMessage) => {
      other.postMessage(message);
      await vi.waitFor(() => settle());
      await new Promise((resolve) => setTimeout(resolve, 20));
    };

    it('comparte la sesión nueva y su cierre con las demás, sin mandar el refresh token', async () => {
      session.open(someTokens());
      session.close('person');
      await vi.waitFor(() => expect(received).toHaveLength(2));
      expect(received).toEqual([
        { type: 'open', accessToken: 'access-1', user: aUser() },
        { type: 'close', by: 'person' },
      ]);
    });

    it('usa el access token que renovó otra pestaña y se cierra cuando la otra cierra', async () => {
      session.open(someTokens());
      workspace.show([aWorkspace()]);
      await tell({ type: 'open', accessToken: 'access-2', user: aUser() });
      expect(session.accessToken()).toBe('access-2');
      expect(workspace.id()).toBe('1');
      await tell({ type: 'close', by: 'server' });
      expect(session.active()).toBe(false);
      expect(session.closedBy()).toBe('server');
      expect(workspace.id()).toBeNull();
    });

    it('si en otra pestaña entra otra persona, suelta los datos y reinicia la app', async () => {
      session.open(someTokens());
      workspace.show([aWorkspace()]);
      await tell({ type: 'open', accessToken: 'de-eva', user: aUser({ id: '2' }) });
      expect(restart).toHaveBeenCalledOnce();
      expect(session.accessToken()).toBeNull();
      expect(workspace.id()).toBeNull();
    });
  });

  it('si otra pestaña renovó mientras esperaba su turno, usa ese token y no renueva otra vez', async () => {
    session.open(someTokens());
    vi.spyOn(TestBed.inject(SessionLock), 'run').mockImplementation((task) => {
      session.open(someTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
      return task();
    });
    expect(await firstValueFrom(TestBed.inject(TokenRefresher).refresh())).toBe('access-2');
    backend.expectNone(`${API}/auth/refresh`);
  });

  it('sigue funcionando en memoria si el navegador bloquea el almacén', () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'QuotaExceededError');
    });
    session.open(someTokens());
    expect(session.refreshToken()).toBe('refresh-1');
    session.close('person');
    expect(session.refreshToken()).toBeNull();
    blocked.mockRestore();
  });

  describe('al abrir la app', () => {
    const start = () => TestBed.inject(SessionStarter).start();

    it('sin nada guardado no pide nada', async () => {
      expect(await start()).toBe('closed');
    });

    it('recupera la sesión y elige el espacio, una sola vez aunque se pida dos', async () => {
      localStorage.setItem(KEY, 'guardado');
      const both = Promise.all([start(), start()]);
      const refresh = await next('/auth/refresh');
      expect(refresh.request.body).toEqual({ refreshToken: 'guardado' });
      refresh.flush(someTokens());
      (await next('/workspaces')).flush([aWorkspace({ id: 'a' }), aWorkspace({ id: 'b' })]);
      expect(await both).toEqual(['open', 'open']);
      expect(workspace.id()).toBe('a');
      expect(session.user()?.name).toBe('Ana');
    });

    it('si el servidor la rechaza queda cerrada; si falla, se conserva', async () => {
      localStorage.setItem(KEY, 'guardado');
      let result = start();
      (await next('/auth/refresh')).flush(...reject('INTERNAL_ERROR', 500));
      expect(await result).toBe('failed');
      expect(localStorage.getItem(KEY)).toBe('guardado');

      result = start();
      (await next('/auth/refresh')).flush(...reject('AUTH_REFRESH_INVALID'));
      expect(await result).toBe('closed');
      expect(localStorage.getItem(KEY)).toBeNull();
    });

    it('si la cuenta usa otro idioma lo recuerda, reinicia y no pide nada más', async () => {
      localStorage.setItem(KEY, 'guardado');
      const finished = vi.fn();
      void start().then(finished);
      const user = aUser({ locale: 'en-US' });
      (await next('/auth/refresh')).flush(someTokens({ user }));
      await settle();
      expect(localStorage.getItem('finanzas.language')).toBe('en');
      expect(restart).toHaveBeenCalledTimes(1);
      expect(finished).not.toHaveBeenCalled(); // Y `afterEach` comprueba que no se pidieron los espacios
    });

    it('si el navegador no deja guardar el idioma, sigue sin reiniciar', async () => {
      session.open(someTokens({ user: aUser({ locale: 'en-US' }) }));
      const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('bloqueado');
      });
      await TestBed.inject(AppLanguage).follow();
      blocked.mockRestore();
      expect(restart).not.toHaveBeenCalled();
    });

    it('renovar con la app en uso no la reinicia aunque el idioma haya cambiado en otro equipo', async () => {
      session.open(someTokens());
      const renewed = firstValueFrom(TestBed.inject(TokenRefresher).refresh());
      const user = aUser({ locale: 'en-US' });
      (await next('/auth/refresh')).flush(someTokens({ accessToken: 'access-2', user }));
      expect(await renewed).toBe('access-2');
      expect(restart).not.toHaveBeenCalled();
    });

    it('no elige espacio si la sesión se cerró mientras respondía', async () => {
      session.open(someTokens());
      const result = start();
      const request = await next('/workspaces');
      session.close('person');
      request.flush([aWorkspace()]);
      expect(await result).toBe('closed');
      expect(workspace.id()).toBeNull();
    });
  });

  describe('guardas', () => {
    const go = async (url: string) => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      return TestBed.inject(Router).url;
    };
    const signIn = () => {
      session.open(someTokens());
      workspace.show([aWorkspace()]);
    };

    it('sin sesión lleva a Entrar y recuerda a dónde se iba', async () => {
      expect(await go('/week?date=2026-12-07')).toBe(
        '/login?returnUrl=%2Fweek%3Fdate%3D2026-12-07',
      );
    });

    it('desde el inicio no ensucia la dirección', async () => {
      expect(await go('/')).toBe('/login');
    });

    it('con sesión, Entrar lleva a donde se iba', async () => {
      signIn();
      expect(await go('/login?returnUrl=%2Fweek')).toBe('/week');
    });

    it.each(['https://malo.test', '//malo.test', '/\\malo.test', 'week', '/%'])(
      'ignora un destino que no es de la app: %s',
      (wanted) => {
        const router = TestBed.inject(Router);
        expect(router.serializeUrl(returnUrl(router, wanted))).toBe('/');
      },
    );

    it('sin conexión muestra el aviso y conserva la sesión', async () => {
      localStorage.setItem(KEY, 'guardado');
      const arrival = go('/week');
      (await next('/auth/refresh')).flush(...reject('INTERNAL_ERROR', 500));
      expect(await arrival).toBe('/unavailable');
      expect(localStorage.getItem(KEY)).toBe('guardado');
    });
  });

  describe('cerrar sesión', () => {
    beforeEach(() => {
      session.open(someTokens());
      workspace.show([aWorkspace()]);
    });

    it('avisa al servidor y limpia todo', async () => {
      const done = TestBed.inject(Account).signOut();
      const request = await next('/auth/logout');
      expect(request.request.body).toEqual({ refreshToken: 'refresh-1' });
      request.flush(null, { status: 204, statusText: 'x' });
      await done;
      expect(session.active()).toBe(false);
      expect(session.closedBy()).toBe('person');
      expect(workspace.id()).toBeNull();
      expect(localStorage.length).toBe(0);
    });

    it('si el access token venció, renueva y cierra la sesión NUEVA', async () => {
      const done = TestBed.inject(Account).signOut();
      (await next('/auth/logout')).flush(...reject('AUTH_TOKEN_INVALID'));
      (await next('/auth/refresh')).flush(
        someTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' }),
      );
      const again = await next('/auth/logout');
      expect(again.request.body).toEqual({ refreshToken: 'refresh-2' });
      expect(again.request.headers.get('Authorization')).toBe('Bearer access-2');
      again.flush(null, { status: 204, statusText: 'x' });
      await done;
      expect(session.active()).toBe(false);
    });

    it('sin conexión se cierra igual en este navegador', async () => {
      const done = TestBed.inject(Account).signOut();
      (await next('/auth/logout')).error(new ProgressEvent('error'));
      await done;
      expect(session.active()).toBe(false);
      expect(session.refreshToken()).toBeNull();
    });
  });

  describe('cambiar la contraseña', () => {
    beforeEach(() => session.open(someTokens()));
    const change = () => TestBed.inject(Account).changePassword('vieja', 'nueva-clave');

    it('vuelve a entrar con la nueva sin que se note', async () => {
      const done = change();
      (await next('/auth/change-password')).flush(null, { status: 204, statusText: 'x' });
      const login = await next('/auth/login');
      expect(login.request.body).toEqual({ email: 'ana@correo.com', password: 'nueva-clave' });
      login.flush(someTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
      expect(await done).toBe(true);
      expect(session.accessToken()).toBe('access-2');
      expect(session.closedBy()).toBeNull();
    });

    it('si se cambió pero no se pudo volver a entrar, cierra la sesión', async () => {
      const done = change();
      (await next('/auth/change-password')).flush(null, { status: 204, statusText: 'x' });
      (await next('/auth/login')).error(new ProgressEvent('error'));
      expect(await done).toBe(false);
      expect(session.active()).toBe(false);
    });

    it('si la actual es incorrecta, la sesión sigue igual', async () => {
      const done = change();
      const failure = expect(done).rejects.toMatchObject({ code: 'CURRENT_PASSWORD_INCORRECT' });
      (await next('/auth/change-password')).flush(...reject('CURRENT_PASSWORD_INCORRECT', 422));
      await failure;
      expect(session.accessToken()).toBe('access-1');
    });
  });
});
