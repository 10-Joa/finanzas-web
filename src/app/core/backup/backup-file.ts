import { Workspace } from '../../shared/api/models';

export const MAX_BYTES = 100 * 1024 * 1024;
/** De sobra para la primera línea, que resume la copia. Las fotos vienen mucho después. */
const HEADER_BYTES = 16 * 1024;

export interface BackupSummary {
  name: string;
  createdAt: string;
  /** `5 cuentas, 320 movimientos y 1 meta`. */
  contents: string;
}

const THINGS: [key: string, one: string, many: string][] = [
  ['accounts', 'cuenta', 'cuentas'],
  ['transactions', 'movimiento', 'movimientos'],
  ['installmentPlans', 'compra en cuotas', 'compras en cuotas'],
  ['recurringRules', 'fijo', 'fijos'],
  ['goals', 'meta', 'metas'],
  ['projects', 'proyecto', 'proyectos'],
];
const LIST = new Intl.ListFormat('es', { type: 'conjunction' });

/** Qué trae la copia, sin leerla entera. `null`: no es una copia. Que esté completa lo comprueba el servidor. */
export async function readBackup(file: Blob): Promise<BackupSummary | null> {
  const [first] = (await file.slice(0, HEADER_BYTES).text()).split('\n', 1);
  try {
    const header = JSON.parse(first) as {
      format?: unknown;
      createdAt?: unknown;
      workspace?: { name?: unknown };
      counts?: Record<string, unknown>;
    } | null;
    const [name, createdAt] = [header?.workspace?.name, header?.createdAt];
    if (
      header?.format !== 'finanzas-backup' ||
      typeof name !== 'string' ||
      typeof createdAt !== 'string' ||
      Number.isNaN(Date.parse(createdAt))
    ) {
      return null;
    }
    const contents = THINGS.flatMap(([key, one, many]) => {
      const count = header.counts?.[key];
      return typeof count === 'number' && count > 0 ? [`${count} ${count === 1 ? one : many}`] : [];
    });
    return { name, createdAt, contents: LIST.format(contents) || 'nada anotado todavía' };
  } catch {
    return null;
  }
}

export const sameName = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase();

/** `Casa`, o `Casa (copia)` si ya hay una: dos iguales no se distinguirían. */
export function freeName(name: string, spaces: readonly Workspace[]): string {
  const taken = (wanted: string) => spaces.some((space) => sameName(space.name, wanted));
  // El nombre de un espacio admite 120
  const base = name.trim().slice(0, 105);
  for (let copy = 0; ; copy++) {
    const wanted = copy === 0 ? name.trim() : `${base} (copia${copy === 1 ? '' : ` ${copy}`})`;
    if (!taken(wanted)) {
      return wanted;
    }
  }
}
