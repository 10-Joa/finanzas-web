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
import { texts } from './shared/i18n/language';

const TEXT = texts({
  es: {
    signIn: 'Entrar',
    createAccount: 'Crear cuenta',
    resetPassword: 'Recuperar contraseña',
    newPassword: 'Nueva contraseña',
    confirmEmail: 'Confirmar correo',
    invitation: 'Invitación',
    recoverMyAccount: 'Recuperar mi cuenta',
    noConnection: 'Sin conexión',
    createYourFirstSpace: 'Crea tu primer espacio',
    loadABackup: 'Cargar una copia',
    chooseYourCategories: 'Elige tus categorías',
    summary: 'Resumen',
    week: 'Semana',
    accounts: 'Cuentas',
    installments: 'Cuotas',
    recurringExpensesAndIncome: 'Gastos e ingresos fijos',
    savingsGoals: 'Metas de ahorro',
    projects: 'Proyectos',
    reports: 'Reportes',
    budgets: 'Presupuestos',
    settings: 'Ajustes',
    categories: 'Categorías',
    importTransactions: 'Importar movimientos',
    backup: 'Copia de seguridad',
    deleteMyAccount: 'Eliminar mi cuenta',
    deleteASpace: 'Eliminar un espacio',
    changeHistory: 'Historial de cambios',
    more: 'Más',
    newTransaction: 'Nuevo movimiento',
    pageNotFound: 'Página no encontrada',
  },
  en: {
    signIn: 'Sign in',
    createAccount: 'Create account',
    resetPassword: 'Reset password',
    newPassword: 'New password',
    confirmEmail: 'Confirm email',
    invitation: 'Invitation',
    recoverMyAccount: 'Recover my account',
    noConnection: 'No connection',
    createYourFirstSpace: 'Create your first space',
    loadABackup: 'Load a backup',
    chooseYourCategories: 'Choose your categories',
    summary: 'Summary',
    week: 'Week',
    accounts: 'Accounts',
    installments: 'Installments',
    recurringExpensesAndIncome: 'Recurring expenses and income',
    savingsGoals: 'Savings goals',
    projects: 'Projects',
    reports: 'Reports',
    budgets: 'Budgets',
    settings: 'Settings',
    categories: 'Categories',
    importTransactions: 'Import transactions',
    backup: 'Backup',
    deleteMyAccount: 'Delete my account',
    deleteASpace: 'Delete a space',
    changeHistory: 'Change history',
    more: 'More',
    newTransaction: 'New transaction',
    pageNotFound: 'Page not found',
  },
});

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
        title: TEXT.signIn,
        loadComponent: () => import('./features/access/login-page').then((m) => m.LoginPage),
      },
      {
        path: 'register',
        title: TEXT.createAccount,
        loadComponent: () => import('./features/access/register-page').then((m) => m.RegisterPage),
      },
      {
        path: 'forgot-password',
        title: TEXT.resetPassword,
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
        title: TEXT.newPassword,
        loadComponent: () =>
          import('./features/access/reset-password-page').then((m) => m.ResetPasswordPage),
      },
      {
        path: 'verify-email',
        title: TEXT.confirmEmail,
        canActivate: [linkGuard('verification'), sessionGuard],
        runGuardsAndResolvers: 'always',
        loadComponent: () =>
          import('./features/access/verify-email-page').then((m) => m.VerifyEmailPage),
      },
      {
        path: 'invitations',
        title: TEXT.invitation,
        canActivate: [linkGuard('invitation'), anyoneGuard],
        runGuardsAndResolvers: 'always',
        loadComponent: () =>
          import('./features/invitations/invitation-page').then((m) => m.InvitationPage),
      },
      {
        path: 'recover-account',
        title: TEXT.recoverMyAccount,
        canActivate: [leavingGuard],
        data: { wide: true },
        loadComponent: () =>
          import('./features/settings/recover-account-page').then((m) => m.RecoverAccountPage),
      },
      {
        path: 'unavailable',
        title: TEXT.noConnection,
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
        title: TEXT.createYourFirstSpace,
        canActivate: [noSpaceGuard],
        loadComponent: () => import('./features/welcome/welcome-page').then((m) => m.WelcomePage),
      },
      {
        path: 'welcome/backup',
        title: TEXT.loadABackup,
        canActivate: [noSpaceGuard],
        loadComponent: () =>
          import('./features/welcome/first-backup-page').then((m) => m.FirstBackupPage),
      },
      {
        path: 'welcome/categories',
        title: TEXT.chooseYourCategories,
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
        title: TEXT.summary,
        loadComponent: () => import('./features/summary/summary-page').then((m) => m.SummaryPage),
      },
      {
        path: 'week',
        title: TEXT.week,
        loadComponent: () => import('./features/week/week-page').then((m) => m.WeekPage),
      },
      {
        path: 'accounts',
        title: TEXT.accounts,
        loadComponent: () =>
          import('./features/accounts/accounts-page').then((m) => m.AccountsPage),
      },
      {
        path: 'accounts/:accountId',
        title: TEXT.accounts,
        loadComponent: () => import('./features/accounts/account-page').then((m) => m.AccountPage),
      },
      {
        path: 'installments',
        title: TEXT.installments,
        canActivate: [moduleGuard('INSTALLMENTS')],
        loadComponent: () =>
          import('./features/installments/installments-page').then((m) => m.InstallmentsPage),
      },
      {
        path: 'recurring',
        title: TEXT.recurringExpensesAndIncome,
        loadComponent: () =>
          import('./features/recurring/recurring-page').then((m) => m.RecurringPage),
      },
      {
        path: 'goals',
        title: TEXT.savingsGoals,
        canActivate: [moduleGuard('SAVINGS')],
        loadComponent: () => import('./features/goals/goals-page').then((m) => m.GoalsPage),
      },
      {
        path: 'projects',
        title: TEXT.projects,
        canActivate: [moduleGuard('PROJECTS')],
        loadComponent: () =>
          import('./features/projects/projects-page').then((m) => m.ProjectsPage),
      },
      {
        path: 'reports',
        title: TEXT.reports,
        canActivate: [moduleGuard('REPORTS')],
        loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'budgets',
        title: TEXT.budgets,
        canActivate: [moduleGuard('REPORTS')],
        loadComponent: () => import('./features/budgets/budgets-page').then((m) => m.BudgetsPage),
      },
      {
        path: 'settings',
        title: TEXT.settings,
        loadComponent: () =>
          import('./features/settings/settings-page').then((m) => m.SettingsPage),
      },
      {
        path: 'settings/categories',
        title: TEXT.categories,
        loadComponent: () =>
          import('./features/categories/categories-page').then((m) => m.CategoriesPage),
      },
      {
        path: 'settings/import',
        title: TEXT.importTransactions,
        canActivate: [editorGuard],
        loadComponent: () => import('./features/imports/import-page').then((m) => m.ImportPage),
      },
      {
        path: 'settings/backup',
        title: TEXT.backup,
        loadComponent: () => import('./features/backup/backup-page').then((m) => m.BackupPage),
      },
      {
        path: 'settings/delete-account',
        title: TEXT.deleteMyAccount,
        loadComponent: () =>
          import('./features/settings/delete-account-page').then((m) => m.DeleteAccountPage),
      },
      {
        path: 'settings/delete-space/:workspaceId',
        title: TEXT.deleteASpace,
        loadComponent: () =>
          import('./features/settings/delete-space-page').then((m) => m.DeleteSpacePage),
      },
      {
        path: 'settings/history',
        title: TEXT.changeHistory,
        canActivate: [ownerGuard],
        loadComponent: () => import('./features/history/history-page').then((m) => m.HistoryPage),
      },
      {
        path: 'more',
        title: TEXT.more,
        loadComponent: () => import('./features/more/more-page').then((m) => m.MorePage),
      },
      {
        path: 'transactions/new',
        title: TEXT.newTransaction,
        canActivate: [editorGuard],
        loadComponent: () =>
          import('./features/quick-entry/quick-entry-page').then((m) => m.QuickEntryPage),
      },
      {
        path: '**',
        title: TEXT.pageNotFound,
        loadComponent: () =>
          import('./features/not-found/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
