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

/** De lo que se debe en una tarjeta, lo que no está en cuotas. */
export function outsideInstallments(balance: number, plans: readonly InstallmentPlan[]): number {
  const inPlans = plans.reduce((sum, { pendingPrincipal }) => sum + pendingPrincipal, 0);
  return Math.max(0, Math.round((-balance - inPlans) * 100) / 100);
}

/**
 * Las cuotas que pueden ir en un pago de la tarjeta: las que vencen hasta fin de ese mes y, si un plan no tiene
 * ninguna, su siguiente. `likely`: las que se proponen; sin nada más que pagar, también la siguiente.
 */
export function payable(
  plans: readonly InstallmentPlan[],
  { to, today, outside }: { to: string; today: string; outside: number },
): { due: Due; likely: boolean }[] {
  const now = dueUntil(plans, { to, today });
  const next = plans
    .filter((plan) => !now.some((due) => due.plan === plan))
    .flatMap((plan) => dueUntil([plan], { to: '9999-12-31', today }).slice(0, 1));
  const onlyNext = now.length === 0 && outside === 0;
  return [
    ...now.map((due) => ({ due, likely: true })),
    ...next.map((due) => ({ due, likely: onlyNext })),
  ];
}
