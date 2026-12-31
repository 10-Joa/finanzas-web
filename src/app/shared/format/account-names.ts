import { Account, CustomAccountType } from '../api/models';
import { ACCOUNT_TYPE_LABELS } from './labels';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    other: 'Otro',
  },
  en: {
    other: 'Other',
  },
});

/** `Cuenta de ahorro`, o el nombre del tipo que creó la persona. */
export function accountTypeName(
  { type, customTypeId }: Pick<Account, 'type' | 'customTypeId'>,
  types: readonly CustomAccountType[],
): string {
  return type === 'CUSTOM'
    ? (types.find(({ id }) => id === customTypeId)?.name ?? TEXT.other)
    : ACCOUNT_TYPE_LABELS[type];
}

/**
 * Cómo nombrar cada cuenta donde solo se ve su nombre: si otra se llama igual, con su tipo y moneda, como
 * `Interbank (Cuenta de ahorro PEN)`. Es la misma forma que usan el CSV y la importación. La segunda moneda de una tarjeta se
 * llama igual que ella: basta con `Visa` y `Visa (USD)`.
 */
export function accountLabels(
  accounts: readonly Account[],
  types: readonly CustomAccountType[],
): Map<string, string> {
  const key = (account: Account) => account.name.toLowerCase();
  return new Map(
    accounts.map((account) => [
      account.id,
      accounts.some(
        (other) =>
          other.id !== account.id &&
          key(other) === key(account) &&
          other.mainCardId !== account.id &&
          account.mainCardId !== other.id,
      )
        ? `${account.name} (${accountTypeName(account, types)} ${account.currency})`
        : account.mainCardId
          ? `${account.name} (${account.currency})`
          : account.name,
    ]),
  );
}
