import { Transaction } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import { TX_TYPE_LABELS } from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { Catalog } from './catalog';

export interface Described {
  transaction: Transaction;
  title: string;
  day: string;
  /** Cuenta y, si el título es la nota, categoría. */
  detail: string;
  amount: string;
}

/** Un movimiento en palabras, igual en todas las pantallas. */
export function describe(
  transaction: Transaction,
  { names, categories }: Pick<Catalog, 'names' | 'categories'>,
  base: string | undefined,
): Described {
  const { type, note, categoryId, accountId, toAccountId, amount, currency } = transaction;
  const account = (id?: string) => (id && names.get(id)) ?? '—';
  const category = categories.find(({ id }) => id === categoryId)?.name;
  const where =
    type === 'TRANSFER' ? `${account(accountId)} → ${account(toAccountId)}` : account(accountId);
  return {
    transaction,
    title: note ?? category ?? TX_TYPE_LABELS[type],
    day: formatDate(transaction.date, 'day'),
    detail: [where, note && category].filter(Boolean).join(' · '),
    // Entre cuentas propias no se gana ni se pierde: va sin signo
    amount: formatMoney(type === 'EXPENSE' ? -amount : amount, currency, {
      signed: type !== 'TRANSFER',
      symbol: currency !== base,
    }),
  };
}
