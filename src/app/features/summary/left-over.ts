import { Level } from '../../shared/ui/figures';

export interface LeftOver {
  /** El 100 %: lo que hay hoy más lo que ya salió este mes. Un gasto no lo cambia; un ingreso lo sube. */
  had: number;
  /** Porcentajes; siempre suman 100. */
  left: number;
  spent: number;
  level: Level;
}

/**
 * De lo que había para gastar este mes, qué parte queda y qué parte se gastó. Cuenta también lo que venía de meses
 * anteriores. Sin dinero ni gastos no hay nada que repartir.
 */
export function leftOver(total: number, expense: number): LeftOver | undefined {
  if (total <= 0 && expense <= 0) {
    return undefined;
  }
  const had = Number((total + expense).toFixed(2));
  // En negativo ya no queda nada
  const left = total <= 0 ? 0 : Number(((total / had) * 100).toFixed(1));
  const spent = Number((100 - left).toFixed(1));
  return { had, left, spent, level: spent < 50 ? 'low' : spent < 80 ? 'medium' : 'high' };
}
