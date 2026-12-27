import { cardRole } from '../../core/transactions/cards';
import { Account, CardAccountingMode, Transaction, WeeklyReport } from '../../shared/api/models';
import { addDays } from '../../shared/format/dates';

/** Los 7 días que empiezan en `start` y sus totales. El reporte trae todas las semanas del mes. */
export function weekOf(report: WeeklyReport, start: string) {
  const end = addDays(start, 6);
  return {
    days: report.days.filter(({ date }) => date >= start && date <= end),
    totals: report.weeks.find(({ weekStart }) => weekStart === start),
  };
}

export type Mark = 'fixed' | 'planned' | 'payment';

export const MARKS: Record<Mark, { label: string; note: string }> = {
  fixed: { label: 'Fijo', note: 'aún no cuenta. Se anota ese día; si se adelanta, tócalo.' },
  planned: { label: 'Pendiente', note: 'aún no suma en los totales.' },
  payment: { label: 'Pago de tarjeta', note: 'suma como egreso.' },
};

/** Lo que se ve en su día pero no suma como parece. El criterio es el del servidor: `R2dbcReportQuery`. */
export function markOf(
  transaction: Transaction,
  accounts: readonly Account[],
  mode: CardAccountingMode,
): Mark | undefined {
  if (transaction.status === 'PLANNED') {
    return 'planned';
  }
  if (mode === 'ON_PURCHASE') {
    return undefined;
  }
  return cardRole(transaction, accounts) === 'payment' ? 'payment' : undefined;
}
