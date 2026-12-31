import { openingFor, overview } from '../../core/accounts/overview';
import { Account, AccountBalance, CardMonth } from '../../shared/api/models';
import { accountLabels } from '../../shared/format/account-names';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { addMonths } from '../../shared/format/dates';
import { usualDates } from './card-dates';
import { overDebt, owedStatement, proposal } from './pay-card';

const account = (id: string, more: Partial<Account> = {}): Account => ({
  id,
  name: id,
  type: 'SAVINGS',
  currency: 'PEN',
  openingBalance: 0,
  archived: false,
  ...more,
});
const balance = (accountId: string, more: Partial<AccountBalance> = {}): AccountBalance => ({
  accountId,
  name: accountId,
  type: 'SAVINGS',
  currency: 'PEN',
  balance: 0,
  ...more,
});

it.each([
  ['salieron 1000 y se corrige a 500', 500, 5000, 4000, 1500],
  ['de negativo a positivo', 100, 100, -900, 1100],
  ['una deuda', -900, -200, -850, -250],
  ['con céntimos', 0.07, 0.29, 0.57, -0.21],
])('corregir el saldo: %s', (_, target, opening, balance, expected) => {
  expect(openingFor(target, opening, balance)).toBe(expected);
});

describe('fechas de la tarjeta', () => {
  it.each([
    ['pago el mes siguiente', '2026-12', 20, 15, '2026-12-20', '2027-01-15'],
    ['pago el mismo mes', '2026-12', 5, 25, '2026-12-05', '2026-12-25'],
    ['el mismo día es el mes siguiente', '2026-12', 10, 10, '2026-12-10', '2027-01-10'],
    ['el 31 en un mes corto', '2027-01', 31, 30, '2027-01-31', '2027-02-28'],
    ['año bisiesto', '2028-02', 31, 5, '2028-02-29', '2028-03-05'],
  ])('%s', (_, period, closingDay, dueDay, closingDate, dueDate) => {
    expect(usualDates(period, { closingDay, dueDay })).toEqual({ closingDate, dueDate });
  });

  it('sin días fijos quedan vacías', () => {
    expect(usualDates('2026-12', {})).toEqual({ closingDate: '', dueDate: '' });
    expect(usualDates('2026-12', { dueDay: 15 }).dueDate).toBe('2026-12-15');
  });

  it('suma meses cambiando de año', () => {
    expect([addMonths('2026-12', 1), addMonths('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
  });
});

describe('resumen de cuentas', () => {
  it('suma en céntimos lo que no es tarjeta y separa lo demás', () => {
    const view = overview(
      [
        account('a'),
        account('b'),
        account('usd', { currency: 'USD' }),
        account('visa', { type: 'CREDIT_CARD', creditLimit: 1000 }),
        account('vieja', { archived: true }),
        account('recién creada'),
      ],
      [
        balance('a', { balance: 1.1, balanceBase: 1.1 }),
        balance('b', { balance: 2.2, balanceBase: 2.2 }),
        balance('usd', { balance: 50 }),
        balance('visa', { balance: -850, balanceBase: -850, debt: 850 }),
      ],
    );
    expect(view.total).toBe(3.3);
    expect(view.money.map(({ id }) => id)).toEqual(['a', 'b', 'usd']);
    expect(view.excluded.map(({ id }) => id)).toEqual(['usd']);
    expect(view.cards).toMatchObject([{ id: 'visa', debt: 850, used: 85 }]);
    expect(view.archived.map(({ id }) => id)).toEqual(['vieja']);
  });

  const visa = account('visa', { type: 'CREDIT_CARD', creditLimit: 1000 });
  const dollars = account('visa-usd', {
    ...{ name: 'visa', type: 'CREDIT_CARD', currency: 'USD', mainCardId: 'visa' },
  });
  const view = (soles: number, usd: number, usdBase?: number, extra = dollars) =>
    overview(
      [visa, extra],
      [
        balance('visa', { balance: soles, balanceBase: soles, debt: Math.max(0, -soles) }),
        balance('visa-usd', { balance: usd, balanceBase: usdBase, debt: Math.max(0, -usd) }),
      ],
      'PEN',
    );

  it('la segunda moneda va dentro de su tarjeta, y suma en el total y en el límite', () => {
    const { cards } = view(-300, -20, -74.2);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ id: 'visa', debtBase: 374.2, used: 37 });
    expect(cards[0].extra).toMatchObject({ id: 'visa-usd', debt: 20 });
  });

  it('un saldo a favor en una moneda no paga la otra, y sin tipo de cambio no hay total', () => {
    expect(view(50, -20, -74).cards[0].debtBase).toBe(74);
    expect(view(-300, -20).cards[0]).toMatchObject({ debtBase: undefined, used: 30 });
    expect(view(-300, 0).cards[0].debtBase).toBe(300);
  });

  it('la segunda moneda archivada no sale por su cuenta', () => {
    const { cards, archived } = view(-300, 0, 0, { ...dollars, archived: true });
    expect(cards[0].extra).toBeUndefined();
    expect(archived).toEqual([]);
  });

  it('una tarjeta sin límite no tiene porcentaje', () => {
    const [card] = overview(
      [account('visa', { type: 'CREDIT_CARD' })],
      [balance('visa', { debt: 10 })],
    ).cards;
    expect(card.used).toBeUndefined();
  });
});

describe('pagar una tarjeta en dos monedas', () => {
  const month = (more: Partial<CardMonth> = {}): CardMonth => ({
    ...{ period: '2026-12', closingDate: '2026-12-20', spent: 850, extraSpent: 40 },
    ...{ paid: 0, extraPaid: 0, statementAmount: 850, extraAmount: 40, totalAmount: 1010 },
    ...more,
  });
  const debts = { debt: 850, extraDebt: 40 };

  it('vale lo del banco si ya cerró y falta pagarlo', () => {
    const open = month({ period: '2027-01', closingDate: '2027-01-20', totalAmount: 5 });
    expect(owedStatement([open, month()], '2026-12-24')?.period).toBe('2026-12');
    expect(owedStatement([month()], '2026-12-20')).toBeUndefined();
    expect(owedStatement([month({ paid: 1010 })], '2026-12-24')).toBeUndefined();
    expect(owedStatement([month({ totalAmount: undefined })], '2026-12-24')).toBeUndefined();
  });

  it('propone la deuda de hoy, o el total del banco', () => {
    expect(proposal(debts, 3.75)).toEqual({ amount: 850, extraAmount: 40, extraCost: 150 });
    expect(proposal(debts, undefined)).toEqual({ amount: 850, extraAmount: 40 });
    // 10 de más: intereses
    expect(proposal(debts, 3.75, month())).toEqual({
      ...{ amount: 860, extraAmount: 40, extraCost: 150 },
    });
    // El banco cambió los dólares más baratos
    expect(proposal(debts, 4.5, month())).toEqual({ amount: 850, extraAmount: 40, extraCost: 160 });
    expect(proposal({ debt: 850, extraDebt: 0 }, 3.75, month({ extraAmount: undefined }))).toEqual({
      ...{ amount: 1010, extraAmount: 0 },
    });
  });

  it('lo que pasa de la deuda son intereses', () => {
    expect([overDebt(860.1, 850), overDebt(800, 850)]).toEqual([10.1, 0]);
  });
});

it('un monto se puede volver a editar sin que cambie', () => {
  expect(amountText(1500.5, 'PEN')).toBe('1,500.50');
  expect(parseAmount(amountText(1234567.89, 'USD'))).toBe(1234567.89);
  expect(amountText(undefined, 'PEN')).toBe('');
});

it('la segunda moneda de una tarjeta se nombra solo con su moneda', () => {
  const labels = accountLabels(
    [
      account('v', { name: 'Visa', type: 'CREDIT_CARD' }),
      account('u', { name: 'Visa', type: 'CREDIT_CARD', currency: 'USD', mainCardId: 'v' }),
    ],
    [],
  );
  expect([...labels.values()]).toEqual(['Visa', 'Visa (USD)']);
});

it('nombra con su tipo y moneda solo a las que se llaman igual', () => {
  const labels = accountLabels(
    [
      account('a', { name: 'Interbank' }),
      account('b', { name: 'INTERBANK', type: 'CREDIT_CARD' }),
      account('c', { name: 'Interbank', type: 'CUSTOM', customTypeId: 't', currency: 'USD' }),
      account('d', { name: 'Billetera', type: 'CASH' }),
    ],
    [{ id: 't', name: 'Inversión' }],
  );
  expect([...labels.values()]).toEqual([
    'Interbank (Cuenta de ahorro PEN)',
    'INTERBANK (Tarjeta de crédito PEN)',
    'Interbank (Inversión USD)',
    'Billetera',
  ]);
});
