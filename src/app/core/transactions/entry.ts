import {
  Account,
  ExchangeRate,
  Transaction,
  TransactionInput,
  TxType,
} from '../../shared/api/models';
import { parseAmount, parseRate } from '../../shared/format/amounts';
import { formatMoney } from '../../shared/format/money';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    hasItsNotEnoughRecord: (account: Value, available: Value) =>
      `En «${account}» tienes ${available}: no alcanza. Anota antes un ingreso, o corrige su saldo inicial en Cuentas.`,
  },
  en: {
    hasItsNotEnoughRecord: (account: Value, available: Value) =>
      `“${account}” only has ${available}. Add income first, or fix its opening balance in Accounts.`,
  },
});

/** Lo que se escribe en el formulario. Los nombres son los del contrato: así cada error del servidor vuelve a su campo. */
export interface Entry {
  type: TxType;
  amount: string;
  accountId: string;
  toAccountId: string;
  toAmount: string;
  exchangeRate: string;
  date: string;
  categoryId: string;
  /** Solo si se está creando. */
  categoryName: string;
  note: string;
  projectId: string;
  pending: boolean;
}

export interface EntryContext {
  accounts: readonly Account[];
  /** Moneda del espacio. */
  base: string;
  /** El movimiento que se edita. */
  original?: Transaction;
  /** Si se puede elegir proyecto en la pantalla. */
  projects: boolean;
}

/** Qué monedas intervienen y, por eso, qué hay que preguntar. */
export function currencies(entry: Entry, { accounts, base }: EntryContext) {
  const currencyOf = (id: string) => accounts.find((account) => account.id === id)?.currency;
  const from = currencyOf(entry.accountId);
  const to = entry.type === 'TRANSFER' ? currencyOf(entry.toAccountId) : undefined;
  const asksToAmount = from !== undefined && to !== undefined && from !== to;
  /** Lo que sale en otra moneda y entra en la del espacio ya dice su tipo de cambio: no se pregunta dos veces. */
  const implied = asksToAmount && to === base;
  return { from, to, asksToAmount, implied, asksRate: !!from && from !== base && !implied };
}

const atMost8Decimals = (rate: number) => Number(rate.toFixed(8));

/**
 * El tipo de cambio que usaría el servidor ese día: el último guardado con fecha igual o anterior, directo o invertido.
 * Con la misma fecha gana el directo. `rates` viene del más reciente al más antiguo.
 */
export function suggestedRate(
  rates: readonly ExchangeRate[],
  from: string,
  base: string,
  date: string,
): number | undefined {
  const last = (source: string, target: string) =>
    rates.find(
      (rate) => rate.fromCurrency === source && rate.toCurrency === target && rate.date <= date,
    );
  const direct = last(from, base);
  const reverse = last(base, from);
  if (reverse && (!direct || reverse.date > direct.date)) {
    return atMost8Decimals(1 / reverse.rate);
  }
  return direct?.rate;
}

/** El tipo de cambio con el que se guardará, si la cuenta no está en la moneda del espacio. */
export function effectiveRate(entry: Entry, context: EntryContext): number | undefined {
  const { asksRate, implied } = currencies(entry, context);
  if (asksRate) {
    return parseRate(entry.exchangeRate) ?? undefined;
  }
  const [amount, toAmount] = [parseAmount(entry.amount), parseAmount(entry.toAmount)];
  return implied && amount && toAmount ? atMost8Decimals(toAmount / amount) : undefined;
}

/** Cuerpo de crear y de editar. Editar reemplaza el movimiento entero: lo que no se envía se pierde. */
export function toInput(entry: Entry, context: EntryContext): TransactionInput {
  const { original } = context;
  const transfer = entry.type === 'TRANSFER';
  const { asksToAmount } = currencies(entry, context);
  return {
    type: entry.type,
    date: entry.date,
    amount: parseAmount(entry.amount) ?? 0,
    accountId: entry.accountId,
    // Siempre el que se ve: al editar, sin él el servidor pondría el último guardado y cambiaría un mes ya cerrado
    exchangeRate: effectiveRate(entry, context),
    status: entry.pending ? 'PLANNED' : 'POSTED',
    note: entry.note.trim() || undefined,
    ...(transfer
      ? {
          toAccountId: entry.toAccountId,
          toAmount: asksToAmount ? (parseAmount(entry.toAmount) ?? undefined) : undefined,
        }
      : { categoryId: entry.categoryId }),
    ...projectOf(entry, context, original),
  };
}

