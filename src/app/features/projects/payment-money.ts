import { WritableSignal, computed, effect, untracked } from '@angular/core';
import { Catalog } from '../../core/transactions/catalog';
import { suggestedRate } from '../../core/transactions/entry';
import { parseAmount, parseRate, rateText } from '../../shared/format/amounts';

/** Lo que tienen en común los dos formularios que pagan un proyecto. */
interface Paying {
  accountId: string;
  amount: string;
  exchangeRate: string;
}

/** Las cuentas con las que se puede pagar, primero las de la moneda del espacio que no son tarjeta. */
export function payingAccounts({ accounts }: Pick<Catalog, 'accounts'>, base: string) {
  const rank = ({ type, currency }: { type: string; currency: string }) =>
    (currency === base ? 0 : 2) + (type === 'CREDIT_CARD' ? 1 : 0);
  return accounts.filter(({ archived }) => !archived).sort((a, b) => rank(a) - rank(b));
}

/**
 * La moneda de la cuenta elegida y su tipo de cambio, que propone el último guardado mientras no se escriba otro. Se llama al
 * crear el formulario.
 */
export function payingMoney<T extends Paying>(
  model: WritableSignal<T>,
  { accounts, rates }: Pick<Catalog, 'accounts' | 'rates'>,
  base: string,
  date: () => string,
) {
  const currency = computed(
    () => accounts.find(({ id }) => id === model().accountId)?.currency ?? base,
  );
  const asksRate = computed(() => currency() !== base);
  /** En la moneda del espacio, que es la del presupuesto. */
  const inBase = computed(() => {
    const amount = parseAmount(model().amount);
    const rate = asksRate() ? parseRate(model().exchangeRate) : 1;
    return amount && rate ? Math.round(amount * rate * 100) / 100 : null;
  });
  let proposed = '';
  effect(() => {
    const text = asksRate() ? rateText(suggestedRate(rates, currency(), base, date())) : '';
    untracked(() => {
      const before = proposed;
      proposed = text;
      if (before !== text && model().exchangeRate === before) {
        model.update((value) => ({ ...value, exchangeRate: text }));
      }
    });
  });
  return { currency, asksRate, inBase };
}
