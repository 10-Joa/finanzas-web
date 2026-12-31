import { effect } from '@angular/core';
import { CardAccountingMode, RecurringRule, Transaction } from '../../shared/api/models';
import {
  addDays,
  addMonths,
  dayOf,
  monthRange,
  startOfWeek,
  WEEKDAYS,
} from '../../shared/format/dates';
import { Catalog } from '../transactions/catalog';
import { Described, describe } from '../transactions/describe';

export interface Upcoming extends Described {
  /** Ya es su día: el servidor lo anota en menos de un minuto. */
  arriving: boolean;
  /** Solo la próxima vez se puede registrar antes de su día. */
  next: boolean;
  rule: RecurringRule;
}

/** Los fijos que caen entre esos días y el servidor aún no anotó. No son movimientos: solo se enseñan. */
export function upcoming(
  rules: readonly RecurringRule[],
  { from = '', to, today }: { from?: string; to: string; today: string },
  catalog: Pick<Catalog, 'accounts' | 'names' | 'categories'>,
  base: string,
  mode?: CardAccountingMode,
): Upcoming[] {
  return rules
    .flatMap((rule) =>
      datesOf(rule, to)
        .filter((date) => date >= from)
        .map((date) => ({
          ...describe(asTransaction(rule, date, catalog, base), catalog, base, mode),
          arriving: date <= today,
          next: date === rule.nextRun,
          rule,
        })),
    )
    .sort((a, b) => a.transaction.date.localeCompare(b.transaction.date));
}

/** Cuántas veces cae un fijo en ese mes, entre el día en que empieza y el día en que termina. Un semanal, 4 o 5. */
export function timesIn(
  { startDate, endDate, dayOfMonth, dayOfWeek }: RecurringRule,
  period: string,
): number {
  const { from, to } = monthRange(period);
  const within = (date: string) =>
    date >= from && date <= to && date >= startDate && (!endDate || date <= endDate);
  if (!dayOfWeek) {
    return within(dayOf(period, dayOfMonth ?? 1)) ? 1 : 0;
  }
  const first = addDays(startOfWeek(from, 'MONDAY'), WEEKDAYS.indexOf(dayOfWeek));
  return [0, 7, 14, 21, 28, 35].filter((days) => within(addDays(first, days))).length;
}

/** El mes que interesa ver: este o, si ya no queda nada por anotar en él, el del próximo fijo. */
export function monthToShow(rules: readonly RecurringRule[], today: string): string {
  const next = rules.flatMap(({ nextRun }) => nextRun ?? []).sort();
  return [today, next.at(0) ?? ''].sort()[1].slice(0, 7);
}

/** Desde la próxima, una por mes o por semana. En pausa o terminado no hay próxima. */
function datesOf({ nextRun, endDate, dayOfMonth, dayOfWeek }: RecurringRule, to: string): string[] {
  const dates: string[] = [];
  const last = endDate && endDate < to ? endDate : to;
  const after = (date: string) =>
    dayOfWeek ? addDays(date, 7) : dayOf(addMonths(date.slice(0, 7), 1), dayOfMonth ?? 1);
  for (let date = nextRun; date && date <= last; date = after(date)) {
    dates.push(date);
  }
  return dates;
}

function asTransaction(
  { id, name, type, amount, accountId, categoryId }: RecurringRule,
  date: string,
  { accounts }: Pick<Catalog, 'accounts'>,
  base: string,
): Transaction {
  return {
    ...{ id: `${id} ${date}`, type, amount, accountId, categoryId, date, note: name },
    currency: accounts.find((account) => account.id === accountId)?.currency ?? base,
    ...{ status: 'PLANNED', createdAt: '', createdBy: '', version: 0 },
  };
}

const EVERY_MS = 10_000;
/** Unos 2 minutos: si para entonces no se anotó, insistir no ayuda. */
const TRIES = 12;

/** Mientras el servidor no haya anotado los de hoy, vuelve a pedir los datos. Se llama en el constructor de la página. */
export function reloadWhileArriving(fixed: () => readonly Upcoming[], reload: () => void): void {
  let left = TRIES;
  effect((onCleanup) => {
    if (!fixed().some(({ arriving }) => arriving)) {
      left = TRIES;
      return;
    }
    if (left > 0) {
      const timer = setTimeout(() => {
        left--;
        reload();
      }, EVERY_MS);
      onCleanup(() => clearTimeout(timer));
    }
  });
}
