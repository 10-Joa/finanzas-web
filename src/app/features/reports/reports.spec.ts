import {
  Account,
  ExchangeRate,
  InstallmentPlan,
  MonthlyReport,
  RecurringRule,
  Transaction,
  WeeklyReport,
} from '../../shared/api/models';
import { barsOf } from './bars';
import { csvFile, csvName } from '../../shared/format/csv';
import {
  PERIODS,
  averageOf,
  changeOf,
  missingCurrencies,
  partsOf,
  percent,
  periodOf,
  rangeName,
  rangeOf,
  sumOf,
  weekSteps,
} from './report';

const month = (name: string, income: number, expense: number): MonthlyReport['months'][number] => ({
  month: name,
  income,
  expense,
  net: income - expense,
});

describe('periodo de un reporte', () => {
  it('son meses completos, contando el que está en curso', () => {
    expect(PERIODS.map((period) => rangeOf(period, '2027-02'))).toEqual([
      { from: '2027-02-01', to: '2027-02-28' },
      { from: '2026-12-01', to: '2027-02-28' },
      { from: '2026-09-01', to: '2027-02-28' },
      { from: '2026-03-01', to: '2027-02-28' },
    ]);
  });

  it('si la dirección no dice uno que exista, son 6 meses', () => {
    expect(periodOf('year').months).toBe(12);
    expect(periodOf(undefined).months).toBe(6);
    expect(periodOf('otro').months).toBe(6);
  });

  it.each([
    ['2026-12-01', '2026-12-31', 'Diciembre 2026'],
    ['2026-07-01', '2026-12-31', 'Julio – diciembre 2026'],
    ['2026-10-01', '2027-03-31', 'Octubre 2026 – marzo 2027'],
  ])('se llama por sus meses: %s a %s', (from, to, name) => {
    expect(rangeName({ from, to })).toBe(name);
  });
});

describe('cifras de un reporte', () => {
  it('suma en céntimos y saca la tasa de ahorro', () => {
    expect(sumOf([month('2026-11', 1.1, 0), month('2026-12', 2.2, 1.65)])).toEqual({
      income: 3.3,
      expense: 1.65,
      net: 1.65,
      rate: 0.5,
    });
  });

  it('sin ingresos no hay tasa', () => {
    expect(sumOf([month('2026-12', 0, 50)])).toMatchObject({ net: -50, rate: undefined });
  });

  it('el promedio no cuenta el mes en curso ni los de antes de empezar', () => {
    const months = [
      month('2026-08', 0, 0),
      month('2026-09', 1000, 400),
      // Un mes sin nada en medio sí cuenta
      month('2026-10', 0, 0),
      month('2026-11', 2000, 800),
      month('2026-12', 9000, 10),
    ];
    expect(averageOf(months, '2026-12')).toEqual({
      months: 3,
      income: 1000,
      expense: 400,
      net: 600,
    });
  });

  it('con un solo mes terminado, o ninguno, no hay promedio', () => {
    expect(averageOf([month('2026-11', 10, 5), month('2026-12', 1, 1)], '2026-12')).toBeNull();
    expect(averageOf([month('2026-11', 0, 0), month('2026-12', 0, 0)], '2026-12')).toBeNull();
  });

  it('un porcentaje lleva el signo delante', () => {
    expect([percent(0.1358), percent(-0.08), percent(0)]).toEqual(['13.6 %', '−8.0 %', '0.0 %']);
  });

  it.each([
    [1.35, '+1 %', 'up'],
    [-21.05, '−21 %', 'down'],
    [0.4, '0 %', ''],
    [-0.4, '0 %', ''],
    [undefined, 'Nuevo', ''],
  ])('variación %s: %s', (variationPct, text, tone) => {
    expect(changeOf({ variationPct })).toEqual({ text, tone });
  });

  it('dice de qué se compone lo que viene, sin los ceros', () => {
    const owed = {
      month: '2027-01',
      installments: 567,
      plannedPayments: 0,
      recurring: 40,
      total: 607,
    };
    expect(partsOf(owed)).toEqual([
      { name: 'cuotas', amount: 567 },
      { name: 'fijos', amount: 40 },
    ]);
  });
});

