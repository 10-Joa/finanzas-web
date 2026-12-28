import { SchemaPath, validate } from '@angular/forms/signals';
import { parseAmount } from '../../shared/format/amounts';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    enterAnAmountLike1: 'Escribe un monto como 1,500.00.',
    enterTheAmount: 'Escribe el monto.',
    theAmountMustBeGreater: 'El monto debe ser mayor que cero.',
  },
  en: {
    enterAnAmountLike1: 'Enter an amount like 1,500.00.',
    enterTheAmount: 'Enter the amount.',
    theAmountMustBeGreater: 'The amount must be greater than zero.',
  },
});

/** Monto opcional. `unchanged`: el texto con el que se abrió, que vale aunque sea negativo y no se pueda escribir a mano. */
export function optionalAmount(path: SchemaPath<string>, unchanged = ''): void {
  validate(path, ({ value }) =>
    value().trim() && value() !== unchanged && parseAmount(value()) === null
      ? { kind: 'amount', message: TEXT.enterAnAmountLike1 }
      : undefined,
  );
}

/** Monto obligatorio y mayor que cero. */
export function positiveAmount(path: SchemaPath<string>): void {
  validate(path, ({ value }) => amountProblem(value()));
}

export function amountProblem(text: string): { kind: string; message: string } | undefined {
  if (!text.trim()) {
    return { kind: 'required', message: TEXT.enterTheAmount };
  }
  const amount = parseAmount(text);
  if (amount === null) {
    return { kind: 'amount', message: TEXT.enterAnAmountLike1 };
  }
  return amount > 0 ? undefined : { kind: 'positive', message: TEXT.theAmountMustBeGreater };
}
