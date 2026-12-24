import { addMonths } from '../../shared/format/dates';

/** El día de ese mes, o el último si el mes es más corto: el corte del 31 cae el 28 de febrero. */
function dayOf(period: string, day: number): string {
  const [year, month] = period.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${period}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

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
