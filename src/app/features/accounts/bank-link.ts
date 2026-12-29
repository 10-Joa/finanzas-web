/** A dónde lleva el enlace al banco: `bcp.com.pe`. `null` si no es una dirección segura, y entonces no se ofrece. */
export function bankHost(url: string | undefined): string | null {
  try {
    // `URL.parse` falta en navegadores de hace pocos años
    const parsed = new URL(url ?? '');
    return parsed.protocol === 'https:' ? parsed.hostname.replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}
