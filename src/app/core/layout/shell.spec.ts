import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from '../../app.config';
import { aWorkspace, someTokens } from '../../../testing/samples';
import { Session } from '../auth/session';
import { ActiveWorkspace } from '../workspace/active-workspace';

describe('Marco de la app', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    TestBed.inject(Session).open(someTokens());
    TestBed.inject(ActiveWorkspace).select(aWorkspace());
  });

  const open = async (url: string) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    const root = harness.fixture.nativeElement as HTMLElement;
    return { harness, root };
  };

  it('abre el Resumen y pone el título de la página', async () => {
    const { root } = await open('/');
    expect(root.querySelector('h1')?.textContent).toBe('Resumen');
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
    const actions = () => root.querySelectorAll('a[href="/transactions/new"]').length;
    expect(actions()).toBe(2);
    TestBed.inject(ActiveWorkspace).select(aWorkspace({ role: 'VIEWER' }));
    await harness.fixture.whenStable();
    expect(actions()).toBe(0);
  });

  it('una dirección desconocida ofrece volver', async () => {
    const { root } = await open('/no-existe');
    expect(root.querySelector('h1')?.textContent).toBe('Página no encontrada');
  });
});
