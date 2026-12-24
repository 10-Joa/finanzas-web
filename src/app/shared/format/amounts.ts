import { formatMoney } from './money';

/**
 * Monto escrito por la persona. En Perú la coma separa miles (`1,500.00`), pero mucha gente la usa para los céntimos
 * (`10,50`): solo se toma así si detrás van una o dos cifras. `null` si no se entiende, que nunca es lo mismo que 0.
 */
export function parseAmount(text: string): number | null {
  const clean = text.trim();
  if (/^\d{1,12}([.,]\d{1,2})?$/.test(clean)) {
    return Number(clean.replace(',', '.'));
  }
  return /^\d{1,3}(,\d{3}){1,3}(\.\d{1,2})?$/.test(clean)
    ? Number(clean.replaceAll(',', ''))
    : null;
}

/** El monto para volver a editarlo: `1,500.00`. Sin monto, vacío. */
export function amountText(amount: number | undefined, currency: string): string {
  return amount === undefined ? '' : formatMoney(amount, currency, { symbol: false });
}

/** Tipo de cambio escrito por la persona: hasta 8 decimales, como lo guarda el servidor. `null` si no se entiende o es 0. */
export function parseRate(text: string): number | null {
  const clean = text.trim();
  const rate = /^\d{1,10}([.,]\d{1,8})?$/.test(clean) ? Number(clean.replace(',', '.')) : 0;
  return rate > 0 ? rate : null;
}

/** El tipo de cambio para volver a editarlo, sin ceros de más ni notación científica: `3.74`. */
export function rateText(rate: number | undefined): string {
  return rate === undefined ? '' : rate.toFixed(8).replace(/\.?0+$/, '');
}
