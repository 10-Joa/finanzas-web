const LIMIT = 5_000;

/** Si se llega a la web de la app. Si tampoco se llega a ella, lo que falla es la conexión y no el servidor. */
export async function siteReachable(): Promise<boolean> {
  try {
    // `ngsw-bypass`: contesta el servidor, sin pasar por el service worker
    const answer = await fetch('/index.html?ngsw-bypass', {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(LIMIT),
    });
    return answer.ok;
  } catch {
    return false;
  }
}
