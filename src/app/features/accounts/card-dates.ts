import { addMonths, dayOf } from '../../shared/format/dates';

/** Corte y pago de un mes según los días de la tarjeta. Si el día de pago no es posterior al corte, es el mes siguiente. */
export function usualDates(
  period: string,
  { closingDay, dueDay }: { closingDay?: number; dueDay?: number },
): { closingDate: string; dueDate: string } {
  return {
    closingDate: closingDay ? dayOf(period, closingDay) : '',
    dueDate: dueDay
      ? dayOf(closingDay && dueDay <= closingDay ? addMonths(period, 1) : period, dueDay)
      : '',
  };
}
