import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { setRate } from '../../shared/api/functions';
import { ExchangeRate, ExchangeRateInput } from '../../shared/api/models';
import { ApiError } from '../http/api-error';
import { suggestedRate } from './entry';

/**
 * El servidor no guarda aparte el tipo de cambio de un movimiento: con esto se propone el último que se escribió. Se llama
 * **después** de guardar, y el tipo va también en lo que se guarda: si esto falla, solo se pierde la propuesta.
 */
export async function rememberRate(
  api: Api,
  rates: readonly ExchangeRate[],
  { fromCurrency, toCurrency, date, rate }: ExchangeRateInput,
  today: string,
): Promise<void> {
  if (date > today || rate === suggestedRate(rates, fromCurrency, toCurrency, date)) {
    return;
  }
  try {
    const body = { fromCurrency, toCurrency, date, rate };
    await firstValueFrom(api.invoke(setRate, { body }));
  } catch (error) {
    // El movimiento ya está guardado: esto solo ayuda al siguiente
    if (!(error instanceof ApiError)) throw error;
  }
}
