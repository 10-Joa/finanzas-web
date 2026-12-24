import { AccountType, ModuleName, Role, TxType } from '../api/models';

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Dueño',
  EDITOR: 'Editor',
  VIEWER: 'Visualizador',
};

export const MODULE_LABELS: Record<ModuleName, string> = {
  INSTALLMENTS: 'Cuotas',
  SAVINGS: 'Metas de ahorro',
  PROJECTS: 'Proyectos',
  REPORTS: 'Reportes',
};

export const ACCOUNT_TYPE_LABELS: Record<Exclude<AccountType, 'CUSTOM'>, string> = {
  CASH: 'Efectivo',
  SAVINGS: 'Cuenta de ahorro',
  CREDIT_CARD: 'Tarjeta de crédito',
};

export const TX_TYPE_LABELS: Record<TxType, string> = {
  EXPENSE: 'Egreso',
  INCOME: 'Ingreso',
  TRANSFER: 'Transferencia',
};
