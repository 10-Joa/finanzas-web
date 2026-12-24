import { HttpBackend, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from '../../app.config';
import { of } from 'rxjs';
import { aWorkspace, someTokens } from '../../../testing/samples';
import { Session } from '../auth/session';
import { ActiveWorkspace } from '../workspace/active-workspace';

/** Sin esto el Resumen pediría sus datos al backend de desarrollo, y la prueba dependería de si está encendido. */
class EmptyApi extends HttpBackend {
  override handle({ url }: HttpRequest<unknown>) {
    const body = url.includes('/transactions') ? { items: [] } : [];
    return of(new HttpResponse({ status: 200, body }));
  }
}

describe('Marco de la app', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, { provide: HttpBackend, useClass: EmptyApi }],
    });
    TestBed.inject(Session).open(someTokens());
    TestBed.inject(ActiveWorkspace).show([aWorkspace()]);
  });

  const open = async (url: string) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    const root = harness.fixture.nativeElement as HTMLElement;
    return { harness, root };
  };

  it('abre el Resumen y pone el título de la página', async () => {
    const { root } = await open('/');
    expect(root.querySelector('main h1, h1')?.textContent).toMatch(/^[A-Z][a-z]+ \d{4}$/);
    expect(document.title).toBe('Resumen · Finanzas');
  });

  it('marca «Más» dentro de una sección que no está en la barra inferior', async () => {
    const { harness, root } = await open('/projects');
    const current = () =>
      [...root.querySelectorAll('.bottom [aria-current=page]')].map((a) => a.textContent.trim());
    expect(current()).toEqual(['Más']);
    await harness.navigateByUrl('/week');
    expect(current()).toEqual(['Semana']);
  });

  it('un visualizador no ve «Nuevo movimiento»', async () => {
    const { harness, root } = await open('/summary');
    const actions = () =>
      root.querySelectorAll('a[href="/transactions/new"], app-new-transaction-button button')
        .length;
    expect(actions()).toBe(2);
    TestBed.inject(ActiveWorkspace).select(aWorkspace({ role: 'VIEWER' }));
    await harness.fixture.whenStable();
    expect(actions()).toBe(0);
  });

  it('al cambiar de espacio la página se crea de nuevo; al cerrar la sesión, no', async () => {
    const { harness, root } = await open('/summary');
    const active = TestBed.inject(ActiveWorkspace);
    const page = () => root.querySelector('app-summary-page');
    const first = page();
    expect(first).not.toBeNull();
    active.update(aWorkspace({ name: 'Otro nombre' }));
    await harness.fixture.whenStable();
    expect(page()).toBe(first);
    active.select(aWorkspace({ id: '2' }));
    await harness.fixture.whenStable();
    const second = page();
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    active.select(null);
    harness.fixture.detectChanges();
    expect(page()).toBe(second);
  });

  it('una dirección desconocida ofrece volver', async () => {
    const { root } = await open('/no-existe');
    expect(root.querySelector('h1')?.textContent).toBe('Página no encontrada');
  });
});
