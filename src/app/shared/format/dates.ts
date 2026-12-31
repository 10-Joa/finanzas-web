import { Pipe, PipeTransform } from '@angular/core';
import { RecurringRule, WeekStart } from '../api/models';
import { LANGUAGE, Value, texts } from '../i18n/language';

const TEXT = texts({
  es: {
    expired: 'Ya venció',
    expiresIn: (left: Value) => `Vence en ${left}`,
    expiresOn: (left: Value, date: Value) => `Vence en ${left}, el ${date}`,
    seconds: ['segundo', 'segundos'],
    minutes: ['minuto', 'minutos'],
    hours: ['hora', 'horas'],
    days: ['día', 'días'],
  },
  en: {
    expired: 'Expired',
    expiresIn: (left: Value) => `Expires in ${left}`,
    expiresOn: (left: Value, date: Value) => `Expires in ${left}, on ${date}`,
    seconds: ['second', 'seconds'],
    minutes: ['minute', 'minutes'],
    hours: ['hour', 'hours'],
    days: ['day', 'days'],
  },
});
const ENGLISH = LANGUAGE === 'en';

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

/**
 * `15 dic` · `Dom 13` · `15 de diciembre de 2026` · `Diciembre 2026` · `15 dic 2026`. En inglés, `Dec 15` · `Sun 13` ·
 * `December 15, 2026` · `December 2026` · `Dec 15, 2026`.
 */
export function formatDate(date: string, style: DateStyle = 'day'): string {
  const [year, month, day = 1] = date.split('-').map(Number);
  const parts = new Intl.DateTimeFormat(ENGLISH ? 'en-US' : 'es-PE', {
    ...STYLES[style],
    timeZone: 'UTC',
  })
    .formatToParts(new Date(Date.UTC(year, month - 1, day)))
    .map((part) => ({ ...part, value: part.value.replace('.', '') }));
  if (style === 'full' || (ENGLISH && style !== 'weekday')) {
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

/** `Diciembre`, sin el año. */
export const monthName = (date: string): string => formatDate(date, 'month').split(' ')[0];

/** Un mes dentro de una frase: en español va en minúscula; en inglés, con mayúscula siempre. */
export const inSentence = (month: string): string => (ENGLISH ? month : month.toLowerCase());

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

export type Weekday = NonNullable<RecurringRule['dayOfWeek']>;
export const WEEKDAYS: readonly Weekday[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

/** `Lunes`. En inglés, `Monday`. */
export function weekdayName(day: Weekday): string {
  // El 5 de enero de 2026 fue lunes
  const date = new Date(Date.UTC(2026, 0, 5 + WEEKDAYS.indexOf(day)));
  const name = new Intl.DateTimeFormat(ENGLISH ? 'en-US' : 'es-PE', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(date);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export const weekdayOf = (date: string): Weekday =>
  WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];

/** `7 – 13 dic` · `28 dic – 3 ene`. En inglés, `Dec 7 – 13` · `Dec 28 – Jan 3`. */
export const formatWeek = (start: string): string => formatDays(start, addDays(start, 6));

/** Unos días seguidos: el mes se escribe una sola vez si es el mismo. */
export function formatDays(start: string, end: string): string {
  const from = formatDate(start);
  if (start === end) {
    return from;
  }
  if (start.slice(0, 7) !== end.slice(0, 7)) {
    return `${from} – ${formatDate(end)}`;
  }
  return ENGLISH
    ? `${from} – ${Number(end.slice(8))}`
    : `${Number(start.slice(8))} – ${formatDate(end)}`;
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

const inUnits = (amount: number, [one, many]: [string, string]) =>
  `${amount} ${amount === 1 ? one : many}`;

/**
 * Lo que falta: `Vence en 6 días, el 30 dic` · `5 horas` · `10 minutos` · `45 segundos` · `Ya venció`. Con `inside`, para
 * seguir una frase: empieza en minúscula.
 */
export function formatExpiry(instant: string, now: number, { inside = false } = {}): string {
  const text = expiry(instant, now);
  return inside ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

function expiry(instant: string, now: number): string {
  const left = new Date(instant).getTime() - now;
  if (left <= 0) {
    return TEXT.expired;
  }
  if (left < 60_000) {
    return TEXT.expiresIn(inUnits(Math.ceil(left / 1000), TEXT.seconds));
  }
  // Hacia abajo: es mejor que sobre tiempo a que falte
  if (left < 3_600_000) {
    return TEXT.expiresIn(inUnits(Math.floor(left / 60_000), TEXT.minutes));
  }
  const hours = Math.floor(left / 3_600_000);
  return hours < 24
    ? TEXT.expiresIn(inUnits(hours, TEXT.hours))
    : TEXT.expiresOn(
        inUnits(Math.floor(hours / 24), TEXT.days),
        formatInstant(instant, { time: false }),
      );
}

/** `{{ transaction.date | businessDate: 'weekday' }}` */
@Pipe({ name: 'businessDate' })
export class BusinessDatePipe implements PipeTransform {
  transform(date: string | null | undefined, style?: DateStyle): string {
    return date ? formatDate(date, style) : '—';
  }
}
