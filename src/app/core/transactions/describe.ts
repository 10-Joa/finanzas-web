import { Transaction } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import { TX_TYPE_LABELS } from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { Catalog } from './catalog';

export interface Described {
  transaction: Transaction;
  title: string;
  day: string;
  /** Cuenta; categoría, si el título es la nota; y proyecto, si se pasan. */
  detail: string;
  amount: string;
}

/** Un movimiento en palabras, igual en todas las pantallas. */
export function describe(
  transaction: Transaction,
  {
    names,
    categories,
    projects,
  }: Pick<Catalog, 'names' | 'categories'> & Partial<Pick<Catalog, 'projects'>>,
  base: string | undefined,
): Described {
  const { type, note, categoryId, accountId, toAccountId, amount, currency } = transaction;
  const account = (id?: string) => (id && names.get(id)) ?? '—';
  const category = categories.find(({ id }) => id === categoryId)?.name;
  const project = projects?.find(({ id }) => id === transaction.projectId)?.name;
  const where =
    type === 'TRANSFER' ? `${account(accountId)} → ${account(toAccountId)}` : account(accountId);
  return {
    transaction,
    title: note ?? category ?? TX_TYPE_LABELS[type],
    day: formatDate(transaction.date, 'day'),
    detail: [where, note && category, project].filter(Boolean).join(' · '),
    // Entre cuentas propias no se gana ni se pierde: va sin signo
    amount: formatMoney(type === 'EXPENSE' ? -amount : amount, currency, {
      signed: type !== 'TRANSFER',
      symbol: currency !== base,
    }),
  };
}
