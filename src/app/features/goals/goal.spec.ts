import { describe, expect, it } from 'vitest';
import { Contribution, Goal } from '../../shared/api/models';
import {
  after,
  byMonth,
  dateOf,
  detectedStatus,
  duration,
  hasRhythm,
  inOrder,
  itemsTotal,
  lastMonths,
  matches,
  monthsUntil,
  slider,
  statusOf,
  toInput,
} from './goal';

const goal = (more: Partial<Goal> = {}): Goal => ({
  ...{ id: 'g', name: 'Viaje a Cusco', status: 'IDEA', currency: 'PEN', priority: 0, saved: 0 },
  ...more,
});
const put = (id: string, date: string, amount: number): Contribution => ({ id, date, amount });

describe('estado', () => {
  it('avanza solo: idea, en marcha y lograda', () => {
    expect(statusOf(goal())).toBe('IDEA');
    expect(statusOf(goal({ targetAmount: 100 }))).toBe('ACTIVE');
    expect(statusOf(goal({ saved: 1 }))).toBe('ACTIVE');
    expect(statusOf(goal({ targetAmount: 100, saved: 99.99 }))).toBe('ACTIVE');
    expect(statusOf(goal({ targetAmount: 100, saved: 100 }))).toBe('ACHIEVED');
    expect(detectedStatus(goal({ targetAmount: 100, saved: 120 }))).toBe('ACHIEVED');
  });

  it('respeta lo elegido a mano, salvo que ya se haya juntado todo', () => {
    expect(statusOf(goal({ status: 'PAUSED', targetAmount: 100, saved: 50 }))).toBe('PAUSED');
    expect(statusOf(goal({ status: 'PAUSED', targetAmount: 100, saved: 100 }))).toBe('ACHIEVED');
    expect(statusOf(goal({ status: 'CANCELLED', targetAmount: 100, saved: 100 }))).toBe(
      'CANCELLED',
    );
    // Lograda y retirada para usarla: sigue lograda
    expect(statusOf(goal({ status: 'ACHIEVED', targetAmount: 100, saved: 0 }))).toBe('ACHIEVED');
  });

  it('lo nuevo arriba, después las logradas y al final las canceladas', () => {
    const all = [
      goal({ id: 'cancelled', status: 'CANCELLED' }),
      goal({ id: 'done', targetAmount: 10, saved: 10 }),
      goal({ id: 'old' }),
      goal({ id: 'new', status: 'PAUSED' }),
    ];
    expect(inOrder(all).map(({ id }) => id)).toEqual(['new', 'old', 'done', 'cancelled']);
  });
});

it('se busca por nombre o destino, sin tildes', () => {
  const trip = goal({ destination: 'Perú' });
  expect(matches(trip, 'viaje peru')).toBe(true);
  expect(matches(trip, 'casa')).toBe(false);
});

describe('editar reemplaza la meta entera', () => {
  it('conserva todo lo que no se cambia', () => {
    const full = goal({
      ...{ status: 'PAUSED', targetAmount: 100, targetDate: '2027-07-18', datePrecision: 'DAY' },
      ...{ plannedMonthly: 5, expectedReturnRate: 0.05, linkedAccountId: 'a' },
    });
    expect(toInput(full, { name: 'Otro' })).toEqual({
      ...{ name: 'Otro', status: 'PAUSED', targetAmount: 100, currency: 'PEN' },
      ...{ targetDate: '2027-07-18', datePrecision: 'DAY', plannedMonthly: 5 },
      ...{ expectedReturnRate: 0.05, linkedAccountId: 'a' },
    });
  });

  it('no fija el monto que sale de sus gastos', () => {
    expect(toInput(goal({ targetAmount: 800, targetFromItems: true })).targetAmount).toBe(
      undefined,
    );
  });
});

it('fechas y plazos', () => {
  expect(dateOf(goal({ targetDate: '2027-07-01', datePrecision: 'MONTH' }))).toBe('julio 2027');
  expect(dateOf(goal({ targetDate: '2027-07-18', datePrecision: 'DAY' }))).toBe('18 jul 2027');
  expect(monthsUntil('2027-07-01', '2026-12-26')).toBe(7);
  expect(monthsUntil('2026-11-30', '2026-12-01')).toBe(-1);
  expect([0, 1, 7, 12, 75].map(duration)).toEqual([
    'menos de un mes',
    '1 mes',
    '7 meses',
    '1 año',
    '6 años y 3 meses',
  ]);
});

it('los últimos seis meses, con los que no tienen nada y los retiros', () => {
  const months = lastMonths(
    [put('a', '2026-12-05', 100.1), put('b', '2026-12-01', 100.2), put('c', '2026-10-01', -50)],
    '2026-12-26',
  );
  expect(months.map(({ month }) => month.slice(5))).toEqual(['07', '08', '09', '10', '11', '12']);
  expect(months.map(({ amount }) => amount)).toEqual([0, 0, 0, -50, 0, 200.3]);
  expect(months.map(({ share }) => share)).toEqual([0, 0, 0, 25, 0, 100]);
  expect(lastMonths([], '2026-12-26').every(({ share }) => share === 0)).toBe(true);
});

it('hay promedio con aportes en tres meses de los últimos seis', () => {
  const today = '2026-12-26';
  const two = [put('a', '2026-12-05', 200), put('b', '2026-11-05', 200)];
  expect(hasRhythm(two, today)).toBe(false);
  expect(hasRhythm([...two, put('c', '2026-12-06', 200)], today)).toBe(false);
  expect(hasRhythm([...two, put('c', '2026-03-05', 200)], today)).toBe(false);
  expect(hasRhythm([...two, put('c', '2026-07-05', 200)], today)).toBe(true);
  // Se retiró más de lo que se puso
  const taken = put('d', '2026-09-05', -900);
  expect(hasRhythm([...two, put('c', '2026-07-05', 200), taken], today)).toBe(false);
});

it('agrupa los aportes por mes', () => {
  const months = byMonth([
    put('a', '2026-12-05', 1),
    put('b', '2026-12-01', 1),
    put('c', '2026-10-01', 1),
  ]);
  expect(months.map(({ name, rows }) => [name, rows.length])).toEqual([
    ['Diciembre 2026', 2],
    ['Octubre 2026', 1],
  ]);
});

it('la suma de los gastos, sin el que se edita', () => {
  const items = [0.1, 0.2, 5].map((amount, i) => ({ id: `${i}`, name: 'x', amount, sortOrder: 0 }));
  expect(itemsTotal(items)).toBe(5.3);
  expect(itemsTotal(items, '2')).toBe(0.3);
});

it('cómo queda tras un aporte o un retiro', () => {
  const trip = goal({ targetAmount: 3000, saved: 900 });
  expect(after(trip, 300)).toEqual({ saved: 1200, percent: 40, remaining: 1800, reached: false });
  expect(after(trip, 2100)).toEqual({ saved: 3000, percent: 100, remaining: 0, reached: true });
  expect(after(trip, -900)).toMatchObject({ saved: 0, reached: false });
  expect(after(goal({ saved: 5 }), 5)).toEqual({
    ...{ saved: 10, percent: undefined, remaining: undefined, reached: false },
  });
});

it('el control del simulador va en números redondos y alcanza para empezar', () => {
  expect(slider(112000, 1500)).toEqual({ step: 1000, max: 19000 });
  expect(slider(2100, 300)).toEqual({ step: 10, max: 600 });
  const small = slider(5, 1);
  expect(small.max).toBeGreaterThan(0);
  expect(small.step).toBe(1);
});
