import { Account, Category, ImportPreview } from '../../shared/api/models';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    all: 'Todas',
    ready: 'Listas',
    repeated: 'Repetidas',
    withErrors: 'Con error',
    noNote: 'Sin nota',
    cash: 'Efectivo',
    expense: 'Egreso',
    food: 'Comida',
    expenseExample: 'Ejemplo de gasto',
    income: 'Ingreso',
    salary: 'Sueldo',
    incomeExample: 'Ejemplo de ingreso',
    columns: 'fecha,tipo,monto,cuenta,categoría,nota',
    fileName: 'ejemplo-movimientos.csv',
  },
  en: {
    all: 'All',
    ready: 'Ready',
    repeated: 'Duplicates',
    withErrors: 'Errors',
    noNote: 'No note',
    cash: 'Cash',
    expense: 'Expense',
    food: 'Food',
    expenseExample: 'Expense example',
    income: 'Income',
    salary: 'Salary',
    incomeExample: 'Income example',
    columns: 'date,type,amount,account,category,note',
    fileName: 'transactions-example.csv',
  },
});

/** Lo que admite el servidor. */
export const MAX_BYTES = 10 * 1024 * 1024;

/** Qué filas se ven. `id` es el estado que da el servidor. */
export const FILTERS = [
  { id: '', label: TEXT.all },
  { id: 'OK', label: TEXT.ready },
  { id: 'DUPLICATE', label: TEXT.repeated },
  { id: 'ERROR', label: TEXT.withErrors },
] as const;
export type Filter = (typeof FILTERS)[number]['id'];

/** Cómo se llama el ejemplo al descargarlo. */
export const TEMPLATE_NAME = TEXT.fileName;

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
      title: note || category || text('type') || TEXT.noNote,
      detail: [text('date'), text('type'), accounts, note ? category : '']
        .filter(Boolean)
        .join(' · '),
      amount: [text('currency'), text('amount')].filter(Boolean).join(' ') || '—',
    };
  });
}

/** Una hoja de cálculo tomaría por fórmula el nombre que empieza así. El servidor quita el apóstrofo al importar. */
const plain = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
const quoted = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** Un ejemplo para llenar, en el idioma de la app (el servidor entiende los dos), con una cuenta y categorías que ya existen: descargado y subido tal cual, se entiende. */
export function templateCsv(
  accounts: readonly Account[],
  categories: readonly Category[],
  today: string,
): string {
  const account = accounts.find(({ archived }) => !archived)?.name ?? TEXT.cash;
  const named = (kind: Category['kind'], other: string) =>
    categories.find((one) => one.kind === kind && !one.archived && !one.parentId)?.name ?? other;
  return [
    TEXT.columns.split(','),
    [today, TEXT.expense, '35.50', account, named('EXPENSE', TEXT.food), TEXT.expenseExample],
    [today, TEXT.income, '1500.00', account, named('INCOME', TEXT.salary), TEXT.incomeExample],
  ]
    .map((row) => `${row.map((text) => quoted(plain(text))).join(',')}\r\n`)
    .join('');
}
