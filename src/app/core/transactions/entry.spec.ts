import { Account, ExchangeRate, Transaction } from '../../shared/api/models';
import { parseRate, rateText } from '../../shared/format/amounts';
import {
  Entry,
  EntryContext,
  SaveAttempt,
  currencies,
  effectiveRate,
  looksSame,
  shortOf,
  suggestedRate,
  toInput,
} from './entry';

const account = (id: string, currency = 'PEN'): Account => ({
  id,
  name: id,
  type: 'SAVINGS',
  currency,
  openingBalance: 0,
  archived: false,
});
const context = (more: Partial<EntryContext> = {}): EntryContext => ({
  accounts: [account('soles'), account('soles2'), account('usd', 'USD'), account('eur', 'EUR')],
  base: 'PEN',
  projects: true,
  ...more,
});
const entry = (more: Partial<Entry> = {}): Entry => ({
  type: 'EXPENSE',
  amount: '12',
  accountId: 'soles',
  toAccountId: '',
  toAmount: '',
  exchangeRate: '',
  date: '2026-12-04',
  categoryId: 'c',
  categoryName: '',
  note: '',
  projectId: '',
  pending: false,
  ...more,
});
const saved = (more: Partial<Transaction> = {}): Transaction => ({
  id: 't',
  type: 'EXPENSE',
  amount: 12,
  currency: 'PEN',
  accountId: 'soles',
  date: '2026-12-04',
  status: 'POSTED',
  createdAt: '',
  createdBy: '',
  version: 0,
  ...more,
});
const rate = (from: string, to: string, value: number, date: string): ExchangeRate => ({
  id: date,
  fromCurrency: from,
  toCurrency: to,
  rate: value,
  date,
  source: 'MANUAL',
});

describe('qué se pregunta según las monedas', () => {
  const transfer = (accountId: string, toAccountId: string) =>
    currencies(entry({ type: 'TRANSFER', accountId, toAccountId }), context());

  it.each([
    ['soles', 'soles2', false, false],
    ['soles', 'usd', true, false],
    ['usd', 'soles', true, false],
    ['usd', 'eur', true, true],
  ])('transferir de %s a %s', (from, to, asksToAmount, asksRate) => {
    expect(transfer(from, to)).toMatchObject({ asksToAmount, asksRate });
  });

  it('un egreso solo pide tipo de cambio en otra moneda', () => {
    expect(currencies(entry(), context()).asksRate).toBe(false);
    expect(currencies(entry({ accountId: 'usd' }), context()).asksRate).toBe(true);
  });
});

describe('tipo de cambio propuesto', () => {
  const rates = [
    rate('USD', 'PEN', 3.8, '2026-12-10'),
    rate('PEN', 'USD', 0.25, '2026-12-05'),
    rate('USD', 'PEN', 3.74, '2026-12-01'),
  ];
  it.each([
    ['el último directo', '2026-12-20', 3.8],
    ['el inverso, si es más reciente', '2026-12-06', 4],
    ['nunca uno posterior al movimiento', '2026-12-02', 3.74],
    ['ninguno', '2026-11-01', undefined],
  ])('%s', (_, date, expected) => {
    expect(suggestedRate(rates, 'USD', 'PEN', date)).toBe(expected);
  });

  it('con la misma fecha gana el directo', () => {
    const same = [rate('PEN', 'USD', 0.25, '2026-12-01'), rate('USD', 'PEN', 3.7, '2026-12-01')];
    expect(suggestedRate(same, 'USD', 'PEN', '2026-12-01')).toBe(3.7);
  });

  it('se lee y se vuelve a escribir igual', () => {
    expect([parseRate('3,74'), parseRate('0'), parseRate('x'), parseRate('1.123456789')]).toEqual([
      3.74,
      null,
      null,
      null,
    ]);
    expect([rateText(3.74), rateText(4), rateText(0.0000001), rateText(100)]).toEqual([
      '3.74',
      '4',
      '0.0000001',
      '100',
    ]);
  });
});

