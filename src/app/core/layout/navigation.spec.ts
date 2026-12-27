import { TestBed } from '@angular/core/testing';
import { ModuleName } from '../../shared/api/models';
import { aWorkspace } from '../../../testing/samples';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Navigation } from './navigation';

describe('Menú', () => {
  const menuWith = (...enabledModules: ModuleName[]) => {
    TestBed.inject(ActiveWorkspace).select(aWorkspace({ enabledModules }));
    const navigation = TestBed.inject(Navigation);
    const labels = (items: { label: string }[]) => items.map((item) => item.label);
    return {
      items: labels(navigation.items()),
      bottom: labels(navigation.bottom()),
      more: labels(navigation.more()),
    };
  };

  it('muestra todas las secciones en el orden del diseño', () => {
    const { items, bottom, more } = menuWith('INSTALLMENTS', 'SAVINGS', 'PROJECTS', 'REPORTS');
    expect(items).toEqual([
      'Resumen',
      'Semana',
      'Cuentas',
      'Cuotas',
      'Fijos',
      'Metas de ahorro',
      'Proyectos',
      'Presupuestos',
      'Reportes',
      'Ajustes',
    ]);
    expect(bottom).toEqual(['Resumen', 'Semana', 'Metas de ahorro']);
    expect(more).toEqual([
      'Cuentas',
      'Cuotas',
      'Fijos',
      'Proyectos',
      'Presupuestos',
      'Reportes',
      'Ajustes',
    ]);
  });

  it('oculta los módulos apagados; sin Metas, Cuentas pasa a la barra inferior', () => {
    const { items, bottom, more } = menuWith('REPORTS');
    expect(items).toEqual([
      'Resumen',
      'Semana',
      'Cuentas',
      'Fijos',
      'Presupuestos',
      'Reportes',
      'Ajustes',
    ]);
    expect(bottom).toEqual(['Resumen', 'Semana', 'Cuentas']);
    expect(more).toEqual(['Fijos', 'Presupuestos', 'Reportes', 'Ajustes']);
    expect(menuWith('SAVINGS').items).not.toContain('Presupuestos');
  });
});
