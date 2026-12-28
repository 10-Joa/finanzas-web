export type Language = 'es' | 'en';

/** Dónde se recuerda en este navegador. La misma clave que `public/theme.js`. */
export const LANGUAGE_KEY = 'finanzas.language';

/**
 * El idioma de la app. No cambia mientras la página está abierta: al elegir otro se vuelve a cargar, y así los textos son
 * constantes normales (ADR 0025).
 */
export const LANGUAGE: Language = chosen() === 'en' ? 'en' : 'es';

function chosen(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null; // El navegador lo tiene bloqueado
  }
}

/** Lo que se puede poner dentro de una frase. */
export type Value = string | number;
/** Un texto, uno con huecos, o la pareja «uno, varios». */
type Entry = string | [one: string, many: string] | ((...values: Value[]) => string);

type Same<T> = T extends string ? string : T;

/** Los textos de un archivo en todos los idiomas. Si a uno le falta una clave, no compila. */
export function texts<T extends Record<string, Entry>>(all: {
  es: T;
  en: { [Key in keyof T]: Same<T[Key]> };
}): T {
  return all[LANGUAGE] as T;
}
