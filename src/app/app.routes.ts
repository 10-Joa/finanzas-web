import { Routes } from '@angular/router';
import { anyoneGuard, guestGuard, leavingGuard, linkGuard, sessionGuard } from './core/auth/guards';
import { AccessLayout } from './core/layout/access-layout';
import { Shell } from './core/layout/shell';
import {
  editorGuard,
  moduleGuard,
  noSpaceGuard,
  ownerGuard,
  spaceGuard,
} from './core/workspace/guards';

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
        path: 'verify-email',
        title: 'Confirmar correo',
        canActivate: [linkGuard('verification'), sessionGuard],
        runGuardsAndResolvers: 'always',
        loadComponent: () =>
          import('./features/access/verify-email-page').then((m) => m.VerifyEmailPage),
      },
      {
        path: 'invitations',
        title: 'Invitación',
        canActivate: [linkGuard('invitation'), anyoneGuard],
        runGuardsAndResolvers: 'always',
        loadComponent: () =>
          import('./features/invitations/invitation-page').then((m) => m.InvitationPage),
      },
      {
        path: 'recover-account',
        title: 'Recuperar mi cuenta',
        canActivate: [leavingGuard],
        data: { wide: true },
        loadComponent: () =>
          import('./features/settings/recover-account-page').then((m) => m.RecoverAccountPage),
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
    component: AccessLayout,
    canActivate: [sessionGuard],
    children: [
      {
        path: 'welcome',
        title: 'Crea tu primer espacio',
        canActivate: [noSpaceGuard],
        loadComponent: () => import('./features/welcome/welcome-page').then((m) => m.WelcomePage),
      },
      {
        path: 'welcome/backup',
        title: 'Cargar una copia',
        canActivate: [noSpaceGuard],
        loadComponent: () =>
          import('./features/welcome/first-backup-page').then((m) => m.FirstBackupPage),
      },
      {
        path: 'welcome/categories',
        title: 'Elige tus categorías',
        canActivate: [spaceGuard, editorGuard],
        data: { wide: true },
        loadComponent: () =>
          import('./features/welcome/first-categories-page').then((m) => m.FirstCategoriesPage),
      },
    ],
  },
  {
    path: '',
    component: Shell,
    canActivate: [sessionGuard],
    canActivateChild: [spaceGuard],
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
        path: 'accounts/:accountId',
        title: 'Cuentas',
        loadComponent: () => import('./features/accounts/account-page').then((m) => m.AccountPage),
      },
      {
        path: 'installments',
        title: 'Cuotas',
        canActivate: [moduleGuard('INSTALLMENTS')],
        loadComponent: () =>
          import('./features/installments/installments-page').then((m) => m.InstallmentsPage),
      },
      {
        path: 'recurring',
        title: 'Gastos e ingresos fijos',
        loadComponent: () =>
          import('./features/recurring/recurring-page').then((m) => m.RecurringPage),
      },
      {
        path: 'goals',
        title: 'Metas de ahorro',
        canActivate: [moduleGuard('SAVINGS')],
        loadComponent: () => import('./features/goals/goals-page').then((m) => m.GoalsPage),
      },
      {
        path: 'projects',
        title: 'Proyectos',
        canActivate: [moduleGuard('PROJECTS')],
        loadComponent: () =>
          import('./features/projects/projects-page').then((m) => m.ProjectsPage),
      },
      {
        path: 'reports',
        title: 'Reportes',
        canActivate: [moduleGuard('REPORTS')],
        loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'budgets',
        title: 'Presupuestos',
        canActivate: [moduleGuard('REPORTS')],
        loadComponent: () => import('./features/budgets/budgets-page').then((m) => m.BudgetsPage),
      },
      {
        path: 'settings',
        title: 'Ajustes',
        loadComponent: () =>
          import('./features/settings/settings-page').then((m) => m.SettingsPage),
      },
      {
        path: 'settings/categories',
        title: 'Categorías',
        loadComponent: () =>
          import('./features/categories/categories-page').then((m) => m.CategoriesPage),
      },
      {
        path: 'settings/import',
        title: 'Importar movimientos',
        canActivate: [editorGuard],
        loadComponent: () => import('./features/imports/import-page').then((m) => m.ImportPage),
      },
      {
        path: 'settings/backup',
        title: 'Copia de seguridad',
        loadComponent: () => import('./features/backup/backup-page').then((m) => m.BackupPage),
      },
      {
        path: 'settings/delete-account',
        title: 'Eliminar mi cuenta',
        loadComponent: () =>
          import('./features/settings/delete-account-page').then((m) => m.DeleteAccountPage),
      },
      {
        path: 'settings/delete-space/:workspaceId',
        title: 'Eliminar un espacio',
        loadComponent: () =>
          import('./features/settings/delete-space-page').then((m) => m.DeleteSpacePage),
      },
      {
        path: 'settings/history',
        title: 'Historial de cambios',
        canActivate: [ownerGuard],
        loadComponent: () => import('./features/history/history-page').then((m) => m.HistoryPage),
      },
      {
        path: 'more',
        title: 'Más',
        loadComponent: () => import('./features/more/more-page').then((m) => m.MorePage),
      },
      {
        path: 'transactions/new',
        title: 'Nuevo movimiento',
        canActivate: [editorGuard],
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
