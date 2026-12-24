import { topCategories } from './top-categories';

describe('gastos por categoría', () => {
  it('muestra las 6 mayores y dice cuánto suman las demás', () => {
    const top = topCategories(
      [5, 80, 0.1, 40, 30, 20, 10, 0.2].map((amount) => ({ name: 'x', amount })),
    );
    expect(top.rows.map(({ amount }) => amount)).toEqual([80, 40, 30, 20, 10, 5]);
    expect(top.rows[1].share).toBe(50);
    expect(top.others).toBe(2);
    expect(top.rest).toBe(0.3);
  });

  it('sin gastos no hay filas', () => {
    expect(topCategories([])).toEqual({ rows: [], others: 0, rest: 0 });
  });
});
