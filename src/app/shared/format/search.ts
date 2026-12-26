/** Para buscar sin fijarse en tildes ni mayúsculas. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Si cada palabra buscada está en alguno de los textos. */
export function hasWords(texts: readonly (string | undefined)[], search: string): boolean {
  const text = plain(texts.filter(Boolean).join(' '));
  return plain(search)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
