import { CategoryReport } from '../../shared/api/models';

const TOP = 6;

/** Las que más gastaron, con su barra respecto a la mayor, y cuánto suman las que no se ven. */
export function topCategories(rows: CategoryReport['rows']) {
  const sorted = rows.toSorted((a, b) => b.amount - a.amount);
  const most = sorted.at(0)?.amount ?? 0;
  const hidden = sorted.slice(TOP);
  return {
    rows: sorted.slice(0, TOP).map(({ name, amount }) => ({
      name,
      amount,
      share: most > 0 ? (amount / most) * 100 : 0,
    })),
    others: hidden.length,
    // En céntimos: sumar decimales da 0.30000000000000004
    rest: hidden.reduce((sum, { amount }) => sum + Math.round(amount * 100), 0) / 100,
  };
}
