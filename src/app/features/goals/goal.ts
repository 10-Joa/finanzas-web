import { savedIn } from '../../core/savings/saved';
import { Contribution, Goal, GoalInput, GoalItem, GoalStatus } from '../../shared/api/models';
import { addMonths, formatDate, inSentence } from '../../shared/format/dates';
import { hasWords } from '../../shared/format/search';
import { GOAL_STATUS } from '../../shared/format/labels';
import { counted, listed, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    years: ['año', 'años'],
    months: ['mes', 'meses'],
    lessThanAMonth: 'menos de un mes',
  },
  en: {
    years: ['year', 'years'],
    months: ['month', 'months'],
    lessThanAMonth: 'less than a month',
  },
});

export { GOAL_STATUS };

/** En céntimos: sumar decimales deja restos. */
const cents = (amount: number) => Math.round(amount * 100);

/** Lo que indican su monto y sus aportes, sin mirar lo que se eligió a mano. */
export function detectedStatus({ targetAmount, saved }: Goal): GoalStatus {
  if (targetAmount && cents(saved) >= cents(targetAmount)) {
    return 'ACHIEVED';
  }
  return targetAmount || saved > 0 ? 'ACTIVE' : 'IDEA';
}

/** Si va por detrás de lo que ya hay: elegirlo no serviría, volvería a avanzar solo. */
export function isBehind(status: GoalStatus, goal: Goal): boolean {
  const detected = detectedStatus(goal);
  return (
    (status === 'IDEA' && detected !== 'IDEA') ||
    (detected === 'ACHIEVED' && (status === 'ACTIVE' || status === 'PAUSED'))
  );
}

/**
 * El estado que se enseña: avanza solo con el monto y los aportes. En pausa y cancelada se eligen a mano. Se calcula cada vez,
 * así que al eliminar un aporte también retrocede.
 */
export function statusOf(goal: Goal): GoalStatus {
  return isBehind(goal.status, goal) ? detectedStatus(goal) : goal.status;
}

/** Las que siguen, después las logradas y al final las canceladas. Dentro de cada grupo, la más nueva primero. */
export function inOrder(oldestFirst: readonly Goal[]): Goal[] {
  const place = (goal: Goal) => ['ACHIEVED', 'CANCELLED'].indexOf(statusOf(goal));
  return [...oldestFirst].reverse().sort((a, b) => place(a) - place(b));
}

export function matches({ name, destination }: Goal, search: string): boolean {
  return hasWords([name, destination], search);
}

/** Editar reemplaza la meta entera: lo que no se envía se pierde. La ficha va aparte. */
export function toInput(goal: Goal, change: Partial<GoalInput> = {}): GoalInput {
  return {
    name: goal.name,
    status: goal.status,
    // Si es la suma de sus gastos no se envía: quedaría fija y ya no los seguiría
    targetAmount: goal.targetFromItems ? undefined : goal.targetAmount,
    currency: goal.currency,
    targetDate: goal.targetDate,
    datePrecision: goal.datePrecision,
    plannedMonthly: goal.plannedMonthly,
    expectedReturnRate: goal.expectedReturnRate,
    linkedAccountId: goal.linkedAccountId,
    ...change,
  };
}

/** `julio 2027`, o `18 jul 2027` si es un día exacto. */
export function dateOf({ targetDate, datePrecision }: Goal): string | undefined {
  if (!targetDate) {
    return undefined;
  }
  return datePrecision === 'DAY'
    ? formatDate(targetDate, 'short')
    : inSentence(formatDate(targetDate, 'month'));
}

/** Meses desde este hasta el de esa fecha. Negativo si ya pasó. */
export function monthsUntil(date: string, today: string): number {
  const months = (text: string) => Number(text.slice(0, 4)) * 12 + Number(text.slice(5, 7));
  return months(date) - months(today);
}

/** `7 meses` · `1 año` · `6 años y 3 meses`. */
export function duration(months: number): string {
  const parts = [
    { amount: Math.floor(months / 12), names: TEXT.years },
    { amount: months % 12, names: TEXT.months },
  ].filter(({ amount }) => amount > 0);
  return listed(parts.map(({ amount, names }) => counted(amount, names))) || TEXT.lessThanAMonth;
}

/** Los últimos seis meses, con este, y cuánto se llena la barra de cada uno respecto al mayor. */
export function lastMonths(contributions: readonly Contribution[], today: string) {
  const months = Array.from({ length: 6 }, (_, i) => {
    const month = addMonths(today.slice(0, 7), i - 5);
    return { month, amount: savedIn(contributions, month) };
  });
  const most = Math.max(...months.map(({ amount }) => Math.abs(amount)));
  return months.map((one) => ({
    ...one,
    share: most ? Math.round((Math.abs(one.amount) / most) * 100) : 0,
  }));
}

/**
 * Si ya se puede hablar de «tu promedio»: el servidor reparte entre seis meses, así que con aportes en menos de tres da una
 * cifra que la persona no reconoce (200 en un mes serían 33.33).
 */
export function hasRhythm(contributions: readonly Contribution[], today: string): boolean {
  const months = lastMonths(contributions, today).map(({ amount }) => amount);
  return (
    months.filter((amount) => amount > 0).length >= 3 &&
    months.reduce((sum, amount) => sum + amount, 0) > 0
  );
}

/** Aportes seguidos del mismo mes, con su nombre. Conserva el orden. */
export function byMonth(
  contributions: readonly Contribution[],
): { name: string; rows: Contribution[] }[] {
  const months = new Map<string, Contribution[]>();
  for (const one of contributions) {
    const month = one.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), one]);
  }
  return [...months].map(([month, rows]) => ({ name: formatDate(month, 'month'), rows }));
}

/** Lo que suman sus gastos, sin contar el que se está editando. */
export function itemsTotal(items: readonly GoalItem[], exceptId?: string): number {
  return (
    items.filter(({ id }) => id !== exceptId).reduce((sum, { amount }) => sum + cents(amount), 0) /
    100
  );
}

/** Cómo queda la meta tras un aporte, o un retiro si es negativo. */
export function after({ saved, targetAmount }: Goal, amount: number) {
  const total = cents(saved) + cents(amount);
  const target = targetAmount ? cents(targetAmount) : undefined;
  return {
    saved: total / 100,
    percent: target ? Math.round((total / target) * 1000) / 10 : undefined,
    remaining: target === undefined ? undefined : Math.max(0, target - total) / 100,
    reached: target !== undefined && total >= target,
  };
}

/** Hasta dónde llega el control del simulador y de cuánto en cuánto, en números redondos. */
export function slider(remaining: number, monthly: number): { max: number; step: number } {
  const wanted = Math.max(remaining / 6, monthly * 2, 10);
  const step = 10 ** Math.max(0, Math.floor(Math.log10(wanted)) - 1);
  return { step, max: Math.ceil(wanted / step) * step };
}
