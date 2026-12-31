import { texts } from '../i18n/language';

const TEXT = texts({
  es: { PEN: 'soles', USD: 'dólares', EUR: 'euros' },
  en: { PEN: 'soles', USD: 'dollars', EUR: 'euros' },
});

/** Cómo se dice una moneda dentro de una frase: `soles`, `dólares`. De las demás, su código. */
export const currencyWord = (currency: string): string =>
  currency in TEXT ? TEXT[currency as keyof typeof TEXT] : currency;

/** La otra moneda en la que una tarjeta acepta compras: dólares, o la del espacio si la tarjeta es en dólares. */
export function otherCurrency(currency: string, base: string | undefined): string | undefined {
  const other = currency === 'USD' ? base : 'USD';
  return other === currency ? undefined : other;
}
