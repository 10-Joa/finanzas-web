import { amountProblem, writtenAmount } from './amount-rules';

describe('montos según su moneda', () => {
  it('donde no hay céntimos no se aceptan: al volver a abrirlo no se verían', () => {
    for (const currency of ['CLP', 'JPY', 'KRW', 'PYG']) {
      expect(amountProblem('1500.50', currency)?.kind, currency).toBe('cents');
      expect(amountProblem('1,500', currency), currency).toBeUndefined();
      expect(amountProblem('1500.00', currency), currency).toBeUndefined();
    }
    expect(amountProblem('1500.50', 'PEN')).toBeUndefined();
  });

  it('cero vale solo donde no se pide un monto mayor', () => {
    expect(amountProblem('0', 'PEN')?.kind).toBe('positive');
    expect(writtenAmount('0', 'PEN')).toBeUndefined();
    expect(amountProblem('', 'PEN')?.kind).toBe('required');
    expect(amountProblem('mil', 'PEN')?.kind).toBe('amount');
  });
});
