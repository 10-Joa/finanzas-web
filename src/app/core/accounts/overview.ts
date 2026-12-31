import { Account, AccountBalance } from '../../shared/api/models';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    quoted: (account: Value) => `«${account}»`,
    theTotalDoesntIncludeThe: (names: Value, currencies: Value, base: Value) =>
      `El total no incluye ${names}: falta el tipo de cambio de ${currencies} a ${base}.`,
  },
  en: {
    quoted: (account: Value) => `“${account}”`,
    theTotalDoesntIncludeThe: (names: Value, currencies: Value, base: Value) =>
      `The total doesn’t include ${names} because there’s no exchange rate from ${currencies} to ${base}.`,
  },
});

export interface AccountRow extends Account {
  balance: number;
  /** En la moneda del espacio. Falta si no hay tipo de cambio. */
  balanceBase?: number;
  debt: number;
  /** Porcentaje del límite usado. Falta si la tarjeta no tiene límite. */
  used?: number;
  /** Lo mismo en la segunda moneda de la tarjeta, si acepta otra. */
  extra?: Omit<AccountRow, 'extra' | 'used' | 'debtBase'>;
  /** Lo que se debe en las dos monedas, en la del espacio. Falta si no hay tipo de cambio. */
  debtBase?: number;
}

export interface Overview {
  money: AccountRow[];
  cards: AccountRow[];
  archived: Account[];
  /** Suma de efectivo, bancos y ahorro, en la moneda del espacio. */
  total: number;
  /** Las que no están en el total por no tener tipo de cambio. */
  excluded: AccountRow[];
}

/** Por qué el total no incluye algunas cuentas. `nameOf`: cómo se llama cada una en pantalla. */
export function missingRates(
  excluded: readonly AccountRow[],
  base: string,
  nameOf: (account: Account) => string,
): string {
  const names = excluded.map((account) => TEXT.quoted(nameOf(account))).join(', ');
  const currencies = [...new Set(excluded.map(({ currency }) => currency))].join(', ');
  return TEXT.theTotalDoesntIncludeThe(names, currencies, base);
}

/** El saldo inicial con el que una cuenta pasa a tener `target`, sin tocar sus movimientos. En céntimos. */
export function openingFor(target: number, opening: number, balance: number): number {
  const cents = (amount: number) => Math.round(amount * 100);
  return (cents(target) - (cents(balance) - cents(opening))) / 100;
}

/**
 * Junta la ficha de cada cuenta con su saldo, que vienen por separado. La segunda moneda de una tarjeta va dentro de ella.
 * `base`: la moneda del espacio.
 */
export function overview(
  accounts: readonly Account[],
  balances: readonly AccountBalance[],
  base?: string,
): Overview {
  const byId = new Map(balances.map((balance) => [balance.accountId, balance]));
  const rows = accounts.flatMap((account): AccountRow[] => {
    const found = byId.get(account.id);
    // Sin saldo: se acaba de crear o archivar desde otro sitio, entre las dos respuestas
    if (account.archived || !found) {
      return [];
    }
    const { balance, balanceBase, debt = 0 } = found;
    return [{ ...account, balance, balanceBase, debt }];
  });
  const cards = rows
    .filter((row) => row.type === 'CREDIT_CARD' && !row.mainCardId)
    .map((card): AccountRow => {
      const extra = rows.find((row) => row.mainCardId === card.id);
      return { ...card, extra, used: usedOf(card, extra, base), debtBase: debtOf(card, extra) };
    });
  const money = rows.filter((row) => row.type !== 'CREDIT_CARD');
  // En céntimos: sumar decimales da 0.30000000000000004
  const cents = money.reduce((sum, row) => sum + Math.round((row.balanceBase ?? 0) * 100), 0);
  return {
    money,
    cards,
    archived: accounts.filter((account) => account.archived && !account.mainCardId),
    total: cents / 100,
    excluded: money.filter((row) => row.balanceBase === undefined),
  };
}

/** Un saldo a favor en una moneda no paga la deuda de la otra. */
function debtOf(card: AccountRow, extra: AccountRow | undefined): number | undefined {
  const parts = [card, ...(extra ? [extra] : [])].map(({ debt, balanceBase }) =>
    debt > 0 ? balanceBase && -balanceBase : 0,
  );
  return parts.includes(undefined)
    ? undefined
    : parts.reduce<number>((sum, part) => sum + Math.round((part ?? 0) * 100), 0) / 100;
}

/** El límite es uno para las dos monedas. Sin tipo de cambio, solo cuenta la primera. */
function usedOf(
  card: AccountRow,
  extra: AccountRow | undefined,
  base: string | undefined,
): number | undefined {
  if (!card.creditLimit) {
    return undefined;
  }
  // Cuánto vale en la moneda del espacio una unidad de la de la tarjeta
  const unit =
    card.currency === base
      ? 1
      : card.balance && card.balanceBase && card.balanceBase / card.balance;
  const inBase = extra?.debt && extra.balanceBase ? -extra.balanceBase : 0;
  const debt = card.debt + (unit ? inBase / unit : 0);
  return Math.round((debt / card.creditLimit) * 100);
}
