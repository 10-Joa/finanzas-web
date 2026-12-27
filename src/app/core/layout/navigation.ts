import { Injectable, computed, inject } from '@angular/core';
import { ModuleName } from '../../shared/api/models';
import { IconName } from '../../shared/ui/icon';
import { ActiveWorkspace } from '../workspace/active-workspace';

export interface NavItem {
  path: string;
  label: string;
  /** Para la barra inferior, donde no cabe el nombre largo. */
  shortLabel?: string;
  icon: IconName;
  /** Módulo que se puede apagar en Ajustes. Sin él, la sección está siempre. */
  module?: ModuleName;
}

const ITEMS: readonly NavItem[] = [
  { path: '/summary', label: 'Resumen', icon: 'summary' },
  { path: '/week', label: 'Semana', icon: 'week' },
  { path: '/accounts', label: 'Cuentas', icon: 'accounts' },
  { path: '/installments', label: 'Cuotas', icon: 'installments', module: 'INSTALLMENTS' },
  { path: '/recurring', label: 'Fijos', icon: 'repeat' },
  {
    path: '/goals',
    label: 'Metas de ahorro',
    shortLabel: 'Metas',
    icon: 'goals',
    module: 'SAVINGS',
  },
  { path: '/projects', label: 'Proyectos', icon: 'projects', module: 'PROJECTS' },
  { path: '/budgets', label: 'Presupuestos', icon: 'budgets', module: 'REPORTS' },
  { path: '/reports', label: 'Reportes', icon: 'reports', module: 'REPORTS' },
  { path: '/settings', label: 'Ajustes', icon: 'settings' },
];

/** Secciones visibles según los módulos del espacio y cómo se reparten en el celular. */
@Injectable({ providedIn: 'root' })
export class Navigation {
  private readonly workspace = inject(ActiveWorkspace);

  /** Barra lateral y riel. */
  readonly items = computed(() =>
    ITEMS.filter((item) => !item.module || this.workspace.hasModule(item.module)),
  );

  /** Barra inferior: Resumen, Semana y Metas; si el espacio no usa Metas, Cuentas toma su lugar. */
  readonly bottom = computed(() => {
    const third = this.items().some((item) => item.path === '/goals') ? '/goals' : '/accounts';
    return this.items().filter((item) => ['/summary', '/week', third].includes(item.path));
  });

  /** Lo que queda detrás de «Más». */
  readonly more = computed(() => this.items().filter((item) => !this.bottom().includes(item)));
}
