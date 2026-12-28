import {
  ItemStatus,
  PaymentPlanEntry,
  Project,
  ProjectItemSummary,
  ProjectStatus,
  ProjectSummary,
  Transaction,
} from '../../shared/api/models';
import { addDays, addMonths, dayOf, formatDate } from '../../shared/format/dates';
import { hasWords } from '../../shared/format/search';
import { PROJECT_STATUS } from '../../shared/format/labels';
import { listed, texts, Value } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    pending: 'Pendiente',
    partlyPaid: 'Adelanto',
    paid: 'Pagado',
    overpaid: 'Pagado de más',
    leftOnYourTasks: (missing: Value) => `${missing} que faltan de tus trabajos`,
    paymentOf: (part: Value, own: Value) => `Pago ${part} de ${own}`,
    from: (startDate: Value) => `Desde el ${startDate}`,
    until: (endDate: Value) => `Hasta el ${endDate}`,
    paidPart: (amount: Value) => `${amount} pagados`,
    plannedPart: (amount: Value) => `${amount} programados`,
    thatIs: (parts: Value) => `Son ${parts}.`,
  },
  en: {
    pending: 'Pending',
    partlyPaid: 'Partly paid',
    paid: 'Paid',
    overpaid: 'Overpaid',
    leftOnYourTasks: (missing: Value) => `${missing} left on your tasks`,
    paymentOf: (part: Value, own: Value) => `Payment ${part} of ${own}`,
    from: (startDate: Value) => `From ${startDate}`,
    until: (endDate: Value) => `Until ${endDate}`,
    paidPart: (amount: Value) => `${amount} paid`,
    plannedPart: (amount: Value) => `${amount} scheduled`,
    thatIs: (parts: Value) => `That’s ${parts}.`,
  },
});

export { PROJECT_STATUS };
export const ITEM_STATUS: Record<ItemStatus, string> = {
  PENDING: TEXT.pending,
  PARTIAL: TEXT.partlyPaid,
  PAID: TEXT.paid,
  OVER_BUDGET: TEXT.overpaid,
};

/** De menos a más avanzado. */
const STEPS: ProjectStatus[] = ['IDEA', 'PLANNED', 'IN_PROGRESS', 'DONE'];

/** Si ya se pagaron todos los trabajos. Lo pagado al proyecto en general cubre lo que les falte. */
export function itemsPaid(summary: ProjectSummary): boolean {
  const items = itemsOf(summary);
  // De uno sin presupuesto y sin pagos no se sabe cuánto falta
  const unknown = items.some(({ item, paid }) => !item.budgetAmount && paid === 0);
  const missing = items.reduce(
    (sum, { item, paid }) => sum + Math.max(0, cents(item.budgetAmount ?? 0) - cents(paid)),
    0,
  );
  return items.length > 0 && !unknown && cents(paidOutside(summary)) >= missing;
}

/** Lo que indican sus trabajos y sus pagos, sin mirar lo que se eligió a mano. */
export function detectedStatus(summary: ProjectSummary): ProjectStatus {
  const { budget, paid, plannedPayments } = summary;
  const items = itemsOf(summary).length;
  // Si sobra presupuesto no termina solo: puede faltar algo que aún no se anotó
  if (
    budget &&
    cents(paid) >= cents(budget) &&
    plannedPayments.length === 0 &&
    (items === 0 || itemsPaid(summary))
  ) {
    return 'DONE';
  }
  if (paid > 0 || plannedPayments.length > 0) {
    return 'IN_PROGRESS';
  }
  return items > 0 ? 'PLANNED' : 'IDEA';
}

/**
 * El estado que se enseña: avanza solo con los trabajos y los pagos, y a mano se puede adelantar. Es el más avanzado de los
 * dos. Se calcula cada vez, así que al eliminar un pago también retrocede. Cancelado solo se elige a mano.
 */
export function statusOf(summary: ProjectSummary): ProjectStatus {
  const { status } = summary.project;
  return isBehind(status, summary) ? detectedStatus(summary) : status;
}

