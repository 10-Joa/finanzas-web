import { SchemaPath, required, validate } from '@angular/forms/signals';

const MIN_LENGTH = 8;
/** Límite del algoritmo de hash del backend. Son bytes: una «ñ» o una tilde ocupan dos. */
const MAX_BYTES = 72;

/** La misma regla del backend, para avisar antes de enviar. */
export function newPassword(path: SchemaPath<string>): void {
  required(path, { message: 'Escribe la contraseña nueva.' });
  validate(path, ({ value }) => {
    const password = value();
    if (password && password.length < MIN_LENGTH) {
      return { kind: 'short', message: `Usa al menos ${MIN_LENGTH} caracteres.` };
    }
    return new TextEncoder().encode(password).length > MAX_BYTES
      ? { kind: 'long', message: 'Es demasiado larga. Usa una más corta.' }
      : undefined;
  });
}

export function repeatedPassword(path: SchemaPath<string>, original: SchemaPath<string>): void {
  required(path, { message: 'Repite la contraseña.' });
  validate(path, ({ value, valueOf }) =>
    value() && value() !== valueOf(original)
      ? { kind: 'mismatch', message: 'Las contraseñas no coinciden.' }
      : undefined,
  );
}
