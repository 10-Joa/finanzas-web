/** A dónde lleva el enlace al banco: `bcp.com.pe`. `null` si no es una dirección segura, y entonces no se ofrece. */
export function bankHost(url: string | undefined): string | null {
  const parsed = url ? URL.parse(url) : null;
  return parsed?.protocol === 'https:' ? parsed.hostname.replace(/^www\./, '') : null;
}
