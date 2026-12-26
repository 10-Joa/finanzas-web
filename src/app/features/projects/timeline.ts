import { ProjectSummary, WeekStart } from '../../shared/api/models';
import { addDays, addMonths, monthRange, startOfWeek } from '../../shared/format/dates';
import { Level } from '../../shared/ui/figures';
import { itemsOf } from './project';

export interface Timeline {
  start: string;
  end: string;
  /** Hasta dónde va, de 0 a 100. */
  percent: number;
  level: Level;
  /** «Van 5 de 42 días». Vacío si aún no empieza. */
  progress: string;
  /** «En tiempo: faltan 37 días». */
  outlook: string;
}

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const days = (count: number) => `${count} ${count === 1 ? 'día' : 'días'}`;

/** De cuándo a cuándo va. Como en el servidor, la fecha que falte en el proyecto sale de sus trabajos. */
export function rangeOf(summary: ProjectSummary): { start: string; end: string } | undefined {
  const { startDate, endDate } = summary.project;
  const dates = itemsOf(summary)
    .flatMap(({ item }) => [item.startDate, item.endDate])
    .filter((date) => date !== undefined)
    .sort();
  const [start, end] = [startDate ?? dates.at(0), endDate ?? dates.at(-1)];
  return start && end && start <= end ? { start, end } : undefined;
}

/** Cómo va el plazo hoy. El primer día y el último cuentan. */
export function timeline({ start, end }: { start: string; end: string }, today: string): Timeline {
  const total = daysBetween(start, end) + 1;
  const elapsed = Math.max(0, daysBetween(start, today) + 1);
  const left = daysBetween(today, end);
  const percent = Math.min(100, (elapsed / total) * 100);
  const range = { start, end, percent };
  if (elapsed === 0) {
    const until = daysBetween(today, start);
    return { ...range, level: 'low', progress: '', outlook: `Empieza en ${days(until)}.` };
  }
  if (left < 0) {
    return {
      ...range,
      level: 'high',
      progress: `Van ${days(elapsed)} de ${total} previstos.`,
      outlook: `Fuera de plazo: ${days(-left)} de retraso.`,
    };
  }
  const near = percent >= 80;
  const rest = left === 0 ? 'termina hoy' : `${left === 1 ? 'falta' : 'faltan'} ${days(left)}`;
  return {
    ...range,
    level: near ? 'medium' : 'low',
    progress: `${elapsed === 1 ? 'Va' : 'Van'} ${elapsed} de ${days(total)}.`,
    outlook: `${near ? 'Queda poco' : 'En tiempo'}: ${rest}.`,
  };
}

export type DayKind = 'past' | 'left' | 'late' | 'none';
export interface CalendarDay {
  date: string;
  number: number;
  kind: DayKind;
  today: boolean;
}

/** Los meses del plazo, y hasta hoy si se pasó. Cada semana empieza donde diga el espacio; `null` es un hueco. */
export function calendar(
  { start, end }: { start: string; end: string },
  today: string | undefined,
  startsOn: WeekStart,
): { month: string; days: (CalendarDay | null)[] }[] {
  const last = today && today > end ? today : end;
  const months = [];
  for (let month = start.slice(0, 7); month <= last.slice(0, 7); month = addMonths(month, 1)) {
    const { from, to } = monthRange(month);
    const cells: (CalendarDay | null)[] = Array.from(
      { length: daysBetween(startOfWeek(from, startsOn), from) },
      () => null,
    );
    for (let date = from; date <= to; date = addDays(date, 1)) {
      cells.push({
        date,
        number: Number(date.slice(8)),
        today: date === today,
        kind:
          date < start || date > last
            ? 'none'
            : date > end
              ? 'late'
              : today && date <= today
                ? 'past'
                : 'left',
      });
    }
    months.push({ month, days: cells });
  }
  return months;
}
