import { dayOf } from './dates';
import { totals } from './totals';

describe('sumas por moneda', () => {
  it('no mezcla monedas ni arrastra decimales', () => {
    const sum = totals(
      [
        { amount: 1.1, currency: 'PEN' },
        { amount: 2.2, currency: 'PEN' },
        { amount: 25, currency: 'USD' },
        { amount: 0, currency: 'EUR' },
      ],
      'PEN',
    );
    expect(sum.total).toBe(3.3);
    expect(sum.others).toMatch(/^y .*25\.00$/);
    expect(sum.others).not.toContain('EUR');
  });
});

it('un día que el mes no tiene es su último día', () => {
  expect(dayOf('2027-02', 31)).toBe('2027-02-28');
  expect(dayOf('2028-02', 30)).toBe('2028-02-29');
  expect(dayOf('2027-01', 5)).toBe('2027-01-05');
});
