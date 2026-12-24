import { formatDate, todayIn } from './dates';
import { MoneyPipe, formatMoney } from './money';

/** `Intl` separa el símbolo con un espacio que no se parte. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('Dinero', () => {
  it('usa el símbolo de la moneda indicada', () => {
    expect(plain(formatMoney(4200, 'PEN'))).toBe('S/ 4,200.00');
    expect(plain(formatMoney(1914.72, 'USD'))).toBe('$ 1,914.72');
    expect(formatMoney(10, 'EUR')).toContain('€');
  });

  it('cambia céntimos, signo y símbolo', () => {
    expect(plain(formatMoney(3490.4, 'PEN', { cents: false }))).toBe('S/ 3,490');
    expect(formatMoney(100, 'PEN', { signed: true, symbol: false })).toBe('+100.00');
    expect(formatMoney(-35, 'PEN', { signed: true, symbol: false })).toBe('−35.00');
    expect(formatMoney(0, 'PEN', { signed: true, symbol: false })).toBe('0.00');
    expect(formatMoney(-0.3, 'PEN', { cents: false, symbol: false })).toBe('0');
  });

  it('respeta las monedas sin céntimos', () => {
    expect(formatMoney(1500, 'CLP', { symbol: false })).toBe('1,500');
  });

  it('muestra «—» cuando el API no envía el monto, y 0 cuando es 0', () => {
    const pipe = new MoneyPipe();
    expect(pipe.transform(undefined, 'PEN')).toBe('—');
    expect(plain(pipe.transform(0, 'PEN'))).toBe('S/ 0.00');
  });
});

describe('Fechas de negocio', () => {
  it('no cambian de día por la zona horaria', () => {
    expect(formatDate('2026-12-01', 'full')).toBe('1 de diciembre de 2026');
    expect(formatDate('2026-12-01', 'month')).toBe('Diciembre 2026');
    expect(formatDate('2026-12', 'month')).toBe('Diciembre 2026');
  });

  it('se escriben como en el diseño', () => {
    expect(formatDate('2026-12-15')).toBe('15 dic');
    expect(formatDate('2026-12-13', 'weekday')).toBe('Dom 13');
  });

  it('«hoy» es el del espacio, no el del dispositivo', () => {
    const instant = new Date('2026-12-24T03:30:00Z');
    expect(todayIn('America/Lima', instant)).toBe('2026-12-23');
    expect(todayIn('Europe/Madrid', instant)).toBe('2026-12-24');
  });
});
