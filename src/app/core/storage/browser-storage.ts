/** `local`: lo comparten las pestañas y sigue al cerrar el navegador. `session`: solo esta pestaña. */
export type StorageArea = 'local' | 'session';

/** Un navegador puede tenerlo bloqueado o lleno: entonces no se recuerda, pero la app sigue. */
export function readStored(area: StorageArea, key: string): string | null {
  try {
    return storage(area).getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(area: StorageArea, key: string, value: string | null): void {
  try {
    if (value === null) {
      storage(area).removeItem(key);
    } else {
      storage(area).setItem(key, value);
    }
  } catch {
    // Sin almacenamiento
  }
}

function storage(area: StorageArea): Storage {
  return area === 'local' ? localStorage : sessionStorage;
}
