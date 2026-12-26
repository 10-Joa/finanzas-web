import { Account } from '../../shared/api/models';

/** Dónde se puede guardar una meta: en su moneda y nunca una tarjeta. Primero las de ahorro. `keep`: una que ya tenía. */
export function savingsAccounts(
  accounts: readonly Account[],
  currency: string,
  keep?: string,
): Account[] {
  const rank = ({ type }: Account) => (type === 'SAVINGS' ? 0 : 1);
  return accounts
    .filter((one) => one.type !== 'CREDIT_CARD' && one.currency === currency)
    .filter(({ archived, id }) => !archived || id === keep)
    .sort((a, b) => rank(a) - rank(b));
}
