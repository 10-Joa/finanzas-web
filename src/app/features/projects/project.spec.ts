import { ProjectStatus, ProjectSummary, Transaction } from '../../shared/api/models';
import {
  byMonth,
  costOf,
  costParts,
  inOrder,
  isBehind,
  itemsBudget,
  itemsOf,
  itemsPaid,
  matches,
  numbered,
  paidOutside,
  paidPercent,
  paymentsOf,
  pending,
  period,
  plannedSum,
  splitPayments,
  statusAfter,
  statusOf,
} from './project';

const item = (id: string, paid: number, budgetAmount?: number) => ({
  item: { id, name: id, sortOrder: 0, budgetAmount },
  paid,
  status: 'PENDING' as const,
});
const summary = (more: Partial<ProjectSummary> = {}): ProjectSummary => ({
  project: { id: 'p', name: 'Casa', status: 'IN_PROGRESS' },
  paid: 0,
  areas: [],
  unassignedItems: [],
  plannedPayments: [],
  ...more,
});

describe('trabajos', () => {
  it('reúne los de las áreas y los sueltos', () => {
    const area = { id: 'a', name: 'Cocina', sortOrder: 0 };
    const all = itemsOf(
      summary({
        areas: [{ area, paid: 0, items: [item('x', 0)] }],
        unassignedItems: [item('y', 0)],
      }),
    );
    expect(all.map(({ item, area }) => [item.id, area])).toEqual([
      ['x', 'Cocina'],
      ['y', undefined],
    ]);
  });

  it('el estado tras un pago es el del servidor', () => {
    expect(statusAfter(item('x', 1000, 2000), 500)).toEqual({ status: 'PARTIAL', paid: 1500 });
    expect(statusAfter(item('x', 0.1, 0.3), 0.2)).toEqual({ status: 'PAID', paid: 0.3 });
    // Sin redondear, estos decimales no suman lo mismo que el presupuesto
    expect(statusAfter(item('x', 0.01, 0.07), 0.06)).toEqual({ status: 'PAID', paid: 0.07 });
    expect(statusAfter(item('x', 0, 100), 100.01).status).toBe('OVER_BUDGET');
    expect(statusAfter(item('x', 0), 5).status).toBe('PAID');
    expect(statusAfter(item('x', 0, 100), 0).status).toBe('PENDING');
  });

  it('suma sus presupuestos, sin el que se está editando', () => {
    const unassignedItems = [item('x', 0, 0.1), item('y', 0, 0.2), item('z', 0)];
    expect(itemsBudget(summary({ unassignedItems }))).toBe(0.3);
    expect(itemsBudget(summary({ unassignedItems }), 'y')).toBe(0.1);
  });

  // El caso real: Pintura y Baño pagados de más, y 1,000 pagados sin trabajo
  const home = summary({
    paid: 2000,
    unassignedItems: [item('paint', 500, 400), item('bath', 500, 400), item('tv', 0, 80)],
    plannedPayments: [
      { amount: 2, amountBase: 7.5, projectItemId: 'bath' } as Transaction,
      { amount: 6.25 } as Transaction,
    ],
  });

  it('el costo es lo pagado, lo programado y lo que les falta', () => {
    expect(costOf(home)).toEqual({ paid: 2000, planned: 13.75, missing: 80, total: 2093.75 });
    expect(costOf(home, { amount: 0.1 }).total).toBe(2093.85);
    expect(paymentsOf(home, 'bath')).toBe(507.5);
    expect(paymentsOf(home, 'otro')).toBe(0);
  });

  it('al editar, cualquier cambio del monto se nota, aunque haya pagos sin trabajo', () => {
    const edit = (amount: number) => costOf(home, { itemId: 'tv', amount }).total;
    expect([80, 81, 1000, 10000, 40].map(edit)).toEqual([
      2093.75, 2094.75, 3013.75, 12013.75, 2053.75,
    ]);
    // De uno con pagos, solo lo que falte
    expect(costOf(home, { itemId: 'bath', amount: 600 }).missing).toBe(172.5);
  });

  it('dice de qué se compone, sin lo que es cero', () => {
    const money = (value: number) => `S/ ${value}`;
    expect(costParts(costOf(home), money)).toBe(
      'Son S/ 2000 pagados, S/ 13.75 programados y S/ 80 que faltan de tus trabajos.',
    );
    expect(costParts({ paid: 0, planned: 5, missing: 1, total: 6 }, money)).toBe(
      'Son S/ 5 programados y S/ 1 que faltan de tus trabajos.',
    );
    expect(costParts({ paid: 0, planned: 0, missing: 1, total: 1 }, money)).toBe('');
  });

  it('separa lo pagado sin trabajo, sin restos de decimales', () => {
    const unassignedItems = [item('x', 0.1), item('y', 0.2)];
    expect(paidOutside(summary({ paid: 0.3, unassignedItems }))).toBe(0);
    expect(paidOutside(summary({ paid: 10.3, unassignedItems }))).toBe(10);
  });
});

