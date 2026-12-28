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

/** Junta la ficha de cada cuenta con su saldo, que vienen por separado. */
export function overview(
  accounts: readonly Account[],
  balances: readonly AccountBalance[],
): Overview {
  const byId = new Map(balances.map((balance) => [balance.accountId, balance]));
  const rows = accounts.flatMap((account): AccountRow[] => {
    const found = byId.get(account.id);
    // Sin saldo: se acaba de crear o archivar desde otro sitio, entre las dos respuestas
    if (account.archived || !found) {
      return [];
    }
    const debt = found.debt ?? 0;
    const used = account.creditLimit ? Math.round((debt / account.creditLimit) * 100) : undefined;
    return [{ ...account, balance: found.balance, balanceBase: found.balanceBase, debt, used }];
  });
  const money = rows.filter((row) => row.type !== 'CREDIT_CARD');
  // En céntimos: sumar decimales da 0.30000000000000004
  const cents = money.reduce((sum, row) => sum + Math.round((row.balanceBase ?? 0) * 100), 0);
  return {
    money,
    cards: rows.filter((row) => row.type === 'CREDIT_CARD'),
    archived: accounts.filter((account) => account.archived),
    total: cents / 100,
    excluded: money.filter((row) => row.balanceBase === undefined),
  };
}
