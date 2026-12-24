import { Pipe, PipeTransform } from '@angular/core';
import { APP_LOCALE } from './money';

/**
 * Fechas de negocio: `YYYY-MM-DD` o `YYYY-MM`, en el calendario del espacio. No llevan hora ni zona, así que nunca se
 * convierten con `new Date('2026-12-15')` a secas: en Lima eso muestra el día anterior.
 */
export type DateStyle = 'day' | 'weekday' | 'full' | 'month';

const STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  day: { day: 'numeric', month: 'short' },
  weekday: { weekday: 'short', day: 'numeric' },
  full: { day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
};

/** `15 dic` · `Dom 13` · `15 de diciembre de 2026` · `Diciembre 2026`. */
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
        : ['month', 'year'];
  const text = order.map((type) => parts.find((part) => part.type === type)?.value).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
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

/** `{{ transaction.date | businessDate: 'weekday' }}` */
@Pipe({ name: 'businessDate' })
export class BusinessDatePipe implements PipeTransform {
  transform(date: string | null | undefined, style?: DateStyle): string {
    return date ? formatDate(date, style) : '—';
  }
}
