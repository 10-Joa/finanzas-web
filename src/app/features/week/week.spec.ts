import { Account, Transaction, WeeklyReport } from '../../shared/api/models';
import { staysOnCard } from '../../core/transactions/cards';
import { markOf, weekOf } from './week';

const account = (id: string, type: Account['type']): Account => ({
  id,
  name: id,
  type,
  currency: 'PEN',
  openingBalance: 0,
  archived: false,
});
const ACCOUNTS = [
  account('cash', 'CASH'),
  account('visa', 'CREDIT_CARD'),
  account('amex', 'CREDIT_CARD'),
];
const move = (more: Partial<Transaction>): Transaction => ({
  id: 't',
  type: 'EXPENSE',
  amount: 1,
  currency: 'PEN',
  accountId: 'cash',
  date: '2026-12-07',
  status: 'POSTED',
  createdAt: '',
  createdBy: '',
  version: 0,
  ...more,
});

describe('semana', () => {
  it('toma sus 7 días y sus totales, aunque cruce de mes', () => {
    const days = Array.from({ length: 14 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10),
      transactions: [],
    }));
    const report: WeeklyReport = {
      days,
      weeks: [
        { weekStart: '2026-12-21', income: 1, expense: 0, net: 1 },
        { weekStart: '2026-12-28', income: 2, expense: 0, net: 2 },
      ],
    };
    const week = weekOf(report, '2026-12-28');
    expect(week.days.map(({ date }) => date)).toEqual(days.slice(7).map(({ date }) => date));
    expect(week.totals?.income).toBe(2);
  });

  it('al pagar, las compras con tarjeta se quedan en la tarjeta', () => {
    const stays = (more: Partial<Transaction>) => staysOnCard(move(more), ACCOUNTS, 'ON_PAYMENT');
    expect(stays({ accountId: 'visa' })).toBe(true);
    // También una devolución
    expect(stays({ type: 'INCOME', accountId: 'visa' })).toBe(true);
    expect(stays({})).toBe(false);
    expect(stays({ type: 'TRANSFER', toAccountId: 'visa' })).toBe(false);
    // Lo pendiente se ve: hay que confirmarlo
    expect(stays({ accountId: 'visa', status: 'PLANNED' })).toBe(false);
    expect(staysOnCard(move({ accountId: 'visa' }), ACCOUNTS, 'ON_PURCHASE')).toBe(false);
  });

  it('al pagar, marca el pago de una tarjeta y lo pendiente', () => {
    const mark = (more: Partial<Transaction>) => markOf(move(more), ACCOUNTS, 'ON_PAYMENT');
    expect(mark({})).toBeUndefined();
    expect(mark({ type: 'TRANSFER', toAccountId: 'visa' })).toBe('payment');
    // De una tarjeta a otra no se ha pagado nada
    expect(mark({ type: 'TRANSFER', accountId: 'visa', toAccountId: 'amex' })).toBeUndefined();
    expect(mark({ accountId: 'visa', status: 'PLANNED' })).toBe('planned');
  });

  it('al comprar, la compra suma ese día y no se marca', () => {
    expect(markOf(move({ accountId: 'visa' }), ACCOUNTS, 'ON_PURCHASE')).toBeUndefined();
    const payment = move({ type: 'TRANSFER', toAccountId: 'visa' });
    expect(markOf(payment, ACCOUNTS, 'ON_PURCHASE')).toBeUndefined();
    expect(markOf(move({ status: 'PLANNED' }), ACCOUNTS, 'ON_PURCHASE')).toBe('planned');
  });
});
