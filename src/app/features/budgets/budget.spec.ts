import { Budget, Category } from '../../shared/api/models';
import { budgetLines, missingFrom, pathOf, spentBy, totalOf, withoutLimit } from './budget';

const category = (id: string, more: Partial<Category> = {}): Category => ({
  ...{ id, name: id, kind: 'EXPENSE', archived: false },
  ...more,
});
const budget = (categoryId: string, limitAmount: number): Budget => ({
  ...{ id: `b-${categoryId}`, month: '2026-12', categoryId, limitAmount },
});
const CATEGORIES = [
  category('Comida'),
  category('Restaurantes', { parentId: 'Comida' }),
  category('Ropa'),
  category('Antigua', { archived: true }),
];
const spent = (rows: Record<string, number>) => new Map(Object.entries(rows));

describe('gasto por categoría', () => {
  it('suma lo pagado con tarjeta y deja fuera el pago de las tarjetas', () => {
    const paid = {
      rows: [
        { categoryId: 'Comida', name: 'Comida', amount: 0.1 },
        { name: 'Pago de tarjetas', amount: 500 },
      ],
    };
    const cards = { rows: [{ categoryId: 'Comida', name: 'Comida', amount: 0.2 }] };
    expect([...spentBy(paid, cards)]).toEqual([['Comida', 0.3]]);
  });
});

describe('límites', () => {
  it('una categoría cuenta también sus subcategorías', () => {
    const [line] = budgetLines(
      [budget('Comida', 500)],
      CATEGORIES,
      spent({ Comida: 100, Restaurantes: 50.5, Ropa: 80 }),
    );
    expect(line).toMatchObject({ spent: 150.5, left: 349.5, level: 'ok', inside: false });
  });

  it('avisa desde el 80 % y solo se pasa por encima del límite', () => {
    const levels = [79.99, 80, 100, 100.01].map(
      (amount) =>
        budgetLines([budget('Ropa', 100)], CATEGORIES, spent({ Ropa: amount })).at(0)?.level,
    );
    expect(levels).toEqual(['ok', 'near', 'near', 'over']);
  });

  it('con límite cero, cualquier gasto se pasa', () => {
    const level = (amount: number) =>
      budgetLines([budget('Ropa', 0)], CATEGORIES, spent({ Ropa: amount })).at(0)?.level;
    expect([level(0), level(0.01)]).toEqual(['ok', 'over']);
  });

  it('primero las que más cerca están, y el total no cuenta dos veces una subcategoría', () => {
    const lines = budgetLines(
      [budget('Comida', 500), budget('Restaurantes', 100), budget('Ropa', 200)],
      CATEGORIES,
      spent({ Comida: 50, Restaurantes: 90, Ropa: 20 }),
    );
    expect(lines.map(({ name, inside }) => [name, inside])).toEqual([
      ['Comida · Restaurantes', true],
      ['Comida', false],
      ['Ropa', false],
    ]);
    expect(totalOf(lines)).toEqual({ limit: 700, spent: 160, left: 540 });
  });

  it('sin límite salen las que ningún límite cuenta, ni el de su categoría', () => {
    const amounts = spent({ Restaurantes: 10, Ropa: 30, Antigua: 40, Devuelta: 0 });
    expect(withoutLimit([budget('Comida', 1)], CATEGORIES, amounts)).toEqual([
      { id: 'Antigua', name: 'Antigua (archivada)', amount: 40, archived: true },
      { id: 'Ropa', name: 'Ropa', amount: 30, archived: false },
    ]);
  });

  it('del mes anterior se copian los que faltan, menos los de categorías archivadas', () => {
    const before = [budget('Comida', 1), budget('Ropa', 2), budget('Antigua', 3)];
    expect(missingFrom(before, [budget('Comida', 9)], CATEGORIES)).toEqual([before[1]]);
  });

  it('una categoría que ya no existe tiene nombre', () => {
    expect(pathOf('otra', CATEGORIES)).toBe('Categoría eliminada');
  });
});
