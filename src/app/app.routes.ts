import { Routes } from '@angular/router';
import { guestGuard, sessionGuard } from './core/auth/guards';
import { AccessLayout } from './core/layout/access-layout';
import { Shell } from './core/layout/shell';

/**
 * Rutas en inglés, como las que ya usan los correos (`/verify-email`, `/reset-password`, `/invitations`).
 * Las de acceso van fuera de `Shell`, que es el marco con menú.
 */
export const routes: Routes = [
  // La primera: si no, «/» entraría en la rama de acceso, que también tiene la ruta vacía, y su guarda volvería aquí
  { path: '', pathMatch: 'full', redirectTo: 'summary' },
  {
    path: '',
    component: AccessLayout,
    canActivate: [guestGuard],
    data: { guestsOnly: true },
    children: [
      {
        path: 'login',
        title: 'Entrar',
        loadComponent: () => import('./features/access/login-page').then((m) => m.LoginPage),
      },
      {
        path: 'register',
        title: 'Crear cuenta',
        loadComponent: () => import('./features/access/register-page').then((m) => m.RegisterPage),
      },
      {
        path: 'forgot-password',
        title: 'Recuperar contraseña',
        loadComponent: () =>
          import('./features/access/forgot-password-page').then((m) => m.ForgotPasswordPage),
      },
    ],
  },
  {
    // Con sesión o sin ella: el enlace llega por correo
    path: '',
    component: AccessLayout,
    children: [
      {
        path: 'reset-password',
        title: 'Nueva contraseña',
        loadComponent: () =>
          import('./features/access/reset-password-page').then((m) => m.ResetPasswordPage),
      },
      {
        path: 'unavailable',
        title: 'Sin conexión',
        loadComponent: () =>
          import('./features/unavailable/unavailable-page').then((m) => m.UnavailablePage),
      },
    ],
  },
  {
    path: '',
    component: Shell,
    canActivate: [sessionGuard],
    children: [
      {
        path: 'summary',
        title: 'Resumen',
        loadComponent: () => import('./features/summary/summary-page').then((m) => m.SummaryPage),
      },
      {
        path: 'week',
        title: 'Semana',
        loadComponent: () => import('./features/week/week-page').then((m) => m.WeekPage),
      },
      {
        path: 'accounts',
        title: 'Cuentas',
        loadComponent: () =>
          import('./features/accounts/accounts-page').then((m) => m.AccountsPage),
      },
      {
        path: 'installments',
        title: 'Cuotas',
        loadComponent: () =>
          import('./features/installments/installments-page').then((m) => m.InstallmentsPage),
      },
      {
        path: 'goals',
        title: 'Metas de ahorro',
        loadComponent: () => import('./features/goals/goals-page').then((m) => m.GoalsPage),
      },
      {
        path: 'projects',
        title: 'Proyectos',
        loadComponent: () =>
          import('./features/projects/projects-page').then((m) => m.ProjectsPage),
      },
      {
        path: 'reports',
        title: 'Reportes',
        loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'settings',
        title: 'Ajustes',
        loadComponent: () =>
          import('./features/settings/settings-page').then((m) => m.SettingsPage),
      },
      {
        path: 'more',
        title: 'Más',
        loadComponent: () => import('./features/more/more-page').then((m) => m.MorePage),
      },
      {
        path: 'transactions/new',
        title: 'Nuevo movimiento',
        loadComponent: () =>
          import('./features/quick-entry/quick-entry-page').then((m) => m.QuickEntryPage),
      },
      {
        path: '**',
        title: 'Página no encontrada',
        loadComponent: () =>
          import('./features/not-found/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