/** Si va por detrás de lo que ya hay: elegirlo no serviría, volvería a avanzar solo. */
export function isBehind(status: ProjectStatus, summary: ProjectSummary): boolean {
  return status !== 'CANCELLED' && STEPS.indexOf(status) < STEPS.indexOf(detectedStatus(summary));
}

/** Los activos, después los terminados y al final los cancelados. Dentro de cada grupo, el más nuevo primero. */
export function inOrder<T extends { status: ProjectStatus }>(oldestFirst: readonly T[]): T[] {
  const place = ({ status }: T) => ['DONE', 'CANCELLED'].indexOf(status);
  return [...oldestFirst].reverse().sort((a, b) => place(a) - place(b));
}

/** Si lo buscado está en el nombre, el lugar o el responsable. */
export function matches({ name, location, responsible }: Project, search: string): boolean {
  return hasWords([name, location, responsible], search);
}

/** Todos los trabajos, con su área si tienen. */
export function itemsOf({ areas, unassignedItems }: ProjectSummary) {
  return [
    ...areas.flatMap(({ area, items }) => items.map((one) => ({ ...one, area: area.name }))),
    ...unassignedItems.map((one) => ({ ...one, area: undefined })),
  ];
}

/** En céntimos: sumar decimales deja restos. */
const cents = (amount: number) => Math.round(amount * 100);

/** Cuánto se ha pagado, de 0 a 100. Sin presupuesto no hay con qué comparar. */
export function paidPercent(paid: number, budget: number | undefined): number | undefined {
  return budget ? Math.round((paid / budget) * 1000) / 10 : undefined;
}

/** Lo que suman los presupuestos de los trabajos, sin contar el que se está editando. */
export function itemsBudget(summary: ProjectSummary, exceptId?: string): number {
  return (
    itemsOf(summary)
      .filter(({ item }) => item.id !== exceptId)
      .reduce((sum, { item }) => sum + cents(item.budgetAmount ?? 0), 0) / 100
  );
}

export interface Cost {
  paid: number;
  planned: number;
  /** Lo que les falta a los trabajos, sin contar lo ya programado. */
  missing: number;
  total: number;
}

/** Los pagos de un trabajo, hechos y programados. */
export function paymentsOf(summary: ProjectSummary, itemId: string): number {
  const paid = itemsOf(summary).find(({ item }) => item.id === itemId)?.paid ?? 0;
  return summary.plannedPayments
    .filter(({ projectItemId }) => projectItemId === itemId)
    .reduce((sum, one) => (cents(sum) + cents(one.amountBase ?? one.amount)) / 100, paid);
}

/**
 * Lo que cuesta el proyecto con lo que se sabe hoy, en las mismas cifras de sus tarjetas: lo pagado, lo programado y lo que
 * les falta a los trabajos. Un pago que no es de ningún trabajo no cubre a ninguno: no se sabe si era para él.
 * `change`: como si un trabajo costara ese monto; sin `itemId`, uno nuevo.
 */
export function costOf(
  summary: ProjectSummary,
  change?: { itemId?: string; amount: number },
): Cost {
  const paid = cents(summary.paid);
  const planned = cents(plannedSum(summary));
  const missing = itemsOf(summary).reduce(
    (sum, { item }) => {
      const budget = item.id === change?.itemId ? change.amount : (item.budgetAmount ?? 0);
      return sum + Math.max(0, cents(budget) - cents(paymentsOf(summary, item.id)));
    },
    change && !change.itemId ? cents(change.amount) : 0,
  );
  return {
    paid: paid / 100,
    planned: planned / 100,
    missing: missing / 100,
    total: (paid + planned + missing) / 100,
  };
}

/** De qué se compone, para poder sumarlo a mano. */
export function costParts({ paid, planned, missing }: Cost, money: (n: number) => string): string {
  const parts = [
    paid > 0 && TEXT.paidPart(money(paid)),
    planned > 0 && TEXT.plannedPart(money(planned)),
    missing > 0 && TEXT.leftOnYourTasks(money(missing)),
  ].filter((part) => part !== false);
  return parts.length > 1 ? TEXT.thatIs(listed(parts)) : '';
}

