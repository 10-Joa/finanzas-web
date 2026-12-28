import { Pipe, PipeTransform } from '@angular/core';

/** Formato de números de toda la app (`S/ 4,200.00`), igual en los dos idiomas (ADR 0025). La moneda no sale de aquí: es la de la cuenta o la del espacio. */
export const APP_LOCALE = 'es-PE';

export interface MoneyOptions {
  /** `false`: sin céntimos, para cifras grandes (`S/ 4,200`). */
  cents?: boolean;
  /** `true`: también con «+» en los positivos (`+100.00`). */
  signed?: boolean;
  /** `false`: solo el número, donde la moneda ya se ve en otra parte (`1,300.00`). */
  symbol?: boolean;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** `S/ 4,200.00`, con el símbolo de la moneda indicada (ISO 4217). */
export function formatMoney(
  amount: number,
  currency: string,
  { cents = true, signed = false, symbol = true }: MoneyOptions = {},
): string {
  const key = `${currency}|${cents}|${signed}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(APP_LOCALE, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      signDisplay: signed ? 'exceptZero' : 'negative',
      ...(cents ? {} : { maximumFractionDigits: 0 }),
    });
    formatters.set(key, formatter);
  }
  return formatter
    .formatToParts(amount)
    .filter((part) => symbol || (part.type !== 'currency' && part.type !== 'literal'))
    .map((part) => (part.type === 'minusSign' ? '−' : part.value))
    .join('');
}

/** Si se escribe con céntimos. En pesos chilenos o yenes no los hay, y al mostrarlo se perderían. */
export function hasCents(currency: string): boolean {
  const { maximumFractionDigits } = new Intl.NumberFormat(APP_LOCALE, {
    style: 'currency',
    currency,
  }).resolvedOptions();
  return maximumFractionDigits !== 0;
}

/** `{{ amount | money: account.currency }}`. Sin monto (el API lo omite) muestra «—», nunca 0. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(
    amount: number | null | undefined,
    currency: string | null | undefined,
    options?: MoneyOptions,
  ): string {
    return amount == null || !currency ? '—' : formatMoney(amount, currency, options);
  }
}
