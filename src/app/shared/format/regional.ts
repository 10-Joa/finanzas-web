import { LANGUAGE, texts } from '../i18n/language';

const TEXT = texts({
  es: { detected: 'detectada' },
  en: { detected: 'detected' },
});

/** Opción de una lista desplegable. */
export interface Choice {
  value: string;
  label: string;
}

/** Las de América y las más usadas fuera. Si el espacio usa otra, se añade a la lista. */
const CURRENCIES = (
  'PEN USD EUR ARS BOB BRL CAD CLP COP CRC CUP DOP GTQ HNL MXN NIO PAB PYG UYU VES ' +
  'AUD CHF CNY GBP INR JPY KRW NZD SEK'
).split(' ');

/** `PEN (sol peruano)` */
export function currencyChoices(current: string): Choice[] {
  const names = new Intl.DisplayNames(LANGUAGE, { type: 'currency' });
  return withCurrent(CURRENCIES, current).map((value) => ({
    value,
    label: `${value} (${names.of(value) ?? value})`,
  }));
}

/** La del sistema operativo. En Windows el nombre depende también del país configurado. */
export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Lima, Bogotá y Panamá marcan siempre la misma hora: Windows ni siquiera las distingue. */
export function sameClock(one: string, other: string): boolean {
  const year = new Date().getUTCFullYear();
  // Enero y julio: con uno solo no se vería el horario de verano
  return [0, 6].every((month) => {
    const instant = new Date(Date.UTC(year, month, 1));
    const time = (timeZone: string) =>
      new Intl.DateTimeFormat('es', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(
        instant,
      );
    return time(one) === time(other);
  });
}

/** `America/Lima (detectada)` */
export function timezoneChoices(current: string, detected = deviceTimezone()): Choice[] {
  const all = withCurrent(withCurrent(Intl.supportedValuesOf('timeZone'), detected), current);
  return all.map((value) => ({
    value,
    label: value.replaceAll('_', ' ') + (value === detected ? ` (${TEXT.detected})` : ''),
  }));
}

function withCurrent(values: readonly string[], current: string): readonly string[] {
  return !current || values.includes(current) ? values : [current, ...values];
}