describe('lo que se envía', () => {
  it('un egreso no lleva nada de transferencia, aunque quedara escrito', () => {
    const body = toInput(entry({ toAccountId: 'usd', toAmount: '5', note: '  ' }), context());
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      type: 'EXPENSE',
      date: '2026-12-04',
      amount: 12,
      accountId: 'soles',
      status: 'POSTED',
      categoryId: 'c',
    });
  });

  it('una transferencia no lleva categoría, y el monto que entra solo si cambia la moneda', () => {
    const send = (toAccountId: string) =>
      toInput(entry({ type: 'TRANSFER', toAccountId, toAmount: '3' }), context());
    expect(send('soles2')).not.toHaveProperty('categoryId');
    expect(send('soles2').toAmount).toBeUndefined();
    expect(send('usd').toAmount).toBe(3);
  });

  it('de otra moneda a la del espacio, el tipo de cambio sale de los dos montos', () => {
    const value = entry({
      type: 'TRANSFER',
      amount: '100',
      accountId: 'usd',
      toAccountId: 'soles',
      toAmount: '374.50',
      exchangeRate: '9',
    });
    expect(effectiveRate(value, context())).toBe(3.745);
    expect(toInput(value, context()).exchangeRate).toBe(3.745);
  });

  it('conserva el trabajo del proyecto solo si sigue siendo el mismo proyecto', () => {
    const original = saved({ projectId: 'p1', projectItemId: 'i1' });
    const send = (projectId: string, more: Partial<EntryContext> = {}) => {
      const body = toInput(entry({ projectId }), context({ original, ...more }));
      return [body.projectId, body.projectItemId];
    };
    expect(send('p1')).toEqual(['p1', 'i1']);
    expect(send('p2')).toEqual(['p2', undefined]);
    expect(send('')).toEqual([undefined, undefined]);
    // Con el módulo apagado no se ve, pero no se pierde
    expect(send('', { projects: false })).toEqual(['p1', 'i1']);
  });
});

it('parecido es mismo tipo, monto, fecha y cuenta', () => {
  expect(looksSame(saved(), saved({ note: 'otra' }))).toBe(true);
  for (const change of [
    { type: 'INCOME' },
    { amount: 13 },
    { date: '2026-12-05' },
    { accountId: 'usd' },
  ] as Partial<Transaction>[]) {
    expect(looksSame(saved(), saved(change))).toBe(false);
  }
});

it('el mismo movimiento repite clave; otro distinto lleva otra', () => {
  const attempt = new SaveAttempt();
  const body = toInput(entry(), context());
  expect(attempt.isRetry(body)).toBe(false);
  const key = attempt.keyFor(body);
  expect(attempt.isRetry({ ...body })).toBe(true);
  expect(attempt.keyFor({ ...body })).toBe(key);
  expect(attempt.keyFor({ ...body, note: 'x' })).not.toBe(key);
});

describe('si alcanza el dinero de la cuenta', () => {
  const visa: Account = { ...account('visa'), type: 'CREDIT_CARD' };
  const short = (balance: number, more: Partial<Entry>, original?: Transaction) =>
    shortOf(
      entry(more),
      context({ accounts: [account('soles'), visa], original }),
      new Map([
        ['soles', balance],
        ['visa', balance],
      ]),
    );

  it('un egreso o una transferencia no pueden dejarla en negativo', () => {
    expect(short(0, {})).toBe(0);
    expect(short(11.99, { type: 'TRANSFER', toAccountId: 'usd' })).toBe(11.99);
    expect(short(12, {})).toBeUndefined();
    expect(short(0.3 - 0.1, { amount: '0.2' })).toBeUndefined();
  });

  it('no limita ingresos, pendientes, tarjetas ni cuentas sin saldo conocido', () => {
    expect(short(0, { type: 'INCOME' })).toBeUndefined();
    expect(short(0, { pending: true })).toBeUndefined();
    expect(short(0, { accountId: 'visa' })).toBeUndefined();
    expect(shortOf(entry(), context(), new Map())).toBeUndefined();
  });

  it('al editar, descuenta lo que ese movimiento ya había movido', () => {
    expect(short(0, {}, saved())).toBeUndefined();
    expect(short(0, { amount: '13' }, saved())).toBe(12);
    // Un pendiente aún no había salido
    expect(short(0, {}, saved({ status: 'PLANNED' }))).toBe(0);
    // Era un ingreso, o lo que entró por una transferencia
    expect(short(12, {}, saved({ type: 'INCOME' }))).toBe(0);
    const received = saved({
      type: 'TRANSFER',
      accountId: 'usd',
      toAccountId: 'soles',
      toAmount: 40,
    });
    expect(short(45, {}, received)).toBe(5);
  });

  it('en una cuenta que ya está en negativo se puede corregir la nota o bajar el monto', () => {
    expect(short(-50, {}, saved())).toBeUndefined();
    expect(short(-50, { amount: '5' }, saved())).toBeUndefined();
    expect(short(-50, { amount: '13' }, saved())).toBe(-38);
  });
});
