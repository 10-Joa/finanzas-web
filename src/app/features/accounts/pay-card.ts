import { CardMonth } from '../../shared/api/models';

const cents = (amount: number) => Math.round(amount * 100);

/** El último periodo cerrado, si se anotó lo que cobra el banco por todo y aún no se pagó entero. */
export function owedStatement(months: readonly CardMonth[], today: string): CardMonth | undefined {
  const closed = months.find(({ closingDate }) => closingDate < today);
  return closed?.totalAmount && cents(closed.paid) < cents(closed.totalAmount) ? closed : undefined;
}

/** Qué se propone pagar, cada deuda en su moneda y lo que cuesta la segunda en la de la tarjeta. */
export interface Proposal {
  amount: number;
  extraAmount: number;
  extraCost?: number;
}

/**
 * Con lo que cobra el banco, el total es el suyo: lo que no son los dólares al tipo de cambio va en la primera deuda. Sin él,
 * lo que se debe hoy.
 */
export function proposal(
  debts: { debt: number; extraDebt: number },
  rate: number | undefined,
  statement?: CardMonth,
): Proposal {
  const extraAmount = statement?.extraAmount ?? debts.extraDebt;
  const cost = rate && extraAmount ? cents(extraAmount * rate) / 100 : undefined;
  const total = statement?.totalAmount;
  if (!total) {
    return { amount: debts.debt, extraAmount, extraCost: cost };
  }
  if (!extraAmount) {
    return { amount: total, extraAmount: 0 };
  }
  const own = statement.statementAmount ?? debts.debt;
  const left = cost === undefined ? own : (cents(total) - cents(cost)) / 100;
  // Si al tipo de cambio guardado no alcanza, el banco usó uno menor
  const amount = Math.min(Math.max(left, own), total);
  return { amount, extraAmount, extraCost: (cents(total) - cents(amount)) / 100 || undefined };
}

/** Lo que se paga de más sobre la deuda: intereses y comisiones, que el banco suma al cobrar. */
export const overDebt = (amount: number, debt: number): number =>
  Math.max(0, (cents(amount) - cents(debt)) / 100);
