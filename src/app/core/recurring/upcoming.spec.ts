import { RecurringRule } from '../../shared/api/models';
import { upcoming } from './upcoming';

const rule = (more: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r',
  name: 'Sueldo',
  type: 'INCOME',
  amount: 4000,
  accountId: 'bank',
  categoryId: 'c',
  dayOfMonth: 31,
  startDate: '2026-12-01',
  isEstimated: true,
  active: true,
  nextRun: '2026-12-31',
  ...more,
});
const catalog = { accounts: [], names: new Map([['bank', 'Banco']]), categories: [] };
const dates = (rules: RecurringRule[], range: { from?: string; to: string }) =>
  upcoming(rules, { today: '2026-12-24', ...range }, catalog, 'PEN').map(
    ({ transaction }) => transaction.date,
  );

describe('fijos que vienen', () => {
  it('uno por mes desde el próximo; en un mes corto, su último día', () => {
    expect(dates([rule()], { to: '2027-03-31' })).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
    expect(dates([rule()], { from: '2027-02-01', to: '2027-02-28' })).toEqual(['2027-02-28']);
  });

  it('ninguno en pausa, terminado o después de su fecha de fin', () => {
    expect(dates([rule({ nextRun: undefined })], { to: '2027-12-31' })).toEqual([]);
    expect(dates([rule({ endDate: '2027-01-30' })], { to: '2027-12-31' })).toEqual(['2026-12-31']);
  });

  it('dice cuál se está anotando, y los ordena por fecha', () => {
    const rules = [rule(), rule({ id: 'hoy', nextRun: '2026-12-24' })];
    const rows = upcoming(rules, { to: '2026-12-31', today: '2026-12-24' }, catalog, 'PEN');
    expect(rows.map(({ arriving }) => arriving)).toEqual([true, false]);
    expect(rows[0]).toMatchObject({ title: 'Sueldo', detail: 'Banco' });
  });
});
