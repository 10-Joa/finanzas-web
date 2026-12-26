import { expect, it } from 'vitest';
import { savedIn, savedInAll } from './saved';

const put = (date: string, amount: number) => ({ id: `${date} ${amount}`, date, amount });

it('suma lo aportado y resta lo retirado de ese mes', () => {
  const all = [put('2026-12-31', 0.1), put('2026-12-01', 0.2), put('2026-11-30', 50)];
  expect(savedIn(all, '2026-12')).toBe(0.3);
  expect(savedIn([...all, put('2026-12-10', -1)], '2026-12')).toBe(-0.7);
});

it('convierte a la moneda del espacio y dice lo que no puede convertir', () => {
  const rates = [
    {
      id: 'r',
      fromCurrency: 'USD',
      toCurrency: 'PEN',
      rate: 3.7,
      date: '2026-12-20',
      source: 'MANUAL' as const,
    },
  ];
  const goals = [
    { currency: 'PEN', contributions: [put('2026-12-05', 100)] },
    { currency: 'USD', contributions: [put('2026-12-05', 10)] },
    { currency: 'EUR', contributions: [put('2026-12-05', 10)] },
    // Sin aportes ese mes: no falta nada
    { currency: 'GBP', contributions: [put('2026-11-05', 10)] },
  ];
  expect(savedInAll(goals, '2026-12', rates, 'PEN')).toEqual({ amount: 137, missing: ['EUR'] });
});
