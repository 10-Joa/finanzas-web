import { Injectable, computed, inject } from '@angular/core';
import { ModuleName } from '../../shared/api/models';
import { IconName } from '../../shared/ui/icon';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    summary: 'Resumen',
    week: 'Semana',
    accounts: 'Cuentas',
    installments: 'Cuotas',
    recurring: 'Fijos',
    savingsGoals: 'Metas de ahorro',
    goals: 'Metas',
    projects: 'Proyectos',
    budgets: 'Presupuestos',
    reports: 'Reportes',
    settings: 'Ajustes',
  },
  en: {
    summary: 'Summary',
    week: 'Week',
    accounts: 'Accounts',
    installments: 'Installments',
    recurring: 'Recurring',
    savingsGoals: 'Savings goals',
    goals: 'Goals',
    projects: 'Projects',
    budgets: 'Budgets',
    reports: 'Reports',
    settings: 'Settings',
  },
});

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
  { path: '/summary', label: TEXT.summary, icon: 'summary' },
  { path: '/week', label: TEXT.week, icon: 'week' },
  { path: '/accounts', label: TEXT.accounts, icon: 'accounts' },
  { path: '/installments', label: TEXT.installments, icon: 'installments', module: 'INSTALLMENTS' },
  { path: '/recurring', label: TEXT.recurring, icon: 'repeat' },
  {
    path: '/goals',
    label: TEXT.savingsGoals,
    shortLabel: TEXT.goals,
    icon: 'goals',
    module: 'SAVINGS',
  },
  { path: '/projects', label: TEXT.projects, icon: 'projects', module: 'PROJECTS' },
  { path: '/budgets', label: TEXT.budgets, icon: 'budgets', module: 'REPORTS' },
  { path: '/reports', label: TEXT.reports, icon: 'reports', module: 'REPORTS' },
  { path: '/settings', label: TEXT.settings, icon: 'settings' },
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