it('el porcentaje pagado puede pasar de 100, y sin presupuesto no hay', () => {
  expect(paidPercent(7000, 15000)).toBe(46.7);
  expect(paidPercent(150, 100)).toBe(150);
  expect(paidPercent(150, undefined)).toBeUndefined();
  expect(paidPercent(150, 0)).toBeUndefined();
});

describe('estado', () => {
  const of = (status: ProjectStatus, more: Partial<ProjectSummary> = {}) =>
    statusOf(summary({ ...more, project: { id: 'p', name: 'Casa', status } }));
  const planned = [{ amount: 50 } as Transaction];

  it('avanza solo con los trabajos y los pagos', () => {
    // El presupuesto no basta: puede ser el de una idea
    expect(of('IDEA', { budget: 100 })).toBe('IDEA');
    expect(of('IDEA', { unassignedItems: [item('x', 0)] })).toBe('PLANNED');
    expect(of('PLANNED', { plannedPayments: planned })).toBe('IN_PROGRESS');
    expect(of('PLANNED', { budget: 100, paid: 0.1 })).toBe('IN_PROGRESS');
    expect(of('IDEA', { budget: 100, paid: 100 })).toBe('DONE');
    expect(of('IDEA', { budget: 100, paid: 120 })).toBe('DONE');
  });

  it('termina con el último pago del último trabajo', () => {
    const works = (...unassignedItems: ReturnType<typeof item>[]) => ({ unassignedItems });
    const [a, b] = [item('a', 60, 60), item('b', 40, 40)];
    expect(of('IDEA', { budget: 100, paid: 100, ...works(a, b) })).toBe('DONE');
    expect(of('IDEA', { budget: 100, paid: 100, ...works(a, b), plannedPayments: planned })).toBe(
      'IN_PROGRESS',
    );
    // Uno pagado de más no cubre lo que falta de otro
    expect(
      of('IDEA', { budget: 100, paid: 100, ...works(item('a', 100, 60), item('b', 0, 40)) }),
    ).toBe('IN_PROGRESS');
    // Lo pagado al proyecto en general, sí
    expect(of('IDEA', { budget: 100, paid: 100, ...works(a, item('b', 0, 40)) })).toBe('DONE');
    // Los trabajos suman más que el presupuesto
    expect(of('IDEA', { budget: 100, paid: 100, ...works(item('a', 100, 300)) })).toBe(
      'IN_PROGRESS',
    );
    // Uno sin costo y sin pagos: no se sabe cuánto falta
    expect(of('IDEA', { budget: 100, paid: 100, ...works(a, b, item('c', 0)) })).toBe(
      'IN_PROGRESS',
    );
  });

  it('si sobra presupuesto no termina solo, aunque estén pagados los trabajos', () => {
    const more = { budget: 1500, paid: 400, unassignedItems: [item('a', 400, 400)] };
    expect(itemsPaid(summary(more))).toBe(true);
    expect(of('IDEA', more)).toBe('IN_PROGRESS');
    expect(of('DONE', more)).toBe('DONE');
    expect(itemsPaid(summary())).toBe(false);
  });

  it('a mano se adelanta, y aun así termina solo al pagarlo todo', () => {
    expect(of('IN_PROGRESS')).toBe('IN_PROGRESS');
    expect(of('IN_PROGRESS', { budget: 100, paid: 100 })).toBe('DONE');
    expect(of('CANCELLED', { budget: 100, paid: 100 })).toBe('CANCELLED');
  });

  it('dice cuáles ya quedaron atrás', () => {
    const behind = (['IDEA', 'PLANNED', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const).filter(
      (one) => isBehind(one, summary({ paid: 10 })),
    );
    expect(behind).toEqual(['IDEA', 'PLANNED']);
  });
});

it('el más nuevo primero; los terminados bajan y los cancelados van al final', () => {
  const all = (['CANCELLED', 'DONE', 'IN_PROGRESS', 'DONE', 'IDEA'] as const).map((status, id) => ({
    id,
    status,
  }));
  expect(inOrder(all).map(({ id }) => id)).toEqual([4, 2, 3, 1, 0]);
});

it('busca sin tildes ni mayúsculas, en el nombre, el lugar y el responsable', () => {
  const project = { id: 'p', name: 'Baño nuevo', status: 'IDEA' as const, responsible: 'José' };
  expect(matches(project, 'bano')).toBe(true);
  expect(matches(project, ' JOSE nuevo ')).toBe(true);
  expect(matches(project, 'cocina')).toBe(false);
  expect(matches(project, '')).toBe(true);
  expect(matches({ ...project, location: 'Barranca' }, 'barr')).toBe(true);
});

it('numera los pagos de cada trabajo por fecha', () => {
  const pay = (id: string, date: string, projectItemId?: string, type = 'EXPENSE') =>
    ({ id, date, projectItemId, type, createdAt: '' }) as Transaction;
  const names = numbered([
    pay('c', '2026-12-05', 'x'),
    pay('a', '2026-11-23', 'x'),
    pay('b', '2026-11-30', 'x'),
    pay('solo', '2026-11-30', 'y'),
    pay('suelto', '2026-11-30'),
    pay('devolución', '2026-11-01', 'x', 'INCOME'),
  ]);
  expect([...names]).toEqual([
    ['a', 'Pago 1 de 3'],
    ['b', 'Pago 2 de 3'],
    ['c', 'Pago 3 de 3'],
  ]);
});

it('suma lo programado en la moneda del espacio', () => {
  const plannedPayments = [{ amount: 0.1 }, { amount: 5, amountBase: 0.2 }] as Transaction[];
  expect(plannedSum(summary({ plannedPayments }))).toBe(0.3);
});

it('lo que falta es lo programado más lo que no tiene fecha', () => {
  const of = (remaining: number | undefined, amount: number) =>
    pending(summary({ remaining, plannedPayments: amount ? [{ amount } as Transaction] : [] }));
  expect(of(7300, 500)).toEqual({ total: 7300, planned: 500, free: 6800, excess: 0 });
  expect(of(0.3, 0.1)).toEqual({ total: 0.3, planned: 0.1, free: 0.2, excess: 0 });
  expect(of(7300, 0)).toEqual({ total: 7300, planned: 0, free: 7300, excess: 0 });
  // Se programó más de lo que falta, o ya no falta nada
  expect(of(300, 500)).toEqual({ total: 500, planned: 500, free: 0, excess: 200 });
  expect(of(-100, 500)).toEqual({ total: 500, planned: 500, free: 0, excess: 500 });
  // Sin presupuesto no hay con qué comparar
  expect(of(undefined, 500)).toEqual({ total: 500, planned: 500, free: 0, excess: 0 });
});

it('agrupa los pagos por mes sin cambiar su orden', () => {
  const row = (date: string) => ({ transaction: { date } as Transaction });
  const months = byMonth(['2027-01-02', '2026-12-30', '2026-12-01'].map(row));
  expect(months.map(({ name, rows }) => [name, rows.length])).toEqual([
    ['Enero 2027', 1],
    ['Diciembre 2026', 2],
  ]);
});

describe('programar pagos', () => {
  it('los céntimos que sobran van en el último', () => {
    const amounts = splitPayments(100, 3, '2026-12-05', 'WEEK').map(({ amount }) => amount);
    expect(amounts).toEqual([33.33, 33.33, 33.34]);
  });

  it('cada semana, dos semanas o mes, sin salirse de los meses cortos', () => {
    const dates = (first: string, every: 'WEEK' | 'FORTNIGHT' | 'MONTH') =>
      splitPayments(300, 3, first, every).map(({ date }) => date);
    expect(dates('2026-12-28', 'WEEK')).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
    expect(dates('2026-12-28', 'FORTNIGHT')).toEqual(['2026-12-28', '2027-01-11', '2027-01-25']);
    expect(dates('2027-01-31', 'MONTH')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
});

it('dice las fechas que haya', () => {
  expect(period({ startDate: '2026-11-16', endDate: '2026-12-27' })).toBe('16 nov – 27 dic 2026');
  expect(period({ startDate: '2026-12-16', endDate: '2027-01-27' })).toBe(
    '16 dic 2026 – 27 ene 2027',
  );
  expect(period({ startDate: '2026-11-16' })).toBe('Desde el 16 nov 2026');
  expect(period({ endDate: '2026-12-27' })).toBe('Hasta el 27 dic 2026');
  expect(period({})).toBe('');
});
