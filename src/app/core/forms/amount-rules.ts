import { SchemaPath, validate } from '@angular/forms/signals';
import { parseAmount } from '../../shared/format/amounts';

/** Monto opcional. `unchanged`: el texto con el que se abrió, que vale aunque sea negativo y no se pueda escribir a mano. */
export function optionalAmount(path: SchemaPath<string>, unchanged = ''): void {
  validate(path, ({ value }) =>
    value().trim() && value() !== unchanged && parseAmount(value()) === null
      ? { kind: 'amount', message: 'Escribe un monto como 1,500.00.' }
      : undefined,
  );
}

/** Monto obligatorio y mayor que cero. */
export function positiveAmount(path: SchemaPath<string>): void {
  validate(path, ({ value }) => amountProblem(value()));
}

export function amountProblem(text: string): { kind: string; message: string } | undefined {
  if (!text.trim()) {
    return { kind: 'required', message: 'Escribe el monto.' };
  }
  const amount = parseAmount(text);
  if (amount === null) {
    return { kind: 'amount', message: 'Escribe un monto como 1,500.00.' };
  }
  return amount > 0
    ? undefined
    : { kind: 'positive', message: 'El monto debe ser mayor que cero.' };
}
