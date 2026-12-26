import { Contribution, ExchangeRate } from '../../shared/api/models';
import { monthRange } from '../../shared/format/dates';
import { suggestedRate } from '../transactions/entry';

/** Lo aportado menos lo retirado en un mes (`2026-12`). */
export function savedIn(contributions: readonly Contribution[], month: string): number {
  return (
    contributions
      .filter(({ date }) => date.startsWith(month))
      // En céntimos: sumar decimales deja restos
      .reduce((sum, { amount }) => sum + Math.round(amount * 100), 0) / 100
  );
}

/** Lo ahorrado ese mes en todas las metas, en la moneda del espacio. `missing`: las que no se pueden convertir. */
export function savedInAll(
  goals: readonly { currency: string; contributions: readonly Contribution[] }[],
  month: string,
  rates: readonly ExchangeRate[],
  base: string,
): { amount: number; missing: string[] } {
  const missing = new Set<string>();
  let cents = 0;
  for (const { currency, contributions } of goals) {
    const saved = savedIn(contributions, month);
    const rate = currency === base ? 1 : suggestedRate(rates, currency, base, monthRange(month).to);
    if (saved !== 0 && rate === undefined) {
      missing.add(currency);
    }
    cents += Math.round(saved * (rate ?? 0) * 100);
  }
  return { amount: cents / 100, missing: [...missing] };
}
