import { openingFor, overview } from '../../core/accounts/overview';
import { Account, AccountBalance } from '../../shared/api/models';
import { accountLabels } from '../../shared/format/account-names';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { addMonths } from '../../shared/format/dates';
import { usualDates } from './card-dates';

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

  it('una tarjeta sin límite no tiene porcentaje', () => {
    const [card] = overview(
      [account('visa', { type: 'CREDIT_CARD' })],
      [balance('visa', { debt: 10 })],
    ).cards;
    expect(card.used).toBeUndefined();
  });
});

it('un monto se puede volver a editar sin que cambie', () => {
  expect(amountText(1500.5, 'PEN')).toBe('1,500.50');
  expect(parseAmount(amountText(1234567.89, 'USD'))).toBe(1234567.89);
  expect(amountText(undefined, 'PEN')).toBe('');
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