describe('un mes por semanas', () => {
  const accounts = [
    { id: 'bank', type: 'SAVINGS' },
    { id: 'usd', type: 'SAVINGS' },
    { id: 'visa', type: 'CREDIT_CARD' },
    { id: 'amex', type: 'CREDIT_CARD' },
  ] as Account[];
  const move = (date: string, type: string, amount: number, accountId: string, more = {}) =>
    ({ date, type, amount, accountId, status: 'POSTED', ...more }) as Transaction;
  const report = (starts: string[], moves: Transaction[]): WeeklyReport => ({
    weeks: starts.map((weekStart) => ({ weekStart, income: 9, expense: 9, net: 0 })),
    days: [...new Set(moves.map(({ date }) => date))].map((date) => ({
      date,
      transactions: moves.filter((one) => one.date === date),
    })),
  });
  const december = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'];
  const on = { month: '2026-12', today: '2026-12-26', mode: 'ON_PAYMENT' } as const;

  it('la primera y la última solo cuentan sus días del mes', () => {
    const moves = ['2026-11-30', '2026-12-01', '2026-12-06', '2026-12-31', '2027-01-01'].map(
      (date) => move(date, 'EXPENSE', 10, 'bank'),
    );
    const steps = weekSteps(report(december, moves), accounts, on);
    expect(steps.map(({ expense }) => expense)).toEqual([20, 0, 0, 0, 10]);
    expect(steps.map(({ name }) => name)).toEqual([
      '1 – 6 dic',
      '7 – 13 dic',
      '14 – 20 dic',
      '21 – 27 dic',
      '28 – 31 dic',
    ]);
    expect(steps.map(({ short }) => short)).toEqual(['1–6', '7–13', '14–20', '21–27', '28–31']);
    expect(steps.map(({ open }) => open)).toEqual([false, false, false, true, false]);
  });

  it('una semana de un solo día del mes', () => {
    const [last] = weekSteps(report(['2026-11-30'], []), accounts, {
      ...{ ...on, month: '2026-11', today: '2026-11-30' },
    });
    expect(last).toMatchObject({ name: '30 nov', short: '30', open: true });
  });

  const day = '2026-12-10';
  const moves = [
    move(day, 'INCOME', 1000, 'bank'),
    move(day, 'EXPENSE', 200, 'bank'),
    move(day, 'EXPENSE', 10, 'usd', { amountBase: 38 }),
    move(day, 'EXPENSE', 70, 'visa'),
    move(day, 'INCOME', 5, 'visa'),
    move(day, 'TRANSFER', 100, 'bank', { toAccountId: 'visa' }),
    move(day, 'TRANSFER', 300, 'bank', { toAccountId: 'usd' }),
    move(day, 'TRANSFER', 40, 'visa', { toAccountId: 'amex' }),
    move(day, 'EXPENSE', 999, 'bank', { status: 'PLANNED' }),
  ];
  const week = (more: object) =>
    weekSteps(report(['2026-12-07'], moves), accounts, { ...on, ...more })[0];

  it.each([
    ['al pagar cuenta el pago de la tarjeta, no sus compras', {}, 1000, 338],
    ['al comprar cuentan las compras, no el pago', { mode: 'ON_PURCHASE' }, 1005, 308],
    ['de una cuenta', { accountId: 'usd' }, 0, 38],
    ['de una tarjeta, lo que se pagó de ella', { accountId: 'visa' }, 0, 100],
    ['de una tarjeta, al comprar', { accountId: 'visa', mode: 'ON_PURCHASE' }, 5, 70],
  ])('%s', (_, more, income, expense) => {
    expect(week(more)).toMatchObject({ income, expense, net: income - expense });
  });
});

describe('barras', () => {
  it('con todo positivo el cero está abajo', () => {
    expect(
      barsOf([
        [100, 50],
        [0, 25],
      ]),
    ).toEqual({
      zero: 100,
      bars: [
        [
          { top: 0, size: 100, down: false },
          { top: 50, size: 50, down: false },
        ],
        [
          { top: 100, size: 0, down: false },
          { top: 75, size: 25, down: false },
        ],
      ],
    });
  });

  it('un negativo baja desde la misma línea', () => {
    expect(barsOf([[300], [-100]])).toEqual({
      zero: 75,
      bars: [[{ top: 0, size: 75, down: false }], [{ top: 75, size: 25, down: true }]],
    });
  });

  it('con todo negativo el cero está arriba, y sin nada no divide entre cero', () => {
    expect(barsOf([[-10]])).toEqual({ zero: 0, bars: [[{ top: 0, size: 100, down: true }]] });
    expect(barsOf([[0, 0]]).bars[0].map(({ size }) => size)).toEqual([0, 0]);
  });
});

describe('CSV', () => {
  it.each(['\ufefffecha;niño', 'fecha;niño'])('lleva una sola marca al principio', async (text) => {
    const bytes = new Uint8Array(await csvFile(text).arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0xef, 0xbb, 0xbf, 'f'.charCodeAt(0)]);
  });

  it('su nombre dice de qué meses es', () => {
    expect(csvName({ from: '2026-07-01', to: '2026-12-31' })).toBe(
      'movimientos-2026-07-a-2026-12.csv',
    );
    expect(csvName({ from: '2026-12-01', to: '2026-12-31' })).toBe('movimientos-2026-12.csv');
  });
});

describe('tipo de cambio que falta', () => {
  const accounts = ['PEN', 'USD', 'EUR', 'CLP', 'BRL'].map((currency) => ({
    id: currency,
    currency,
  })) as Account[];
  const plan = (cardAccountId: string, status = 'ACTIVE') =>
    ({ cardAccountId, status }) as InstallmentPlan;
  const rule = (accountId: string, more = {}) =>
    ({ accountId, active: true, type: 'EXPENSE', ...more }) as RecurringRule;
  const rate = (fromCurrency: string, toCurrency: string, date = '2026-01-01') =>
    ({ fromCurrency, toCurrency, date, rate: 2 }) as ExchangeRate;
  const on = { base: 'PEN', today: '2026-12-24' };

  it('solo cuentan las monedas con cuotas o gastos fijos activos', () => {
    const plans = [plan('USD'), plan('EUR', 'DONE'), plan('PEN')];
    const rules = [rule('CLP', { active: false }), rule('BRL', { type: 'INCOME' }), rule('USD')];
    expect(missingCurrencies(accounts, plans, rules, [], on)).toEqual(['USD']);
  });

  it('no falta si está guardado, en cualquier sentido y hasta hoy', () => {
    const rules = [rule('USD'), rule('EUR'), rule('CLP')];
    const rates = [rate('USD', 'PEN'), rate('PEN', 'EUR'), rate('CLP', 'PEN', '2026-12-25')];
    expect(missingCurrencies(accounts, [], rules, rates, on)).toEqual(['CLP']);
  });
});
