import { InstallmentPlan } from '../../shared/api/models';

/** Con cuántos decimales se cuenta en esa moneda: 2 en soles, 0 en pesos chilenos. */
const digitsOf = (currency: string) =>
  new Intl.NumberFormat('es', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;

export interface Estimate {
  payment: number;
  /** Sin interés, la última absorbe el redondeo. Falta con interés: cambia en céntimos. */
  last?: number;
}

/** Lo mismo que calculará el servidor (`ScheduleGenerator`), para verlo antes de crear el plan. */
export function estimate(
  principal: number,
  count: number,
  currency: string,
  annualRate = 0,
): Estimate {
  const unit = 10 ** digitsOf(currency);
  if (annualRate === 0) {
    // En unidades enteras: con decimales, 3400 − 5 × 566.67 no da 566.65 exacto
    const all = Math.round(principal * unit);
    const part = Math.round(all / count);
    return { payment: part / unit, last: (all - part * (count - 1)) / unit };
  }
  const monthly = Math.expm1(Math.log1p(annualRate) / 12);
  const payment = (principal * monthly) / (1 - (1 + monthly) ** -count);
  return { payment: Math.round(payment * unit) / unit };
}

const nextDue = ({ installments }: InstallmentPlan) =>
  installments.find(({ status }) => status === 'PENDING')?.dueDate ?? '';

/** Primero la que vence antes; las terminadas, al final. */
export function byUrgency(plans: readonly InstallmentPlan[]): InstallmentPlan[] {
  return plans.toSorted((a, b) =>
    a.status === b.status
      ? nextDue(a).localeCompare(nextDue(b)) || a.description.localeCompare(b.description, 'es')
      : a.status === 'ACTIVE'
        ? -1
        : 1,
  );
}

export const paidCount = ({ installments }: InstallmentPlan) =>
  installments.filter(({ status }) => status === 'PAID').length;
