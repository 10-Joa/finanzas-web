import { SchemaPath, required, validate } from '@angular/forms/signals';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    enterTheNewPassword: 'Escribe la contraseña nueva.',
    useAtLeastCharacters: (MIN_LENGTH: Value) => `Usa al menos ${MIN_LENGTH} caracteres.`,
    itsTooLongUseA: 'Es demasiado larga. Usa una más corta.',
    repeatThePassword: 'Repite la contraseña.',
    thePasswordsDontMatch: 'Las contraseñas no coinciden.',
  },
  en: {
    enterTheNewPassword: 'Enter the new password.',
    useAtLeastCharacters: (MIN_LENGTH: Value) => `Use at least ${MIN_LENGTH} characters.`,
    itsTooLongUseA: 'It’s too long. Use a shorter one.',
    repeatThePassword: 'Enter the password again.',
    thePasswordsDontMatch: 'The passwords don’t match.',
  },
});

const MIN_LENGTH = 8;
/** Límite del algoritmo de hash del backend. Son bytes: una «ñ» o una tilde ocupan dos. */
const MAX_BYTES = 72;

/** La misma regla del backend, para avisar antes de enviar. */
export function newPassword(path: SchemaPath<string>): void {
  required(path, { message: TEXT.enterTheNewPassword });
  validate(path, ({ value }) => {
    const password = value();
    if (password && password.length < MIN_LENGTH) {
      return { kind: 'short', message: TEXT.useAtLeastCharacters(MIN_LENGTH) };
    }
    return new TextEncoder().encode(password).length > MAX_BYTES
      ? { kind: 'long', message: TEXT.itsTooLongUseA }
      : undefined;
  });
}

export function repeatedPassword(path: SchemaPath<string>, original: SchemaPath<string>): void {
  required(path, { message: TEXT.repeatThePassword });
  validate(path, ({ value, valueOf }) =>
    value() && value() !== valueOf(original)
      ? { kind: 'mismatch', message: TEXT.thePasswordsDontMatch }
      : undefined,
  );
}
