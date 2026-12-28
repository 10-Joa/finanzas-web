import { suggestedRate } from '../../core/transactions/entry';
import {
  Account,
  CardAccountingMode,
  CategoryReport,
  CommitmentsReport,
  ExchangeRate,
  InstallmentPlan,
  MonthlyReport,
  RecurringRule,
  Transaction,
  WeeklyReport,
} from '../../shared/api/models';
import {
  addDays,
  addMonths,
  formatDate,
  formatDays,
  inSentence,
  monthName,
  monthRange,
} from '../../shared/format/dates';
import { PERCENT, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    month: 'Mes',
    year: 'Año',
    newIt: 'Nuevo',
    scheduledPayments: 'pagos programados',
    threeMonths: '3 meses',
    sixMonths: '6 meses',
    installments: 'cuotas',
    recurring: 'fijos',
  },
  en: {
    month: 'Month',
    year: 'Year',
    newIt: 'New',
    scheduledPayments: 'scheduled payments',
    threeMonths: '3 months',
    sixMonths: '6 months',
    installments: 'installments',
    recurring: 'recurring',
  },
});

export type Month = MonthlyReport['months'][number];
type CategoryRow = CategoryReport['rows'][number];
type Commitment = CommitmentsReport['months'][number];

/** `id` es lo que va en la dirección. */
export const PERIODS = [
  { id: 'month', label: TEXT.month, months: 1 },
  { id: '3m', label: TEXT.threeMonths, months: 3 },
  { id: '6m', label: TEXT.sixMonths, months: 6 },
  { id: 'year', label: TEXT.year, months: 12 },
] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = PERIODS[2];

export const periodOf = (id: string | undefined): Period =>
  PERIODS.find((period) => period.id === id) ?? DEFAULT_PERIOD;

/** Meses completos que acaban en `current`, que entra entero como en el Resumen. */
export function rangeOf({ months }: Period, current: string): { from: string; to: string } {
  return { from: `${addMonths(current, 1 - months)}-01`, to: monthRange(current).to };
}

