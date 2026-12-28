import { SchemaPath, validate } from '@angular/forms/signals';
import { parseAmount } from '../../shared/format/amounts';
import { hasCents } from '../../shared/format/money';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    enterAnAmountLike1: 'Escribe un monto como 1,500.00.',
    enterTheAmount: 'Escribe el monto.',
    theAmountMustBeGreater: 'El monto debe ser mayor que cero.',
    noCents: (currency: Value) => `En ${currency} no hay céntimos. Escribe un monto sin decimales.`,
  },
  en: {
    enterAnAmountLike1: 'Enter an amount like 1,500.00.',
    enterTheAmount: 'Enter an amount.',
    theAmountMustBeGreater: 'The amount must be greater than zero.',
    noCents: (currency: Value) => `${currency} doesn’t use cents. Enter a whole amount.`,
  },
});

/** Monto opcional. `unchanged`: el texto con el que se abrió, que vale aunque sea negativo y no se pueda escribir a mano. */
export function optionalAmount(
  path: SchemaPath<string>,
  currency: () => string,
  unchanged = '',
): void {
  validate(path, ({ value }) =>
    value().trim() && value() !== unchanged ? writtenAmount(value(), currency()) : undefined,
  );
}

/** Monto obligatorio y mayor que cero. */
export function positiveAmount(path: SchemaPath<string>, currency: () => string): void {
  validate(path, ({ value }) => amountProblem(value(), currency()));
}

interface Problem {
  kind: string;
  message: string;
}

export function amountProblem(text: string, currency: string): Problem | undefined {
  if (!text.trim()) {
    return { kind: 'required', message: TEXT.enterTheAmount };
  }
  return (
    writtenAmount(text, currency) ??
    (parseAmount(text) === 0
      ? { kind: 'positive', message: TEXT.theAmountMustBeGreater }
      : undefined)
  );
}

/** Que se entienda y quepa en su moneda. Cero vale. */
export function writtenAmount(text: string, currency: string): Problem | undefined {
  const amount = parseAmount(text);
  if (amount === null) {
    return { kind: 'amount', message: TEXT.enterAnAmountLike1 };
  }
  return currency && !Number.isInteger(amount) && !hasCents(currency)
    ? { kind: 'cents', message: TEXT.noCents(currency) }
    : undefined;
}
