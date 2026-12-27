import { Account, CardAccountingMode, Transaction } from '../../shared/api/models';
import { describe as put } from './describe';

const CATALOG = {
  accounts: [
    { id: 'bank', type: 'SAVINGS' },
    { id: 'cash', type: 'CASH' },
    { id: 'visa', type: 'CREDIT_CARD' },
    { id: 'amex', type: 'CREDIT_CARD' },
  ] as Account[],
  names: new Map([
    ['bank', 'Banco'],
    ['cash', 'Efectivo'],
    ['visa', 'Visa'],
    ['amex', 'Amex'],
  ]),
  categories: [],
};
const seen = (change: Partial<Transaction>, mode?: CardAccountingMode) => {
  const base = {
    type: 'EXPENSE',
    accountId: 'bank',
    amount: 90,
    currency: 'PEN',
    date: '2026-12-27',
  };
  const { title, amount, tone } = put({ ...base, ...change } as Transaction, CATALOG, 'PEN', mode);
  return [title, amount, tone];
};

describe('cómo se lee un movimiento con tarjeta', () => {
  const payment = { type: 'TRANSFER', toAccountId: 'visa' } as const;

  it('al pagar: el pago es el egreso, y la compra aún no', () => {
    expect(seen(payment)).toEqual(['Pago de Visa', '−90.00', 'EXPENSE']);
    expect(seen({ accountId: 'visa', note: 'Celular' })).toEqual(['Celular', '90.00', '']);
  });

  it('al comprar: la compra es el egreso, y el pago no suma otra vez', () => {
    expect(seen(payment, 'ON_PURCHASE')).toEqual(['Pago de Visa', '90.00', '']);
    expect(seen({ accountId: 'visa', note: 'Celular' }, 'ON_PURCHASE')).toEqual([
      'Celular',
      '−90.00',
      'EXPENSE',
    ]);
  });

  it('lo demás sigue igual', () => {
    expect(seen({ note: 'Pan' })).toEqual(['Pan', '−90.00', 'EXPENSE']);
    expect(seen({ type: 'INCOME' })).toEqual(['Ingreso', '+90.00', 'INCOME']);
    expect(seen({ type: 'TRANSFER', toAccountId: 'cash' })).toEqual(['Transferencia', '90.00', '']);
    expect(seen({ type: 'TRANSFER', accountId: 'amex', toAccountId: 'visa' })).toEqual([
      'Transferencia',
      '90.00',
      '',
    ]);
  });
});
