import { Account, Category, ImportPreview } from '../../shared/api/models';

/** Lo que admite el servidor. */
export const MAX_BYTES = 10 * 1024 * 1024;

/** Qué filas se ven. `id` es el estado que da el servidor. */
export const FILTERS = [
  { id: '', label: 'Todas' },
  { id: 'OK', label: 'Listas' },
  { id: 'DUPLICATE', label: 'Repetidas' },
  { id: 'ERROR', label: 'Con error' },
] as const;
export type Filter = (typeof FILTERS)[number]['id'];

export interface PreviewRow {
  index: number;
  status: string;
  error?: string;
  title: string;
  /** Fecha, cuenta y categoría, tal como vienen en el archivo. */
  detail: string;
  amount: string;
}

/** Las filas para la pantalla. Se enseñan los textos del archivo, sin interpretarlos: así se reconoce dónde está el fallo. */
export function previewRows({ rows }: ImportPreview): PreviewRow[] {
  return rows.map(({ index, status, error, data }) => {
    const text = (key: string) => (typeof data[key] === 'string' ? data[key].trim() : '');
    const accounts = [text('account'), text('toAccount')].filter(Boolean).join(' → ');
    const [note, category] = [text('note'), text('category')];
    return {
      ...{ index, status, error },
      title: note || category || text('type') || 'Sin nota',
      detail: [text('date'), text('type'), accounts, note ? category : '']
        .filter(Boolean)
        .join(' · '),
      amount: [text('currency'), text('amount')].filter(Boolean).join(' ') || '—',
    };
  });
}

const quoted = (text: string) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** Un ejemplo para llenar, con una cuenta y categorías que ya existen: descargado y subido tal cual, se entiende. */
export function templateCsv(
  accounts: readonly Account[],
  categories: readonly Category[],
  today: string,
): string {
  const account = accounts.find(({ archived }) => !archived)?.name ?? 'Efectivo';
  const named = (kind: Category['kind'], other: string) =>
    categories.find((one) => one.kind === kind && !one.archived && !one.parentId)?.name ?? other;
  return [
    ['fecha', 'tipo', 'monto', 'cuenta', 'categoría', 'nota'],
    [today, 'Egreso', '35.50', account, named('EXPENSE', 'Comida'), 'Ejemplo de gasto'],
    [today, 'Ingreso', '1500.00', account, named('INCOME', 'Sueldo'), 'Ejemplo de ingreso'],
  ]
    .map((row) => `${row.map(quoted).join(',')}\r\n`)
    .join('');
}
