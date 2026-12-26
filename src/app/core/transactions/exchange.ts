import { WritableSignal, computed, effect, untracked } from '@angular/core';
import { ExchangeRate } from '../../shared/api/models';
import { parseRate, rateText } from '../../shared/format/amounts';
import { suggestedRate } from './entry';

/**
 * El tipo de cambio cuando un monto está en una moneda (`amount`) y la cuenta que lo mueve en otra (`account`). Propone el
 * último guardado mientras no se escriba otro. Se llama al crear el formulario.
 */
export function exchanging<T extends { date: string; exchangeRate: string }>(
  model: WritableSignal<T>,
  rates: readonly ExchangeRate[],
  base: string,
  currencies: () => { amount: string; account: string },
) {
  /** Se pregunta como se dice: soles por un dólar, sea cual sea la que está en dólares. */
  const asked = computed(() => {
    const { amount, account } = currencies();
    // Las dos en dólares: no se cambia nada, pero el movimiento guarda cuánto es en la moneda del espacio
    return account === amount
      ? amount === base
        ? null
        : { from: amount, to: base }
      : amount === base
        ? { from: account, to: amount }
        : { from: amount, to: account };
  });
  const converts = computed(() => currencies().account !== currencies().amount);
  /** Como lo pide el contrato: unidades de la moneda de la cuenta por 1 de la del monto. */
  const rate = computed(() => {
    const exchange = asked();
    if (!exchange || !converts()) {
      return 1;
    }
    const typed = parseRate(model().exchangeRate);
    return !typed
      ? null
      : exchange.from === currencies().amount
        ? typed
        : Number((1 / typed).toFixed(8));
  });
  /** Un monto en la moneda de la cuenta. */
  const inAccount = (amount: number | null) => {
    const by = rate();
    return amount && by ? Math.round(amount * by * 100) / 100 : null;
  };
  let proposed = '';
  effect(() => {
    const exchange = asked();
    const { date } = model();
    const text = exchange ? rateText(suggestedRate(rates, exchange.from, exchange.to, date)) : '';
    untracked(() => {
      const before = proposed;
      proposed = text;
      if (model().exchangeRate === before && before !== text) {
        model.update((value) => ({ ...value, exchangeRate: text }));
      }
    });
  });
  return { asked, converts, rate, inAccount };
}
