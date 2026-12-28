import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom } from 'rxjs';
import { aUser, aWorkspace, someTokens } from '../../../testing/samples';
import { NO_RENEWAL } from '../auth/auth.interceptor';
import { RESTART_APP, Session } from '../auth/session';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { ApiError } from './api-error';
import { API_URL } from './api-url';
import { isPublicRoute, needsWorkspace } from './contract-routes';
import { FOR_WORKSPACE } from './workspace.interceptor';
import { SILENT } from './loading.interceptor';
import { LoadingTracker } from './loading-tracker';
import { provideApi } from './provide-api';

const API = 'http://api.test/api/v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const RENEWED = someTokens({ accessToken: 'acceso-2', refreshToken: 'renovar-2' });

describe('Cliente del API', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let session: Session;
  const restart = vi.fn();

  beforeEach(() => {
    restart.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: API },
        { provide: RESTART_APP, useValue: restart },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  });

  afterEach(() => {
    vi.useRealTimers();
    backend.verify();
  });

  const openSession = (access = 'acceso-1', refresh = 'renovar-1') =>
    session.open(someTokens({ accessToken: access, refreshToken: refresh }));
  const bearer = (request: TestRequest) => request.request.headers.get('Authorization');
  const refreshCalls = () => backend.match(`${API}/auth/refresh`);
  /** Deja terminar la traducción del error, que es asíncrona. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const expire = async (request: TestRequest) => {
    request.flush(
      { status: 401, code: 'AUTH_TOKEN_INVALID', detail: 'El token venció' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await settle();
  };
  const track = <T>(source: Observable<T>) => {
    const result: { value?: T; error?: unknown } = {};
    source.subscribe({
      next: (v) => (result.value = v),
      error: (e: unknown) => (result.error = e),
    });
    return result;
  };

  describe('límite de tiempo', () => {
    it('si no responden, es un fallo de red y se cancela; un archivo tiene más margen', async () => {
      vi.useFakeTimers();
      const [saving, backup] = [
        track(http.post(`${API}/transactions`, {})),
        track(http.post(`${API}/backups/restore`, {})),
      ];
      const [save, load] = ['transactions', 'backups/restore'].map((path) =>
        backend.expectOne(`${API}/${path}`),
      );
      await vi.advanceTimersByTimeAsync(89_000);
      expect(saving.error).toBeUndefined();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(saving.error).toMatchObject({ status: 0 });
      expect(save.cancelled).toBe(true);
      expect(backup.error).toBeUndefined();
      load.flush({ id: 'w' });
      expect(backup.value).toEqual({ id: 'w' });
      await vi.advanceTimersByTimeAsync(300_000);
      expect(backup.error).toBeUndefined();
    });

    it('si el servidor está ocupado dice lo que explica, y cuánto esperar', async () => {
      const result = track(http.post(`${API}/transactions`, {}));
      backend
        .expectOne(`${API}/transactions`)
        .flush(
          { status: 503, code: 'SERVICE_BUSY', detail: 'Hay mucha gente a la vez.' },
          { status: 503, statusText: 'Busy', headers: { 'Retry-After': '5' } },
        );
      await settle();
      expect(result.error).toMatchObject({ message: 'Hay mucha gente a la vez.', retryAfter: 5 });
    });
  });

  describe('cabeceras', () => {
    it('manda el token, el espacio y un X-Request-Id distinto en cada petición', () => {
      openSession();
      TestBed.inject(ActiveWorkspace).select(aWorkspace({ id: 'espacio-1' }));
      track(http.get(`${API}/accounts`));
      track(http.get(`${API}/accounts`));

      const [first, second] = backend.match(`${API}/accounts`);
      expect(bearer(first)).toBe('Bearer acceso-1');
      expect(first.request.headers.get('X-Workspace-Id')).toBe('espacio-1');
      expect(first.request.headers.get('Accept-Language')).toBe('es');
      expect(first.request.headers.get('X-Request-Id')).toMatch(UUID);
      expect(second.request.headers.get('X-Request-Id')).not.toBe(
        first.request.headers.get('X-Request-Id'),
      );
    });

    it('puede pedir algo de otro espacio sin cambiar el activo', () => {
      openSession();
      TestBed.inject(ActiveWorkspace).select(aWorkspace({ id: 'espacio-1' }));
      track(
        http.get(`${API}/accounts`, { context: new HttpContext().set(FOR_WORKSPACE, 'espacio-2') }),
      );
      const { request } = backend.expectOne(`${API}/accounts`);
      expect(request.headers.get('X-Workspace-Id')).toBe('espacio-2');
      expect(TestBed.inject(ActiveWorkspace).id()).toBe('espacio-1');
    });

    it('no manda el token a las rutas públicas ni el espacio a las que no lo piden', () => {
      openSession();
      TestBed.inject(ActiveWorkspace).select(aWorkspace({ id: 'espacio-1' }));
      track(http.post(`${API}/auth/login`, {}));
      track(http.get(`${API}/me`));

      expect(bearer(backend.expectOne(`${API}/auth/login`))).toBeNull();
      const me = backend.expectOne(`${API}/me`);
      expect(bearer(me)).toBe('Bearer acceso-1');
      expect(me.request.headers.has('X-Workspace-Id')).toBe(false);
    });

    it.each(['https://otro.test/datos', 'http://api.test/api/v1x/accounts', '/assets/logo.svg'])(
      'nunca manda datos de la sesión fuera del API: %s',
      (url) => {
        openSession();
        TestBed.inject(ActiveWorkspace).select(aWorkspace({ id: 'espacio-1' }));
        track(http.get(url));
        expect(backend.expectOne(url).request.headers.keys()).toEqual([]);
      },
    );

    it('reconoce las rutas del contrato con sus parámetros', () => {
      expect(isPublicRoute('POST', '/auth/refresh')).toBe(true);
      expect(isPublicRoute('POST', '/auth/verify-email')).toBe(false);
      expect(needsWorkspace('GET', '/savings/goals/abc/cover')).toBe(true);
      expect(needsWorkspace('GET', '/reports/export.csv')).toBe(true);
      expect(needsWorkspace('GET', '/reports/exportXcsv')).toBe(false);
      expect(needsWorkspace('GET', '/workspaces/abc/members')).toBe(false);
    });
  });

  describe('renovación de la sesión', () => {
    it('varias peticiones vencidas a la vez renuevan una sola vez y se repiten con el token nuevo', async () => {
      openSession();
      const results = ['/me', '/accounts', '/categories'].map((path) =>
        track(http.get(API + path)),
      );
      for (const path of ['/me', '/accounts', '/categories'])
        await expire(backend.expectOne(API + path));

      const calls = refreshCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].request.body).toEqual({ refreshToken: 'renovar-1' });
      expect(bearer(calls[0])).toBeNull();
      calls[0].flush(RENEWED);
      await settle();

      for (const path of ['/me', '/accounts', '/categories']) {
        const repeated = backend.expectOne(API + path);
        expect(bearer(repeated)).toBe('Bearer acceso-2');
        repeated.flush({ path });
      }
      expect(results.map((r) => r.value)).toEqual([
        { path: '/me' },
        { path: '/accounts' },
        { path: '/categories' },
      ]);
      expect(session.refreshToken()).toBe('renovar-2');
    });

    it('una petición que llega tarde usa el token ya renovado, sin renovar otra vez', async () => {
      openSession();
      track(http.get(`${API}/me`));
      track(http.get(`${API}/accounts`));
      await expire(backend.expectOne(`${API}/me`));
      refreshCalls()[0].flush(RENEWED);
      await settle();
      backend.expectOne(`${API}/me`).flush({});

      await expire(backend.expectOne(`${API}/accounts`));
      expect(refreshCalls()).toHaveLength(0);
      const repeated = backend.expectOne(`${API}/accounts`);
      expect(bearer(repeated)).toBe('Bearer acceso-2');
      repeated.flush([]);
    });

    it('repite una sola vez: si el token nuevo tampoco sirve, entrega el error', async () => {
      openSession();
      const result = track(http.get(`${API}/me`));
      await expire(backend.expectOne(`${API}/me`));
      refreshCalls()[0].flush(RENEWED);
      await settle();
      await expire(backend.expectOne(`${API}/me`));
      await settle();

      expect(result.error).toMatchObject({ status: 401, code: 'AUTH_TOKEN_INVALID' });
      expect(refreshCalls()).toHaveLength(0);
    });

    it('también renueva para una escritura y repite el mismo cuerpo', async () => {
      openSession();
      track(
        http.post(`${API}/transactions`, { amount: 20 }, { headers: { 'Idempotency-Key': 'k1' } }),
      );
      await expire(backend.expectOne(`${API}/transactions`));
      refreshCalls()[0].flush(RENEWED);
      await settle();

      const repeated = backend.expectOne(`${API}/transactions`);
      expect(repeated.request.body).toEqual({ amount: 20 });
      expect(repeated.request.headers.get('Idempotency-Key')).toBe('k1');
      repeated.flush({});
    });

    it('si el servidor rechaza la renovación, cierra la sesión y avisa a todas las que esperaban', async () => {
      openSession();
      const results = ['/me', '/accounts'].map((path) => track(http.get(API + path)));
      for (const path of ['/me', '/accounts']) await expire(backend.expectOne(API + path));
      refreshCalls()[0].flush(
        { status: 401, code: 'AUTH_REFRESH_INVALID', detail: 'Ya se usó' },
        { status: 401, statusText: 'Unauthorized' },
      );
      await settle();

      expect(results.map((r) => (r.error as ApiError).code)).toEqual([
        'AUTH_REFRESH_INVALID',
        'AUTH_REFRESH_INVALID',
      ]);
      expect(session.active()).toBe(false);
      expect(session.refreshToken()).toBeNull();
    });

    it('si la respuesta de la renovación se pierde, la repite dos veces con el mismo token', async () => {
      vi.useFakeTimers();
      openSession();
      const result = track(http.get(`${API}/me`));
      backend
        .expectOne(`${API}/me`)
        .flush({ code: 'AUTH_TOKEN_INVALID' }, { status: 401, statusText: 'x' });
      await vi.advanceTimersByTimeAsync(0);
      for (const wait of [1000, 3000]) {
        const [call] = refreshCalls();
        expect(call.request.body).toEqual({ refreshToken: 'renovar-1' });
        call.error(new ProgressEvent('error'));
        await vi.advanceTimersByTimeAsync(wait - 1);
        expect(refreshCalls()).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
      }
      refreshCalls()[0].flush(RENEWED);
      await vi.advanceTimersByTimeAsync(0);
      backend.expectOne(`${API}/me`).flush({ name: 'Ana' });
      expect(result.value).toEqual({ name: 'Ana' });
    });

    it('nunca la repite fuera de los 60 segundos que acepta el servidor, y conserva la sesión', async () => {
      vi.useFakeTimers();
      openSession();
      const result = track(http.get(`${API}/me`));
      backend
        .expectOne(`${API}/me`)
        .flush({ code: 'AUTH_TOKEN_INVALID' }, { status: 401, statusText: 'x' });
      await vi.advanceTimersByTimeAsync(0);
      const started = Date.now();
      let last = started;
      let calls = 0;
      // El servidor no contesta nunca
      for (let step = 0; step < 700 && result.error === undefined; step++) {
        if (refreshCalls().length > 0) {
          calls++;
          last = Date.now();
        }
        await vi.advanceTimersByTimeAsync(100);
      }
      expect(calls).toBe(3);
      expect(last - started).toBeLessThan(40_000);
      expect(result.error).toMatchObject({ code: 'NETWORK_ERROR' });
      expect(session.refreshToken()).toBe('renovar-1');
      expect(session.active()).toBe(true);
    });

    it('si la sesión guardada resulta ser de otra persona, no repite la petición y reinicia la app', async () => {
      openSession();
      const result = track(http.post(`${API}/transactions`, { amount: 20 }));
      await expire(backend.expectOne(`${API}/transactions`));
      refreshCalls()[0].flush(someTokens({ accessToken: 'de-eva', user: aUser({ id: '2' }) }));
      await settle();

      backend.expectNone(`${API}/transactions`);
      expect(result.error).toMatchObject({ code: 'AUTH_REFRESH_INVALID' });
      expect(restart).toHaveBeenCalledOnce();
      expect(session.active()).toBe(false);
    });

    it('si la persona cierra sesión mientras se renueva, la respuesta no la vuelve a abrir', async () => {
      openSession();
      const result = track(http.get(`${API}/me`));
      await expire(backend.expectOne(`${API}/me`));
      session.close('person');
      refreshCalls()[0].flush(RENEWED);
      await settle();
      await settle();

      expect(session.active()).toBe(false);
      expect(result.error).toMatchObject({ code: 'AUTH_REFRESH_INVALID' });
    });

    it('la renovación termina aunque quien la pidió se vaya de la pantalla', async () => {
      openSession();
      const subscription = http.get(`${API}/me`).subscribe();
      await expire(backend.expectOne(`${API}/me`));
      const [call] = refreshCalls();
      subscription.unsubscribe();

      expect(call.cancelled).toBe(false);
      call.flush(RENEWED);
      await settle();
      expect(session.accessToken()).toBe('acceso-2');
    });

    it.each([
      ['/auth/login', false],
      ['/auth/logout', true],
    ])('no renueva por un 401 de %s', async (path, noRenewal) => {
      openSession();
      const context = new HttpContext().set(NO_RENEWAL, noRenewal);
      const result = track(http.post(API + path, {}, { context }));
      await expire(backend.expectOne(API + path));
      await settle();
      expect(refreshCalls()).toHaveLength(0);
      expect(result.error).toBeInstanceOf(ApiError);
    });
  });

  describe('errores', () => {
    const fail = async (
      body: unknown,
      init: { status: number; headers?: Record<string, string> },
    ) => {
      const result = track(http.post(`${API}/accounts`, {}));
      backend.expectOne(`${API}/accounts`).flush(body as object, { ...init, statusText: 'x' });
      await settle();
      return result.error as ApiError;
    };

    it('traduce problem+json con su código de soporte y sus campos', async () => {
      const error = await fail(
        {
          status: 400,
          code: 'VALIDATION_ERROR',
          detail: 'Hay campos inválidos',
          requestId: 'r-1',
          errors: [{ field: 'name', message: 'no debe estar vacío' }, { otro: 1 }],
        },
        { status: 400 },
      );
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        message: 'Hay campos inválidos',
        status: 400,
        code: 'VALIDATION_ERROR',
        supportCode: 'r-1',
      });
      expect(error.messageFor('name')).toBe('no debe estar vacío');
      expect(error.fieldErrors).toHaveLength(1);
    });

    it('en un 500 da un mensaje propio, sin repetir el código dentro del texto', async () => {
      const error = await fail(
        {
          status: 500,
          code: 'INTERNAL_ERROR',
          detail: 'Indica este código: r-2',
          requestId: 'r-2',
        },
        { status: 500 },
      );
      expect(error.message).not.toContain('r-2');
      expect(error.supportCode).toBe('r-2');
    });

    it('si responde algo que no es el API, usa la cabecera o el id enviado como código de soporte', async () => {
      const withHeader = await fail('<html>', { status: 502, headers: { 'X-Request-Id': 'r-3' } });
      expect(withHeader).toMatchObject({ code: 'UNKNOWN_ERROR', supportCode: 'r-3' });
      const without = await fail('<html>', { status: 502 });
      expect(without.supportCode).toMatch(UUID);
    });

    it('lee Retry-After en un 429', async () => {
      const error = await fail(
        { status: 429, code: 'AUTH_TOO_MANY_ATTEMPTS', detail: 'Espera' },
        { status: 429, headers: { 'Retry-After': '30' } },
      );
      expect(error.retryAfter).toBe(30);
    });

    it('sin conexión lo dice y no ofrece código de soporte', async () => {
      const result = track(http.post(`${API}/accounts`, {}));
      backend.expectOne(`${API}/accounts`).error(new ProgressEvent('error'));
      await settle();
      expect(result.error).toMatchObject({ code: 'NETWORK_ERROR', status: 0, supportCode: null });
    });

    it('lee el error dentro de una descarga', async () => {
      const result = track(http.get(`${API}/savings/goals/1/cover`, { responseType: 'blob' }));
      const body = new Blob([JSON.stringify({ code: 'NOT_FOUND', detail: 'Sin foto' })]);
      backend
        .expectOne(`${API}/savings/goals/1/cover`)
        .flush(body, { status: 404, statusText: 'Not Found' });
      await vi.waitFor(() =>
        expect(result.error).toMatchObject({ code: 'NOT_FOUND', message: 'Sin foto' }),
      );
    });

    it('no toca los errores de otros servidores', async () => {
      const result = track(http.get('/assets/x.json'));
      backend.expectOne('/assets/x.json').flush('', { status: 404, statusText: 'Not Found' });
      await settle();
      expect(result.error).toBeInstanceOf(HttpErrorResponse);
    });
  });

  describe('reintentos', () => {
    beforeEach(() => vi.useFakeTimers());
    const down = (request: TestRequest) => request.flush('', { status: 503, statusText: 'x' });

    it('repite una lectura hasta dos veces, cada vez con otro X-Request-Id', async () => {
      const result = firstValueFrom(http.get(`${API}/me`));
      const ids = new Set<string | null>();
      for (const wait of [400, 800]) {
        const request = backend.expectOne(`${API}/me`);
        ids.add(request.request.headers.get('X-Request-Id'));
        down(request);
        await vi.advanceTimersByTimeAsync(wait - 1);
        backend.expectNone(`${API}/me`);
        await vi.advanceTimersByTimeAsync(1);
      }
      const last = backend.expectOne(`${API}/me`);
      ids.add(last.request.headers.get('X-Request-Id'));
      last.flush({ name: 'Ana' });
      expect(await result).toEqual({ name: 'Ana' });
      expect(ids.size).toBe(3);
    });

    it('nunca repite una escritura, ni una lectura que falló por otra causa', async () => {
      const write = track(http.post(`${API}/accounts`, {}));
      down(backend.expectOne(`${API}/accounts`));
      const read = track(http.get(`${API}/me`));
      backend.expectOne(`${API}/me`).flush('', { status: 500, statusText: 'x' });
      await vi.advanceTimersByTimeAsync(5000);
      expect(write.error).toMatchObject({ status: 503 });
      expect(read.error).toMatchObject({ status: 500 });
    });
  });

  it('la barra de carga sigue activa hasta la última petición e ignora las silenciosas', () => {
    const loading = TestBed.inject(LoadingTracker);
    track(http.get(`${API}/me`, { context: new HttpContext().set(SILENT, true) }));
    expect(loading.active()).toBe(false);
    track(http.get(`${API}/accounts`));
    track(http.get(`${API}/categories`));
    backend.expectOne(`${API}/accounts`).flush([]);
    expect(loading.active()).toBe(true);
    backend.expectOne(`${API}/categories`).flush([]);
    expect(loading.active()).toBe(false);
    backend.expectOne(`${API}/me`).flush({});
  });
});
