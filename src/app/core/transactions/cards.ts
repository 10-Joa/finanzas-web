import { Account, CardAccountingMode, Transaction } from '../../shared/api/models';

export type CardRole = 'purchase' | 'payment';

/** Comprar con una tarjeta, o pagarla con dinero propio. El criterio es el del servidor: `R2dbcReportQuery`. */
export function cardRole(
  { type, accountId, toAccountId }: Pick<Transaction, 'type' | 'accountId' | 'toAccountId'>,
  accounts: readonly Pick<Account, 'id' | 'type'>[],
): CardRole | undefined {
  const isCard = (id?: string) =>
    accounts.some((account) => account.id === id && account.type === 'CREDIT_CARD');
  if (type === 'TRANSFER') {
    return isCard(toAccountId) && !isCard(accountId) ? 'payment' : undefined;
  }
  return type === 'EXPENSE' && isCard(accountId) ? 'purchase' : undefined;
}

/** Con «al pagar», lo que cuenta como egreso es el pago de la tarjeta; con «al comprar», cada compra. */
export const countsOnPayment = (mode: CardAccountingMode | undefined) => mode !== 'ON_PURCHASE';

/** Una compra (o devolución) que, con «al pagar», solo cambia lo que se debe. Se ve en la tarjeta, no entre los movimientos. */
export function staysOnCard(
  { type, status, accountId }: Transaction,
  accounts: readonly Pick<Account, 'id' | 'type'>[],
  mode: CardAccountingMode | undefined,
): boolean {
  return (
    status === 'POSTED' &&
    type !== 'TRANSFER' &&
    countsOnPayment(mode) &&
    accounts.some(({ id, type }) => id === accountId && type === 'CREDIT_CARD')
  );
}
