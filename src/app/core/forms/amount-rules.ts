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
