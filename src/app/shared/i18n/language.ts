export type Language = 'es' | 'en';

/** Dónde se recuerda en este navegador. Lo lee `public/theme.js`, que también mira el idioma del navegador la primera vez. */
export const LANGUAGE_KEY = 'finanzas.language';

/**
 * El idioma de la app. No cambia mientras la página está abierta: al elegir otro se vuelve a cargar, y así los textos son
 * constantes normales (ADR 0025).
 */
export const LANGUAGE: Language =
  (document.documentElement.dataset['language'] ?? stored()) === 'en' ? 'en' : 'es';

/** Por si `theme.js` no se cargó: sin esto, una cuenta en inglés volvería a cargar la app sin fin. */
function stored(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

/** `Casa, Negocio y Viaje`. En inglés, `Casa, Negocio, and Viaje`. */
export const listed = (names: readonly string[]): string =>
  new Intl.ListFormat(LANGUAGE, { type: 'conjunction' }).format(names);

/** `16.9 %`. En inglés va junto: `16.9%`. */
export const PERCENT = LANGUAGE === 'en' ? '%' : ' %';

/** Lo que se puede poner dentro de una frase. */
export type Value = string | number;
/** Un texto, uno con huecos, o la pareja «uno, varios». */
type Entry = string | [one: string, many: string] | ((...values: Value[]) => string);

type Same<T> = T extends string ? string : T;

/** `1 cuenta` · `3 cuentas`. */
export const counted = (count: number, [one, many]: [one: string, many: string]): string =>
  `${count} ${count === 1 ? one : many}`;

/** Los textos de un archivo en todos los idiomas. Si a uno le falta una clave, no compila. */
export function texts<T extends Record<string, Entry>>(all: {
  es: T;
  en: { [Key in keyof T]: Same<T[Key]> };
}): T {
  return all[LANGUAGE] as T;
}
