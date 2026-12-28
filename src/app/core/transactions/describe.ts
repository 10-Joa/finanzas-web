import { CardAccountingMode, Transaction } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import { TX_TYPE_LABELS } from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { CardRole, cardRole, countsOnPayment } from './cards';
import { Catalog } from './catalog';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    paymentTo: (account: Value) => `Pago de ${account}`,
  },
  en: {
    paymentTo: (account: Value) => `Payment to ${account}`,
  },
});

export interface Described {
  transaction: Transaction;
  title: string;
  day: string;
  /** Cuenta; categoría, si el título es la nota; y proyecto, si se pasan. */
  detail: string;
  amount: string;
  /** Su color: el de lo que suma en los totales. Una compra con tarjeta aún no suma si cuenta al pagarla. */
  tone: 'INCOME' | 'EXPENSE' | '';
  /** Compra con tarjeta o pago de una. */
  card?: CardRole;
}

/** Un movimiento en palabras, igual en todas las pantallas. */
export function describe(
  transaction: Transaction,
  {
    accounts,
    names,
    categories,
    projects,
  }: Pick<Catalog, 'accounts' | 'names' | 'categories'> & Partial<Pick<Catalog, 'projects'>>,
  base: string | undefined,
  mode?: CardAccountingMode,
): Described {
  const { type, note, categoryId, accountId, toAccountId, amount, currency } = transaction;
  const account = (id?: string) => (id && names.get(id)) ?? '—';
  const category = categories.find(({ id }) => id === categoryId)?.name;
  const project = projects?.find(({ id }) => id === transaction.projectId)?.name;
  const where =
    type === 'TRANSFER' ? `${account(accountId)} → ${account(toAccountId)}` : account(accountId);
  const card = cardRole(transaction, accounts);
  const onPayment = countsOnPayment(mode);
  const leaves = card === 'payment' ? onPayment : type === 'EXPENSE';
  const later = card === 'purchase' && onPayment;
  return {
    transaction,
    title:
      note ??
      category ??
      (card === 'payment' ? TEXT.paymentTo(account(toAccountId)) : TX_TYPE_LABELS[type]),
    day: formatDate(transaction.date, 'day'),
    detail: [where, note && category, project].filter(Boolean).join(' · '),
    // Sin signo, lo que no cambia los totales: entre cuentas propias no se gana ni se pierde
    amount: formatMoney(leaves && !later ? -amount : amount, currency, {
      signed: (leaves && !later) || type === 'INCOME',
      symbol: currency !== base,
    }),
    tone: type === 'INCOME' ? 'INCOME' : leaves && !later ? 'EXPENSE' : '',
    card,
  };
}
