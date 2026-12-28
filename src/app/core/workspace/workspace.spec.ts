import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { aUser, aWorkspace, someTokens } from '../../../testing/samples';
import { Toaster } from '../../shared/ui/toast';
import { LinkTokens } from '../auth/link-tokens';
import { Session } from '../auth/session';
import { API_URL } from '../http/api-url';
import { provideApi } from '../http/provide-api';
import { ActiveWorkspace } from './active-workspace';
import { Workspaces } from './workspaces';

const API = 'http://api.test/api/v1';
const MINE = aWorkspace({ id: 'w-1' });
const HOME = aWorkspace({ id: 'w-2', name: 'Hogar', role: 'EDITOR' });

@Component({ selector: 'app-any-page', template: '' })
class Page {}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('Espacio activo', () => {
  /** Como recargar la página: se pierde la memoria, no lo guardado. */
  const reload = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(ActiveWorkspace);
  };

  it('la primera vez abre el primero; después, el último que se usó', () => {
    const active = reload();
    active.show([MINE, HOME]);
    expect(active.id()).toBe('w-1');
    active.select(HOME);
    sessionStorage.clear(); // Otra pestaña, u otro día
    const again = reload();
    again.show([MINE, HOME]);
    expect(again.id()).toBe('w-2');
  });

  it('cada pestaña conserva el suyo aunque otra haya cambiado', () => {
    reload().select(HOME);
    localStorage.setItem('finanzas.workspace', 'w-1'); // Lo hizo otra pestaña
    const active = reload();
    active.show([MINE, HOME]);
    expect(active.id()).toBe('w-2');

    sessionStorage.clear(); // Una pestaña nueva
    const fresh = reload();
    fresh.show([MINE, HOME]);
    expect(fresh.id()).toBe('w-1');
  });

  it('si el recordado ya no está, abre otro', () => {
    reload().select(HOME);
    const active = reload();
    active.show([MINE]);
    expect(active.id()).toBe('w-1');
    active.show([]);
    expect(active.workspace()).toBeNull();
  });

  it('conocer un espacio no es tener la lista', () => {
    const active = reload();
    active.select(HOME);
    expect(active.loaded()).toBe(false);
    active.show([MINE, HOME]);
    expect(active.loaded()).toBe(true);
    expect(active.id()).toBe('w-2');
    active.select(null);
    expect([active.loaded(), active.all().length]).toEqual([false, 0]);
  });
});

describe('Cambios hechos por otras personas', () => {
  let backend: HttpTestingController;
  let active: ActiveWorkspace;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Page }]),
        { provide: API_URL, useValue: API },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(Session).open(someTokens());
    active = TestBed.inject(ActiveWorkspace);
    active.show([HOME, MINE]);
  });
  afterEach(() => backend.verify());

  const fail = async (path: string, code: string) => {
    TestBed.inject(HttpClient)
      .get(`${API}${path}`)
      .subscribe({ error: () => undefined });
    backend
      .expectOne(`${API}${path}`)
      .flush({ status: 403, code, detail: code }, { status: 403, statusText: 'x' });
    await settle();
  };

  it.each(['/accounts', '/workspaces/w-2/members'])(
    'si lo quitaron del espacio (%s), abre otro y lo explica',
    async (path) => {
      await fail(path, 'NOT_A_MEMBER');
      backend.expectOne(`${API}/workspaces`).flush([MINE]);
      await settle();
      expect(active.id()).toBe('w-1');
      expect(TestBed.inject(Router).url).toBe('/summary');
      expect(TestBed.inject(Toaster).message()).toBe('Ya no perteneces a «Hogar».');
    },
  );

  it('si le cambiaron el rol, se entera sin salir de la página', async () => {
    await fail('/accounts', 'ROLE_INSUFFICIENT');
    backend.expectOne(`${API}/workspaces`).flush([{ ...HOME, role: 'VIEWER' }, MINE]);
    await settle();
    expect(active.canEdit()).toBe(false);
    expect(active.id()).toBe('w-2');
    expect(TestBed.inject(Toaster).message()).toBe('');
  });

  it('otro 403 no vuelve a pedir la lista', async () => {
    await fail('/accounts', 'EMAIL_NOT_VERIFIED');
    backend.expectNone(`${API}/workspaces`);
  });

  it('una lista que llega tras cerrar la sesión se descarta', async () => {
    const refreshed = TestBed.inject(Workspaces).refresh();
    TestBed.inject(Session).close('person');
    backend.expectOne(`${API}/workspaces`).flush([MINE]);
    await refreshed;
    expect(active.all()).toEqual([]);
  });
});

describe('Enlaces del correo', () => {
  it('la invitación sigue tras recargar; un valor dañado se ignora', () => {
    TestBed.inject(LinkTokens).keepInvitation({ token: 'abc', accept: true });
    TestBed.resetTestingModule();
    expect(TestBed.inject(LinkTokens).invitation()).toEqual({ token: 'abc', accept: true });
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    TestBed.resetTestingModule();
    expect(TestBed.inject(LinkTokens).invitation(), 'caduca en un día').toBeNull();
    expect(localStorage.getItem('finanzas.invitation')).toBeNull();
    vi.useRealTimers();
    localStorage.setItem('finanzas.invitation', '{roto');
    TestBed.resetTestingModule();
    expect(TestBed.inject(LinkTokens).invitation()).toBeNull();
  });

  it('confirmar el correo lo cuenta a las demás pestañas', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: API_URL, useValue: API }] });
    const other = new BroadcastChannel('finanzas.session');
    const received: unknown[] = [];
    other.onmessage = (event: MessageEvent<unknown>) => received.push(event.data);
    const session = TestBed.inject(Session);
    session.open(someTokens({ user: aUser({ emailVerified: false }) }));
    session.confirmEmail();
    expect(session.user()?.emailVerified).toBe(true);
    await vi.waitFor(() => expect(received).toHaveLength(2));
    expect(received[1]).toMatchObject({ user: { emailVerified: true } });
    other.close();
  });
});
