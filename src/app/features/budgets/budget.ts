import { Budget, Category, CategoryReport } from '../../shared/api/models';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    deletedCategory: 'Categoría eliminada',
    archived: (name: Value) => `${name} (archivada)`,
  },
  en: {
    deletedCategory: 'Deleted category',
    archived: (name: Value) => `${name} (archived)`,
  },
});

/** Desde qué porcentaje se avisa de que queda poco. */
const NEAR = 80;

/** En céntimos: sumar decimales deja restos. */
const cents = (amount: number) => Math.round(amount * 100);

export interface BudgetLine {
  budget: Budget;
  name: string;
  spent: number;
  /** Negativo si se pasó. */
  left: number;
  percent: number;
  level: 'ok' | 'near' | 'over';
  /** Va dentro de otra categoría que también tiene límite: ya está contada en ella. */
  inside: boolean;
}

/**
 * Lo gastado en cada categoría, sumando los reportes que se le den: con «al pagar», las compras con tarjeta vienen aparte.
 * El pago de tarjetas no tiene categoría y no entra: lo que se compró con ellas ya está.
 */
export function spentBy(...reports: readonly CategoryReport[]): Map<string, number> {
  const spent = new Map<string, number>();
  for (const { categoryId, amount } of reports.flatMap(({ rows }) => rows)) {
    if (categoryId) {
      spent.set(categoryId, (cents(spent.get(categoryId) ?? 0) + cents(amount)) / 100);
    }
  }
  return spent;
}

/** `Comida · Restaurantes`: el nombre con su categoría delante. */
export function pathOf(id: string, categories: readonly Category[]): string {
  const own = categories.find((one) => one.id === id);
  const parent = categories.find((one) => one.id === own?.parentId);
  const name = parent ? `${parent.name} · ${own?.name}` : (own?.name ?? TEXT.deletedCategory);
  return own?.archived ? TEXT.archived(name) : name;
}

/** Cada límite con lo gastado en su categoría y en sus subcategorías. Primero las que más cerca están de su límite. */
export function budgetLines(
  budgets: readonly Budget[],
  categories: readonly Category[],
  spent: ReadonlyMap<string, number>,
): BudgetLine[] {
  const limited = new Set(budgets.map(({ categoryId }) => categoryId));
  return budgets
    .map((budget) => {
      const own = categories.find(({ id }) => id === budget.categoryId);
      const family = categories.filter(({ parentId }) => parentId === budget.categoryId);
      const total = [budget.categoryId, ...family.map(({ id }) => id)].reduce(
        (sum, id) => sum + cents(spent.get(id) ?? 0),
        0,
      );
      const limit = cents(budget.limitAmount);
      const percent = limit > 0 ? (total / limit) * 100 : total > 0 ? Infinity : 0;
      return {
        budget,
        name: pathOf(budget.categoryId, categories),
        spent: total / 100,
        left: (limit - total) / 100,
        percent,
        level: total > limit ? 'over' : percent >= NEAR ? 'near' : 'ok',
        inside: !!own?.parentId && limited.has(own.parentId),
      } satisfies BudgetLine;
    })
    .toSorted((a, b) => b.percent - a.percent || a.name.localeCompare(b.name, 'es'));
}

/** El total de los límites. Una subcategoría cuya categoría también tiene límite no se suma dos veces. */
export function totalOf(lines: readonly BudgetLine[]) {
  const own = lines.filter(({ inside }) => !inside);
  const limit = own.reduce((sum, { budget }) => sum + cents(budget.limitAmount), 0);
  const spent = own.reduce((sum, line) => sum + cents(line.spent), 0);
  return { limit: limit / 100, spent: spent / 100, left: (limit - spent) / 100 };
}

/** En qué se gastó sin que ningún límite lo cuente. De más a menos. */
export function withoutLimit(
  budgets: readonly Budget[],
  categories: readonly Category[],
  spent: ReadonlyMap<string, number>,
): { id: string; name: string; amount: number; archived: boolean }[] {
  const limited = new Set(budgets.map(({ categoryId }) => categoryId));
  return [...spent]
    .map(([id, amount]) => ({ id, amount, own: categories.find((one) => one.id === id) }))
    .filter(
      ({ id, amount, own }) =>
        amount > 0 && !limited.has(id) && !(own?.parentId && limited.has(own.parentId)),
    )
    .map(({ id, amount, own }) => ({
      ...{ id, amount, name: pathOf(id, categories) },
      archived: own?.archived ?? true,
    }))
    .toSorted((a, b) => b.amount - a.amount);
}

/** Los límites de otro mes que este aún no tiene. Una categoría archivada ya no admite límites nuevos. */
export function missingFrom(
  before: readonly Budget[],
  now: readonly Budget[],
  categories: readonly Category[],
): Budget[] {
  return before.filter(
    ({ categoryId }) =>
      !now.some((one) => one.categoryId === categoryId) &&
      categories.some(({ id, archived }) => id === categoryId && !archived),
  );
}
