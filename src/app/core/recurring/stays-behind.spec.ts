import { RecurringRule, Transaction } from '../../shared/api/models';
import { lookBackFrom, staysBehind } from './stays-behind';

const RULE = {
  ...{ id: 'pay', name: 'Sueldo', type: 'INCOME', amount: 4000 },
  ...{ accountId: 'bank', categoryId: 'salary', dayOfMonth: 30 },
} as RecurringRule;
const MOVE = {
  ...{ id: 't', note: 'Sueldo', type: 'INCOME', amount: 4000 },
  ...{ accountId: 'bank', categoryId: 'salary', date: '2026-12-30' },
} as Transaction;

describe('staysBehind', () => {
  it('devuelve el último confirmado cuando conserva el dato que cambió', () => {
    const older = { ...MOVE, id: 'old' };
    for (const change of [
      { accountId: 'other' },
      { amount: 4500 },
      { categoryId: 'bonus' },
      { type: 'EXPENSE' as const },
    ]) {
      expect(staysBehind([MOVE, older], RULE, { ...RULE, ...change })).toBe(MOVE);
    }
  });

  it('no dice nada si no cambió un dato del movimiento, o si el último ya no lo tiene', () => {
    expect(staysBehind([MOVE], RULE, { ...RULE, name: 'Pago', dayOfMonth: 15 })).toBeUndefined();
    const moved = { ...MOVE, accountId: 'other' };
    expect(staysBehind([moved, MOVE], RULE, { ...RULE, accountId: 'other' })).toBeUndefined();
    // Se recibió otro monto: ya era distinto del fijo
    const real = { ...MOVE, amount: 4100 };
    expect(staysBehind([real], RULE, { ...RULE, amount: 4500 })).toBeUndefined();
  });

  it('no confunde un movimiento con otro nombre', () => {
    const other = { ...MOVE, note: 'Bono' };
    expect(staysBehind([other], RULE, { ...RULE, accountId: 'other' })).toBeUndefined();
  });

  it('mira un mes atrás, o una semana', () => {
    expect(lookBackFrom(RULE, '2026-12-31')).toBe('2026-11-30');
    expect(lookBackFrom({ ...RULE, dayOfWeek: 'MONDAY' }, '2026-12-31')).toBe('2026-12-24');
  });
});
