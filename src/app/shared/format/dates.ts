import { Pipe, PipeTransform } from '@angular/core';
import { WeekStart } from '../api/models';
import { APP_LOCALE } from './money';

/**
 * Fechas de negocio: `YYYY-MM-DD` o `YYYY-MM`, en el calendario del espacio. No llevan hora ni zona, así que nunca se
 * convierten con `new Date('2026-12-15')` a secas: en Lima eso muestra el día anterior.
 */
export type DateStyle = 'day' | 'weekday' | 'full' | 'month' | 'short';

const STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  day: { day: 'numeric', month: 'short' },
  weekday: { weekday: 'short', day: 'numeric' },
  full: { day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  short: { day: 'numeric', month: 'short', year: 'numeric' },
};

/** `15 dic` · `Dom 13` · `15 de diciembre de 2026` · `Diciembre 2026` · `15 dic 2026`. */
export function formatDate(date: string, style: DateStyle = 'day'): string {
  const [year, month, day = 1] = date.split('-').map(Number);
  const parts = new Intl.DateTimeFormat(APP_LOCALE, { ...STYLES[style], timeZone: 'UTC' })
    .formatToParts(new Date(Date.UTC(year, month - 1, day)))
    .map((part) => ({ ...part, value: part.value.replace('.', '') }));
  if (style === 'full') {
    return parts.map((part) => part.value).join('');
  }
  // Los separadores cambian según el navegador («dic. de 2026», «dom, 13»): aquí siempre es un espacio
  const order: Intl.DateTimeFormatPartTypes[] =
    style === 'day'
      ? ['day', 'month']
      : style === 'weekday'
        ? ['weekday', 'day']
        : style === 'short'
          ? ['day', 'month', 'year']
          : ['month', 'year'];
  const text = order.map((type) => parts.find((part) => part.type === type)?.value).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `2026-12` más o menos unos meses. */
export function addMonths(period: string, months: number): string {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** El día de ese mes, o el último si el mes es más corto: el día 31 cae el 28 de febrero. */
export function dayOf(period: string, day: number): string {
  const [year, month] = period.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${period}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

/** Primer y último día de `2026-12`. */
export function monthRange(period: string): { from: string; to: string } {
  return { from: `${period}-01`, to: addDays(`${addMonths(period, 1)}-01`, -1) };
}

/** El primer día de la semana de esa fecha, según con qué día empieza en el espacio. */
export function startOfWeek(date: string, startsOn: WeekStart): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -(startsOn === 'SUNDAY' ? weekday : (weekday + 6) % 7));
}

/** `7 – 13 dic` · `28 dic – 3 ene`. */
export function formatWeek(start: string): string {
  const end = addDays(start, 6);
  const from = formatDate(start);
  return `${start.slice(0, 7) === end.slice(0, 7) ? from.split(' ')[0] : from} – ${formatDate(end)}`;
}

/** Una fecha `YYYY-MM-DD` o un mes `YYYY-MM` que existe. Lo que viene en la dirección lo puede escribir cualquiera. */
export function isDate(text: string | undefined, kind: 'day' | 'month' = 'day'): text is string {
  if (!text || !(kind === 'day' ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}$/).test(text)) {
    return false;
  }
  const date = new Date(`${kind === 'day' ? text : `${text}-01`}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** «Hoy» en la zona horaria del espacio, que puede no ser la del dispositivo. */
export function todayIn(timezone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

/** Un instante del servidor (`2026-12-22T19:30:00Z`) en la hora de este dispositivo: `22 dic, 14:30`. */
export function formatInstant(instant: string, { time = true } = {}): string {
  const moment = new Date(instant);
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const day = formatDate(todayIn(timeZone, moment));
  if (!time) {
    return day;
  }
  return `${day}, ${formatTime(instant)}`;
}

/** La hora de un instante del servidor en este dispositivo: `14:30`. */
export function formatTime(instant: string): string {
  const moment = new Date(instant);
  return `${moment.getHours()}:${String(moment.getMinutes()).padStart(2, '0')}`;
}

const inUnits = (amount: number, one: string, many: string) =>
  `Vence en ${amount} ${amount === 1 ? one : many}`;

/** Lo que falta: `Vence en 6 días, el 30 dic` · `5 horas` · `10 minutos` · `45 segundos` · `Ya venció`. */
export function formatExpiry(instant: string, now: number): string {
  const left = new Date(instant).getTime() - now;
  if (left <= 0) {
    return 'Ya venció';
  }
  if (left < 60_000) {
    return inUnits(Math.ceil(left / 1000), 'segundo', 'segundos');
  }
  // Hacia abajo: es mejor que sobre tiempo a que falte
  if (left < 3_600_000) {
    return inUnits(Math.floor(left / 60_000), 'minuto', 'minutos');
  }
  const hours = Math.floor(left / 3_600_000);
  return hours < 24
    ? inUnits(hours, 'hora', 'horas')
    : `${inUnits(Math.floor(hours / 24), 'día', 'días')}, el ${formatInstant(instant, { time: false })}`;
}

/** `{{ transaction.date | businessDate: 'weekday' }}` */
@Pipe({ name: 'businessDate' })
export class BusinessDatePipe implements PipeTransform {
  transform(date: string | null | undefined, style?: DateStyle): string {
    return date ? formatDate(date, style) : '—';
  }
}
