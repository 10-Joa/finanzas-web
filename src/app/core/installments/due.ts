import { Installment, InstallmentPlan } from '../../shared/api/models';

export interface Due {
  plan: InstallmentPlan;
  installment: Installment;
  overdue: boolean;
}

/** Cuotas sin pagar que vencen hasta ese día, primero la más antigua. `from`: sin las anteriores. */
export function dueUntil(
  plans: readonly InstallmentPlan[],
  { from = '', to, today }: { from?: string; to: string; today: string },
): Due[] {
  return plans
    .flatMap((plan) =>
      plan.installments
        .filter(({ status, dueDate }) => status === 'PENDING' && dueDate >= from && dueDate <= to)
        .map((installment) => ({ plan, installment, overdue: installment.dueDate < today })),
    )
    .sort((a, b) => a.installment.dueDate.localeCompare(b.installment.dueDate));
}
