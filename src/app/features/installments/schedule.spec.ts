import { Installment, InstallmentPlan } from '../../shared/api/models';
import { dueUntil, outsideInstallments, payable } from '../../core/installments/due';
import { byUrgency, estimate, paidCount } from './schedule';

const installment = (number: number, dueDate: string, paid = false): Installment => ({
  number,
  dueDate,
  estimatedAmount: 100,
  status: paid ? 'PAID' : 'PENDING',
});
const plan = (id: string, installments: Installment[]): InstallmentPlan => ({
  id,
  description: id,
  cardAccountId: 'visa',
  principalAmount: 300,
  pendingPrincipal: 300,
  installmentsCount: installments.length,
  interestType: 'NONE',
  firstDueDate: installments[0].dueDate,
  status: installments.every(({ status }) => status === 'PAID') ? 'DONE' : 'ACTIVE',
  installments,
});

describe('cuota estimada', () => {
  it('sin interés reparte en partes iguales y la última absorbe el redondeo', () => {
    expect(estimate(3400, 6, 'PEN')).toEqual({ payment: 566.67, last: 566.65 });
    expect(estimate(300, 3, 'PEN')).toEqual({ payment: 100, last: 100 });
    expect(estimate(99.9, 1, 'PEN')).toEqual({ payment: 99.9, last: 99.9 });
  });

  it('redondea a los decimales de la moneda', () => {
    expect(estimate(1000, 3, 'CLP')).toEqual({ payment: 333, last: 334 });
  });

  it('con interés usa la tasa efectiva anual, como el servidor', () => {
    // i = 1.24^(1/12) − 1 = 1.80876 %; cuota = 1200·i / (1 − (1+i)^−12)
    expect(estimate(1200, 12, 'PEN', 0.24)).toEqual({ payment: 112.14 });
  });
});

describe('orden de los planes', () => {
  it('primero el que vence antes; los terminados, al final', () => {
    const done = plan('hecho', [installment(1, '2026-01-10', true)]);
    const later = plan('luego', [installment(1, '2026-12-05', true), installment(2, '2027-02-05')]);
    const soon = plan('pronto', [installment(1, '2027-01-05')]);
    expect(byUrgency([done, later, soon]).map(({ id }) => id)).toEqual([
      'pronto',
      'luego',
      'hecho',
    ]);
    expect(paidCount(later)).toBe(1);
  });
});

describe('cuotas que vencen', () => {
  const plans = [
    plan('a', [
      installment(1, '2026-10-15', true),
      installment(2, '2026-11-15'),
      installment(3, '2026-12-31'),
      installment(4, '2027-01-15'),
    ]),
    plan('b', [installment(1, '2026-12-10')]),
  ];
  const numbers = (range: Parameters<typeof dueUntil>[1]) =>
    dueUntil(plans, range).map(
      (due) => `${due.plan.id}${due.installment.number}${due.overdue ? ' vencida' : ''}`,
    );

  it('sin pagar, hasta ese día y con las atrasadas, la más antigua primero', () => {
    expect(numbers({ to: '2026-12-31', today: '2026-12-10' })).toEqual(['a2 vencida', 'b1', 'a3']);
  });

  it('con `from` quedan fuera las anteriores', () => {
    expect(numbers({ from: '2027-01-01', to: '2027-01-31', today: '2026-12-10' })).toEqual(['a4']);
  });
});

describe('cuotas de un pago de la tarjeta', () => {
  const late = plan('late', [installment(1, '2026-11-15'), installment(2, '2027-01-15')]);
  const later = plan('later', [installment(1, '2027-02-15'), installment(2, '2027-03-15')]);
  const offered = (plans: InstallmentPlan[], outside: number) =>
    payable(plans, { to: '2026-12-31', today: '2026-12-24', outside }).map(
      ({ due, likely }) => `${due.plan.id} ${due.installment.number}${likely ? ' sí' : ''}`,
    );

  it('propone lo que vence hasta fin de mes, y ofrece la siguiente de los demás', () => {
    expect(offered([late, later], 0)).toEqual(['late 1 sí', 'later 1']);
  });

  it('adelanta la siguiente solo si no hay nada más que pagar', () => {
    expect(offered([later], 0)).toEqual(['later 1 sí']);
    expect(offered([later], 120)).toEqual(['later 1']);
  });

  it('fuera de cuotas queda lo que no es de ningún plan, nunca menos de cero', () => {
    expect(outsideInstallments(-720.1, [late, later])).toBe(120.1);
    expect(outsideInstallments(-100, [late, later])).toBe(0);
  });
});
