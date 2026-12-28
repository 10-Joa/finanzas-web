import { cardRole } from '../../core/transactions/cards';
import { Account, CardAccountingMode, Transaction, WeeklyReport } from '../../shared/api/models';
import { addDays } from '../../shared/format/dates';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    recurring: 'Fijo',
    doesntCountYetItsRecorded: 'aún no cuenta. Se anota ese día; si se adelanta, tócalo.',
    pending: 'Pendiente',
    doesntCountInTheTotals: 'aún no suma en los totales.',
    cardPayment: 'Pago de tarjeta',
    countsAsAnExpense: 'suma como egreso.',
  },
  en: {
    recurring: 'Recurring',
    doesntCountYetItsRecorded:
      'doesn’t count yet. It’s added on that day; if it happens early, tap it.',
    pending: 'Pending',
    doesntCountInTheTotals: 'doesn’t count in the totals yet.',
    cardPayment: 'Card payment',
    countsAsAnExpense: 'counts as an expense.',
  },
});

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
  fixed: { label: TEXT.recurring, note: TEXT.doesntCountYetItsRecorded },
  planned: { label: TEXT.pending, note: TEXT.doesntCountInTheTotals },
  payment: { label: TEXT.cardPayment, note: TEXT.countsAsAnExpense },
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
