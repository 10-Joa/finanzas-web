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
