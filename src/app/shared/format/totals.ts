import { Value, texts } from '../i18n/language';
import { formatMoney } from './money';

const TEXT = texts({
  es: { and: (amount: Value) => `y ${amount}` },
  en: { and: (amount: Value) => `and ${amount}` },
});

export interface Amount {
  amount: number;
  currency: string;
}

/** Suma por moneda. La del espacio va aparte: no se mezclan soles con dólares. */
export function totals(items: readonly Amount[], base: string): { total: number; others: string } {
  const cents = new Map<string, number>();
  for (const { amount, currency } of items) {
    // En céntimos: sumar decimales da 0.30000000000000004
    cents.set(currency, (cents.get(currency) ?? 0) + Math.round(amount * 100));
  }
  return {
    total: (cents.get(base) ?? 0) / 100,
    others: [...cents]
      .filter(([currency, sum]) => currency !== base && sum !== 0)
      .map(([currency, sum]) => TEXT.and(formatMoney(sum / 100, currency)))
      .join(' '),
  };
}
