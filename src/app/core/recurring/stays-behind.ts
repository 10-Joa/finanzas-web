import { RecurringRule, Transaction } from '../../shared/api/models';
import { addDays } from '../../shared/format/dates';

/** Desde cuándo buscar el último que anotó: un mes, o una semana. */
export function lookBackFrom({ dayOfWeek }: RecurringRule, today: string): string {
  return addDays(today, dayOfWeek ? -7 : -31);
}

/**
 * El último confirmado de un fijo, si al editarlo se quedó con un dato anterior: los confirmados no cambian con él. El API no
 * dice de qué fijo salió un movimiento: se reconoce por su nombre, su tipo y su categoría. `confirmed`: del más reciente al más
 * antiguo.
 */
export function staysBehind(
  confirmed: readonly Transaction[],
  before: RecurringRule,
  after: RecurringRule,
): Transaction | undefined {
  const last = confirmed.find(
    ({ note, type, categoryId }) =>
      note === before.name && type === before.type && categoryId === before.categoryId,
  );
  const kept = (['type', 'categoryId', 'accountId', 'amount'] as const).some(
    (key) => before[key] !== after[key] && last?.[key] === before[key],
  );
  return kept ? last : undefined;
}
