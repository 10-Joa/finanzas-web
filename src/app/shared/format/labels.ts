import { AccountType, GoalStatus, ModuleName, ProjectStatus, Role, TxType } from '../api/models';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    owner: 'Dueño',
    viewer: 'Visualizador',
    installments: 'Cuotas',
    savingsGoals: 'Metas de ahorro',
    projects: 'Proyectos',
    reportsAndBudgets: 'Reportes y presupuestos',
    cash: 'Efectivo',
    savingsAccount: 'Cuenta de ahorro',
    creditCard: 'Tarjeta de crédito',
    expense: 'Egreso',
    income: 'Ingreso',
    transfer: 'Transferencia',
    planned: 'Planificado',
    inProgress: 'En curso',
    done: 'Terminado',
    cancelled: 'Cancelado',
    active: 'En marcha',
    paused: 'En pausa',
    achieved: 'Lograda',
    goalCancelled: 'Cancelada',
  },
  en: {
    owner: 'Owner',
    viewer: 'Viewer',
    installments: 'Installments',
    savingsGoals: 'Savings goals',
    projects: 'Projects',
    reportsAndBudgets: 'Reports and budgets',
    cash: 'Cash',
    savingsAccount: 'Savings account',
    creditCard: 'Credit card',
    expense: 'Expense',
    income: 'Income',
    transfer: 'Transfer',
    planned: 'Planned',
    inProgress: 'In progress',
    done: 'Done',
    cancelled: 'Cancelled',
    active: 'Active',
    paused: 'Paused',
    achieved: 'Achieved',
    goalCancelled: 'Cancelled',
  },
});

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: TEXT.owner,
  EDITOR: 'Editor',
  VIEWER: TEXT.viewer,
};

export const MODULE_LABELS: Record<ModuleName, string> = {
  INSTALLMENTS: TEXT.installments,
  SAVINGS: TEXT.savingsGoals,
  PROJECTS: TEXT.projects,
  REPORTS: TEXT.reportsAndBudgets,
};

export const ACCOUNT_TYPE_LABELS: Record<Exclude<AccountType, 'CUSTOM'>, string> = {
  CASH: TEXT.cash,
  SAVINGS: TEXT.savingsAccount,
  CREDIT_CARD: TEXT.creditCard,
};

export const TX_TYPE_LABELS: Record<TxType, string> = {
  EXPENSE: TEXT.expense,
  INCOME: TEXT.income,
  TRANSFER: TEXT.transfer,
};

export const PROJECT_STATUS: Record<ProjectStatus, string> = {
  IDEA: 'Idea',
  PLANNED: TEXT.planned,
  IN_PROGRESS: TEXT.inProgress,
  DONE: TEXT.done,
  CANCELLED: TEXT.cancelled,
};

export const GOAL_STATUS: Record<GoalStatus, string> = {
  IDEA: 'Idea',
  ACTIVE: TEXT.active,
  PAUSED: TEXT.paused,
  ACHIEVED: TEXT.achieved,
  CANCELLED: TEXT.goalCancelled,
};