/** `Diciembre 2026` · `Julio – diciembre 2026` · `Octubre 2026 – marzo 2027`. */
export function rangeName({ from, to }: { from: string; to: string }): string {
  const last = formatDate(to, 'month');
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return last;
  }
  const first = formatDate(from, 'month');
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? monthName(from) : first} – ${inSentence(last)}`;
}

/** `Dic`: el nombre que cabe debajo de una barra. */
export const shortMonth = (month: string) => formatDate(month, 'month').slice(0, 3);

/** Un mes o una semana en los gráficos y en la tabla de montos. */
export interface Step {
  id: string;
  name: string;
  /** Lo que cabe debajo de una barra. */
  short: string;
  /** Aún no termina. */
  open: boolean;
  income: number;
  expense: number;
  net: number;
}

export const monthSteps = (months: readonly Month[], current: string): Step[] =>
  months.map(({ month, income, expense, net }) => ({
    ...{ id: month, name: formatDate(month, 'month'), short: shortMonth(month) },
    ...{ open: month === current, income, expense, net },
  }));

/**
 * Lo que un movimiento suma en los totales. Repite el criterio de `R2dbcReportQuery` del backend; si cambia allí, cambia aquí.
 * Al pagar, cuenta el dinero que entra o sale de las cuentas que no son tarjeta; al comprar, todo menos las transferencias.
 */
function flowOf(
  { type, status, accountId, toAccountId, amount, amountBase }: Transaction,
  isCard: (id?: string) => boolean,
  mode: CardAccountingMode,
): { income: number; expense: number } {
  const value = amountBase ?? amount;
  const counts = status === 'POSTED' && (mode === 'ON_PURCHASE' || !isCard(accountId));
  const paysCard = mode === 'ON_PAYMENT' && type === 'TRANSFER' && isCard(toAccountId);
  return {
    income: counts && type === 'INCOME' ? value : 0,
    expense: counts && (type === 'EXPENSE' || paysCard) ? value : 0,
  };
}

/** Las semanas de un mes. La primera y la última solo cuentan sus días de ese mes: así suman lo mismo que el mes. */
export function weekSteps(
  { days, weeks }: WeeklyReport,
  accounts: readonly Account[],
  {
    month,
    today,
    mode,
    accountId,
  }: { month: string; today: string; mode: CardAccountingMode; accountId?: string },
): Step[] {
  const cards = new Set(accounts.filter(({ type }) => type === 'CREDIT_CARD').map(({ id }) => id));
  const isCard = (id?: string) => id !== undefined && cards.has(id);
  const { from: first, to: last } = monthRange(month);
  return weeks.map(({ weekStart }) => {
    const end = addDays(weekStart, 6);
    const [from, to] = [weekStart < first ? first : weekStart, end > last ? last : end];
    const { income, expense, net } = sumOf(
      days
        .filter(({ date }) => date >= from && date <= to)
        .flatMap(({ transactions }) => transactions)
        .filter((one) => !accountId || [one.accountId, one.toAccountId].includes(accountId))
        .map((one) => flowOf(one, isCard, mode)),
    );
    const [start, finish] = [from, to].map((date) => Number(date.slice(8)));
    return {
      id: weekStart,
      name: formatDays(from, to),
      short: from === to ? `${start}` : `${start}–${finish}`,
      open: from <= today && today <= to,
      ...{ income, expense, net },
    };
  });
}

const cents = (amount: number) => Math.round(amount * 100);

/** Los totales de todos los meses. Sin ingresos no hay tasa de ahorro. */
export function sumOf(months: readonly Pick<Month, 'income' | 'expense'>[]) {
  // En céntimos: sumar decimales da 0.30000000000000004
  const income = months.reduce((sum, month) => sum + cents(month.income), 0);
  const expense = months.reduce((sum, month) => sum + cents(month.expense), 0);
  const net = income - expense;
  return {
    income: income / 100,
    expense: expense / 100,
    net: net / 100,
    rate: income > 0 ? net / income : undefined,
  };
}

export const hasMovement = ({ income, expense }: Pick<Month, 'income' | 'expense'>) =>
  income !== 0 || expense !== 0;

/**
 * El promedio de los meses ya terminados, desde el primero con movimientos: ni el mes en curso ni los meses en que aún no se
 * usaba la app lo bajan. Con menos de dos no hay de qué sacarlo.
 */
export function averageOf(months: readonly Month[], current: string) {
  const first = months.findIndex(hasMovement);
  const closed = first < 0 ? [] : months.slice(first).filter(({ month }) => month < current);
  if (closed.length < 2) {
    return null;
  }
  const { income, expense, net } = sumOf(closed);
  const by = closed.length;
  return { months: by, income: income / by, expense: expense / by, net: net / by };
}

/** `13.6 %` · `−8.0 %`. */
export const percent = (ratio: number) =>
  `${ratio < 0 ? '−' : ''}${Math.abs(ratio * 100).toFixed(1)}${PERCENT}`;

/** Cuánto cambió una categoría contra su promedio. Sin promedio es nueva. */
export function changeOf({ variationPct }: Pick<CategoryRow, 'variationPct'>): {
  text: string;
  tone: 'up' | 'down' | '';
} {
  if (variationPct === undefined) {
    return { text: TEXT.newIt, tone: '' };
  }
  const rounded = Math.round(variationPct);
  if (rounded === 0) {
    return { text: `0${PERCENT}`, tone: '' };
  }
  return rounded > 0
    ? { text: `+${rounded}${PERCENT}`, tone: 'up' }
    : { text: `−${-rounded}${PERCENT}`, tone: 'down' };
}

/** De qué se compone lo que falta pagar en un mes, sin lo que es cero. */
export function partsOf(month: Commitment): { name: string; amount: number }[] {
  return [
    { name: TEXT.installments, amount: month.installments },
    { name: TEXT.scheduledPayments, amount: month.plannedPayments },
    { name: TEXT.recurring, amount: month.recurring },
  ].filter(({ amount }) => amount !== 0);
}

/** Las monedas de las cuotas y los fijos que no se pueden sumar porque nunca se guardó su tipo de cambio. */
export function missingCurrencies(
  accounts: readonly Account[],
  plans: readonly InstallmentPlan[],
  rules: readonly RecurringRule[],
  rates: readonly ExchangeRate[],
  { base, today }: { base: string; today: string },
): string[] {
  const used = new Set([
    ...plans.filter(({ status }) => status === 'ACTIVE').map((plan) => plan.cardAccountId),
    ...rules.filter(({ active, type }) => active && type === 'EXPENSE').map((r) => r.accountId),
  ]);
  const currencies = accounts.filter(({ id }) => used.has(id)).map(({ currency }) => currency);
  return [...new Set(currencies)].filter(
    (currency) => currency !== base && suggestedRate(rates, currency, base, today) === undefined,
  );
}
