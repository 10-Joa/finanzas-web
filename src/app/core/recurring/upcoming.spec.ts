import { RecurringRule } from '../../shared/api/models';
import { monthToShow, timesIn, upcoming } from './upcoming';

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

  it('los semanales, cada siete días: un mes trae cuatro o cinco', () => {
    const weekly = rule({ dayOfMonth: undefined, dayOfWeek: 'MONDAY', nextRun: '2026-12-28' });
    expect(dates([weekly], { to: '2027-01-11' })).toEqual([
      '2026-12-28',
      '2027-01-04',
      '2027-01-11',
    ]);
    expect(dates([weekly], { from: '2027-02-01', to: '2027-02-28' })).toHaveLength(4);
    expect(dates([weekly], { from: '2027-03-01', to: '2027-03-31' })).toHaveLength(5);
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

describe('timesIn', () => {
  const weekly = (dayOfWeek: RecurringRule['dayOfWeek'], startDate = '2026-01-01') =>
    rule({ dayOfMonth: undefined, dayOfWeek, startDate });

  it('un mes trae 4 o 5 veces el mismo día de la semana', () => {
    // Enero de 2027 va del viernes 1 al domingo 31
    expect(timesIn(weekly('SUNDAY'), '2027-01')).toBe(5);
    expect(timesIn(weekly('FRIDAY'), '2027-01')).toBe(5);
    expect(timesIn(weekly('MONDAY'), '2027-01')).toBe(4);
    // Febrero de 2027 empieza en lunes y tiene 28 días
    expect(timesIn(weekly('MONDAY'), '2027-02')).toBe(4);
    expect(timesIn(weekly('SUNDAY'), '2027-02')).toBe(4);
  });

  it('no cuenta lo anterior a su comienzo ni lo posterior a su fin', () => {
    expect(timesIn(weekly('SUNDAY', '2026-12-30'), '2026-12')).toBe(0);
    expect(timesIn({ ...weekly('SUNDAY'), endDate: '2027-01-10' }, '2027-01')).toBe(2);
    expect(timesIn(rule({ startDate: '2026-12-01' }), '2026-12')).toBe(1);
    expect(timesIn(rule({ startDate: '2027-01-01' }), '2026-12')).toBe(0);
  });
});

describe('monthToShow', () => {
  it('es este mes, o el del próximo fijo si en este ya no queda ninguno', () => {
    const next = (nextRun?: string) => rule({ nextRun });
    expect(monthToShow([next('2027-01-03')], '2026-12-30')).toBe('2027-01');
    expect(monthToShow([next('2027-01-03'), next('2026-12-31')], '2026-12-30')).toBe('2026-12');
    expect(monthToShow([next()], '2026-12-30')).toBe('2026-12');
  });
});
