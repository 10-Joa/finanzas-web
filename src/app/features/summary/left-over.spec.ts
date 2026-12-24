import { leftOver } from './left-over';

describe('lo que queda en total', () => {
  it('el 100 % es lo que queda más lo gastado', () => {
    expect(leftOver(3580, 440)).toEqual({ had: 4020, left: 89.1, spent: 10.9, level: 'low' });
    expect(leftOver(500, 0)).toEqual({ had: 500, left: 100, spent: 0, level: 'low' });
    expect(leftOver(0.1, 0.2)?.had).toBe(0.3);
  });

  it('un gasto más no cambia el 100 %', () => {
    expect(leftOver(3580 - 100, 440 + 100)?.had).toBe(4020);
  });

  it('sin dinero, o en negativo, queda 0', () => {
    expect(leftOver(0, 80)).toMatchObject({ left: 0, spent: 100, level: 'high' });
    expect(leftOver(-20, 80)).toMatchObject({ left: 0, spent: 100 });
  });

  it('avisa al gastar la mitad, y otra vez al gastar el 80 %', () => {
    const level = (spent: number) => leftOver(100 - spent, spent)?.level;
    expect([49, 50, 79, 80].map(level)).toEqual(['low', 'medium', 'medium', 'high']);
  });

  it('sin dinero ni gastos no hay porcentaje', () => {
    expect(leftOver(0, 0)).toBeUndefined();
  });
});