function projectOf(
  entry: Entry,
  { projects }: EntryContext,
  original: Transaction | undefined,
): Pick<TransactionInput, 'projectId' | 'projectItemId'> {
  if (projects && entry.type === 'EXPENSE') {
    return {
      projectId: entry.projectId || undefined,
      // El trabajo es de ese proyecto: con otro ya no vale
      projectItemId:
        entry.projectId && entry.projectId === original?.projectId
          ? original.projectItemId
          : undefined,
    };
  }
  // No se ve (módulo apagado, o un ingreso de un proyecto), pero tampoco se pierde al guardar
  return original?.type === entry.type
    ? { projectId: original.projectId, projectItemId: original.projectItemId }
    : {};
}

/**
 * Lo que hay disponible en la cuenta, si no alcanza para este egreso o transferencia. Una tarjeta gasta a crédito y un
 * pendiente aún no se paga. Al editar no cuenta lo que ya había salido, y se deja guardar lo que no empeora el saldo.
 */
export function shortOf(
  entry: Pick<Entry, 'type' | 'amount' | 'accountId' | 'pending'>,
  { accounts, original }: Pick<EntryContext, 'accounts' | 'original'>,
  balances: ReadonlyMap<string, number>,
): number | undefined {
  const { accountId } = entry;
  const amount = parseAmount(entry.amount);
  const balance = balances.get(accountId);
  const card = accounts.some(({ id, type }) => id === accountId && type === 'CREDIT_CARD');
  if (entry.type === 'INCOME' || entry.pending || card || !amount || balance === undefined) {
    return undefined;
  }
  let available = balance;
  if (original?.status === 'POSTED') {
    if (original.accountId === accountId) {
      available += original.type === 'INCOME' ? -original.amount : original.amount;
    }
    if (original.toAccountId === accountId) {
      available -= original.toAmount ?? original.amount;
    }
  }
  // Sin redondear, 0.3 − 0.1 no alcanzaría para 0.2
  const left = Number((available - amount).toFixed(4));
  return left < 0 && left < balance ? available : undefined;
}

export function shortMessage(account: string, available: number, currency: string): string {
  return TEXT.hasItsNotEnoughRecord(account, formatMoney(available, currency));
}

type Known = Pick<Transaction, 'type' | 'amount' | 'date' | 'accountId'>;

/** Mismo tipo, monto, fecha y cuenta: puede ser el mismo gasto anotado dos veces. */
export function looksSame(a: Known, b: Known): boolean {
  return (
    a.type === b.type && a.amount === b.amount && a.date === b.date && a.accountId === b.accountId
  );
}

/** Si el movimiento ya tiene todo lo que se envió. Lo que uno omite y el otro trae vacío cuenta como igual. */
export function toldBy(saved: Transaction, body: TransactionInput): boolean {
  const { type, amount, date, accountId, toAccountId, toAmount, categoryId, projectId } = body;
  const sent = { type, amount, date, accountId, toAccountId, toAmount, categoryId, projectId };
  return (
    Object.entries(sent).every(
      ([key, value]) => (saved[key as keyof typeof sent] ?? null) === (value ?? null),
    ) &&
    (saved.note ?? '') === (body.note ?? '') &&
    saved.status === (body.status ?? 'POSTED')
  );
}

/**
 * Una clave por movimiento que se intenta guardar. Si la red falla no se sabe si llegó: el mismo cuerpo lleva la misma
 * clave y el servidor no lo registra dos veces. Si cambió algo, es otro movimiento y lleva otra.
 */
export class SaveAttempt {
  private body = '';
  private key = '';

  keyFor(body: object): string {
    if (!this.isRetry(body)) {
      this.body = JSON.stringify(body);
      this.key = crypto.randomUUID();
    }
    return this.key;
  }

  isRetry(body: object): boolean {
    return this.body === JSON.stringify(body);
  }
}
