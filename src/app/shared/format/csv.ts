import { texts } from '../i18n/language';

const TEXT = texts({
  es: { transactions: 'movimientos', to: 'a' },
  en: { transactions: 'transactions', to: 'to' },
});

/** El CSV como archivo. Al leer la respuesta como texto se pierde la marca del principio, y sin ella Excel rompe las tildes. */
export function csvFile(text: string): Blob {
  return new Blob([`\ufeff${text.replace(/^\ufeff/, '')}`], { type: 'text/csv;charset=utf-8' });
}

/** `movimientos-2026-07-a-2026-12.csv`. */
export function csvName({ from, to }: { from: string; to: string }): string {
  const [first, last] = [from.slice(0, 7), to.slice(0, 7)];
  return `${TEXT.transactions}-${first === last ? first : `${first}-${TEXT.to}-${last}`}.csv`;
}

/** Lo guarda en las descargas del navegador. */
export function download(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari aún la está leyendo cuando `click()` termina
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