/** Lo pagado que no es de ningún trabajo. */
export function paidOutside(summary: ProjectSummary): number {
  const inItems = itemsOf(summary).reduce((sum, { paid }) => sum + cents(paid), 0);
  return (cents(summary.paid) - inItems) / 100;
}

/** Cómo quedaría un trabajo tras ese pago. La regla es la del servidor. */
export function statusAfter(
  { item, paid }: Pick<ProjectItemSummary, 'item' | 'paid'>,
  amount: number,
): { status: ItemStatus; paid: number } {
  const total = cents(paid) + cents(amount);
  const budget = cents(item.budgetAmount ?? 0);
  const status =
    total === 0
      ? 'PENDING'
      : budget === 0 || total === budget
        ? 'PAID'
        : total < budget
          ? 'PARTIAL'
          : 'OVER_BUDGET';
  return { status, paid: total / 100 };
}

/** Lo programado, en la moneda del espacio. */
export function plannedSum({ plannedPayments }: ProjectSummary): number {
  return plannedPayments.reduce((sum, one) => sum + cents(one.amountBase ?? one.amount), 0) / 100;
}

/**
 * Lo que falta pagar, en dos partes que lo suman: lo programado y lo que aún no tiene fecha. `excess`: lo programado que pasa
 * del presupuesto. Sin presupuesto, o ya pagado entero, solo queda lo programado.
 */
export function pending(summary: ProjectSummary): {
  total: number;
  planned: number;
  free: number;
  excess: number;
} {
  const planned = cents(plannedSum(summary));
  const left = Math.max(0, cents(summary.remaining ?? 0));
  return {
    total: Math.max(planned, left) / 100,
    planned: planned / 100,
    free: Math.max(0, left - planned) / 100,
    excess: summary.remaining === undefined ? 0 : Math.max(0, planned - left) / 100,
  };
}

/** Filas seguidas del mismo mes, con su nombre. Conserva el orden. */
export function byMonth<T extends { transaction: Transaction }>(
  rows: readonly T[],
): { name: string; rows: T[] }[] {
  const months = new Map<string, T[]>();
  for (const row of rows) {
    const month = row.transaction.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), row]);
  }
  return [...months].map(([month, own]) => ({ name: formatDate(month, 'month'), rows: own }));
}

/** «Pago 3 de 4» de cada pago de un trabajo, por fecha. Con uno solo no hace falta decirlo. */
export function numbered(payments: readonly Transaction[]): Map<string, string> {
  const names = new Map<string, string>();
  const spent = payments.filter(({ type, projectItemId }) => type === 'EXPENSE' && projectItemId);
  for (const itemId of new Set(spent.map(({ projectItemId }) => projectItemId))) {
    const own = spent
      .filter(({ projectItemId }) => projectItemId === itemId)
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    if (own.length > 1) {
      own.forEach(({ id }, i) => names.set(id, TEXT.paymentOf(i + 1, own.length)));
    }
  }
  return names;
}

export type Every = 'WEEK' | 'FORTNIGHT' | 'MONTH';

/** Reparte un total en pagos iguales. Los céntimos que sobran van en el último. */
export function splitPayments(
  total: number,
  count: number,
  first: string,
  every: Every,
): PaymentPlanEntry[] {
  const each = Math.floor(cents(total) / count);
  const day = Number(first.slice(8));
  return Array.from({ length: count }, (_, i) => ({
    amount: (i < count - 1 ? each : cents(total) - each * (count - 1)) / 100,
    date:
      every === 'MONTH'
        ? dayOf(addMonths(first.slice(0, 7), i), day)
        : addDays(first, i * (every === 'WEEK' ? 7 : 14)),
  }));
}

/** `16 nov – 27 dic 2026`, `Desde el 16 nov 2026` o `Hasta el 27 dic 2026`. */
export function period({ startDate, endDate }: Pick<Project, 'startDate' | 'endDate'>): string {
  if (startDate && endDate) {
    const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
    return `${formatDate(startDate, sameYear ? 'day' : 'short')} – ${formatDate(endDate, 'short')}`;
  }
  return startDate
    ? TEXT.from(formatDate(startDate, 'short'))
    : endDate
      ? TEXT.until(formatDate(endDate, 'short'))
      : '';
}
