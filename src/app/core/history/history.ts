import { AuditEntry } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import {
  GOAL_STATUS,
  MODULE_LABELS,
  PROJECT_STATUS,
  ROLE_LABELS,
  TX_TYPE_LABELS,
} from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';

/** Para poner nombre a lo que el historial guarda como un identificador. */
export interface Names {
  base: string;
  /** Miembros de hoy. */
  people: ReadonlyMap<string, string>;
  /** Cuentas, categorías, proyectos, metas y tipos de cuenta. */
  things: ReadonlyMap<string, string>;
  /** La moneda de cada cuenta. */
  currencies: ReadonlyMap<string, string>;
}

export interface Change {
  label: string;
  before?: string;
  after?: string;
}

/** Cómo se llama cada cosa: en el filtro y dentro de una frase. */
export const ENTITIES: Record<string, { label: string; one: string }> = {
  transaction: { label: 'Movimientos', one: 'un movimiento' },
  account: { label: 'Cuentas', one: 'la cuenta' },
  account_type: { label: 'Tipos de cuenta', one: 'el tipo de cuenta' },
  card_statement: { label: 'Estados de cuenta', one: 'el estado de cuenta' },
  category: { label: 'Categorías', one: 'la categoría' },
  exchange_rate: { label: 'Tipos de cambio', one: 'el tipo de cambio' },
  recurring_rule: { label: 'Fijos', one: 'el fijo' },
  installment_plan: { label: 'Cuotas', one: 'la compra en cuotas' },
  project: { label: 'Proyectos', one: 'el proyecto' },
  project_area: { label: 'Áreas de proyectos', one: 'el área' },
  project_item: { label: 'Trabajos de proyectos', one: 'el trabajo' },
  goal: { label: 'Metas', one: 'la meta' },
  goal_place: { label: 'Lugares de metas', one: 'el lugar' },
  goal_item: { label: 'Gastos de metas', one: 'el gasto de una meta' },
  contribution: { label: 'Aportes', one: 'un aporte' },
  budget: { label: 'Presupuestos', one: 'el límite' },
  import: { label: 'Importaciones', one: 'la importación' },
  workspace: { label: 'Ajustes del espacio', one: 'los ajustes del espacio' },
  member: { label: 'Miembros', one: 'a un miembro' },
  invitation: { label: 'Invitaciones', one: 'una invitación' },
};

const VERBS: Record<string, string | undefined> = {
  CREATE: 'creó',
  UPDATE: 'cambió',
  DELETE: 'eliminó',
  CONFIRM: 'confirmó',
  RESTORE: 'recuperó',
  PAY: 'pagó',
  REGISTER: 'registró',
  UNDO: 'deshizo',
};

type Kind = 'money' | 'date' | 'month' | 'name' | 'text';

/** Los campos que se enseñan. Los que no están son internos (orden, identificadores sin nombre) y se omiten. */
const FIELDS: Record<string, { label: string; kind?: Kind } | undefined> = {
  name: { label: 'Nombre' },
  description: { label: 'Descripción' },
  type: { label: 'Tipo' },
  kind: { label: 'Tipo' },
  status: { label: 'Estado' },
  amount: { label: 'Monto', kind: 'money' },
  accountId: { label: 'Cuenta', kind: 'name' },
  toAccountId: { label: 'Cuenta destino', kind: 'name' },
  toAmount: { label: 'Monto que entra', kind: 'money' },
  exchangeRate: { label: 'Tipo de cambio' },
  categoryId: { label: 'Categoría', kind: 'name' },
  date: { label: 'Fecha', kind: 'date' },
  note: { label: 'Nota' },
  projectId: { label: 'Proyecto', kind: 'name' },
  goalId: { label: 'Meta', kind: 'name' },
  customTypeId: { label: 'Tipo propio', kind: 'name' },
  parentId: { label: 'Dentro de', kind: 'name' },
  openingBalance: { label: 'Saldo inicial', kind: 'money' },
  archived: { label: 'Archivada' },
  paymentUrl: { label: 'Enlace del banco' },
  closingDay: { label: 'Día de corte' },
  dueDay: { label: 'Día de pago' },
  creditLimit: { label: 'Límite de la tarjeta', kind: 'money' },
  period: { label: 'Mes', kind: 'month' },
  closingDate: { label: 'Fecha de corte', kind: 'date' },
  dueDate: { label: 'Fecha de pago', kind: 'date' },
  statementAmount: { label: 'Total a pagar', kind: 'money' },
  minimumPayment: { label: 'Pago mínimo', kind: 'money' },
  from: { label: 'De' },
  to: { label: 'A' },
  rate: { label: 'Tipo de cambio' },
  estimated: { label: 'Monto estimado' },
  dayOfMonth: { label: 'Día del mes' },
  startDate: { label: 'Empieza', kind: 'date' },
  endDate: { label: 'Termina', kind: 'date' },
  active: { label: 'Activo' },
  cardAccountId: { label: 'Tarjeta', kind: 'name' },
  principal: { label: 'Monto de la compra', kind: 'money' },
  interestType: { label: 'Interés' },
  annualRate: { label: 'Tasa anual (%)' },
  firstDueDate: { label: 'Primera cuota', kind: 'date' },
  installment: { label: 'Cuota' },
  actualAmount: { label: 'Monto pagado', kind: 'money' },
  budgetTotal: { label: 'Presupuesto', kind: 'money' },
  budgetAmount: { label: 'Presupuesto', kind: 'money' },
  location: { label: 'Lugar' },
  responsible: { label: 'Responsable' },
  manualTarget: { label: 'Monto de la meta', kind: 'money' },
  currency: { label: 'Moneda' },
  targetDate: { label: 'Para cuándo', kind: 'date' },
  plannedMonthly: { label: 'Aporte al mes', kind: 'money' },
  expectedReturnRate: { label: 'Rendimiento anual (%)' },
  linkedAccountId: { label: 'Cuenta de la meta', kind: 'name' },
  estimatedCost: { label: 'Costo estimado', kind: 'money' },
  visited: { label: 'Visitado' },
  destination: { label: 'Destino' },
  durationLabel: { label: 'Duración' },
  motivationQuote: { label: 'Frase' },
  notes: { label: 'Notas' },
  limitAmount: { label: 'Límite', kind: 'money' },
  month: { label: 'Mes', kind: 'month' },
  fileName: { label: 'Archivo' },
  transactions: { label: 'Movimientos' },
  role: { label: 'Rol' },
  email: { label: 'Correo' },
  baseCurrency: { label: 'Moneda base' },
  timezone: { label: 'Zona horaria' },
  weekStartsOn: { label: 'La semana empieza' },
  cardAccountingMode: { label: 'Las compras con tarjeta cuentan' },
  enabledModules: { label: 'Módulos' },
};

const VALUES: Record<string, string | undefined> = {
  ...TX_TYPE_LABELS,
  ...ROLE_LABELS,
  ...MODULE_LABELS,
  CASH: 'Efectivo',
  SAVINGS_ACCOUNT: 'Cuenta de ahorro',
  CREDIT_CARD: 'Tarjeta de crédito',
  CUSTOM: 'Propio',
  POSTED: 'Registrado',
  PLANNED: 'Pendiente',
  NONE: 'Sin interés',
  RATE: 'Con interés',
  MONDAY: 'Lunes',
  SUNDAY: 'Domingo',
  ON_PAYMENT: 'Al pagar la tarjeta',
  ON_PURCHASE: 'Al comprar',
};

/** Las cantidades de estas cosas van en la moneda del espacio. */
const IN_BASE = ['budget', 'project', 'project_item'];

/** Los cambios de una entrada, con las dos versiones de cada campo. Lo que no se entiende se omite: viene del servidor. */
function valuesOf({ changes }: AuditEntry): Map<string, { before?: unknown; after?: unknown }> {
  return new Map(
    Object.entries(changes ?? {}).filter(
      (one): one is [string, { before?: unknown; after?: unknown }] =>
        typeof one[1] === 'object' && one[1] !== null,
    ),
  );
}

/** El valor de un campo, el nuevo si lo hay. */
function valueOf(entry: AuditEntry, field: string): string | undefined {
  const change = valuesOf(entry).get(field);
  const value = change?.after ?? change?.before;
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

export function whoOf({ userId, userName }: AuditEntry, people: Names['people']): string {
  return !userId
    ? 'Alguien sin sesión'
    : (people.get(userId) ?? userName ?? 'Alguien que ya no está');
}

/** Qué pasó, en una frase sin sujeto: `creó la cuenta «Interbank»`. */
export function whatOf(entry: AuditEntry, names: Names): string {
  const { entity, action, entityId = '', userId } = entry;
  const value = (field: string) => valueOf(entry, field);
  const archived = valuesOf(entry).get('archived');
  const verb = VERBS[action] ?? 'cambió';
  const thing = Object.hasOwn(ENTITIES, entity) ? ENTITIES[entity].one : 'algo';
  const role = VALUES[value('role') ?? '']?.toLowerCase() ?? '';

  switch (entity) {
    case 'transaction': {
      const type = value('type');
      const what =
        type === 'TRANSFER' ? 'una transferencia' : type ? `un ${VALUES[type]?.toLowerCase()}` : '';
      const title = value('note') ?? names.things.get(value('categoryId') ?? '');
      return `${action === 'CREATE' ? 'anotó' : verb} ${what || thing}${title ? `: «${title}»` : ''}`;
    }
    case 'contribution': {
      const goal = names.things.get(value('goalId') ?? '');
      return `${action === 'CREATE' ? 'anotó' : verb} ${thing}${goal ? ` a «${goal}»` : ''}`;
    }
    case 'import':
      return action === 'UNDO'
        ? `deshizo la importación de «${value('fileName')}»`
        : `importó ${value('transactions')} movimientos de «${value('fileName')}»`;
    case 'workspace':
      if (action === 'RESTORE') {
        return 'creó este espacio desde una copia de seguridad';
      }
      break;
    case 'member':
      return action === 'CREATE'
        ? `se unió al espacio como ${role}`
        : action === 'UPDATE'
          ? `cambió el rol de ${names.people.get(entityId) ?? 'un miembro'} a ${role}`
          : userId === entityId
            ? 'salió del espacio'
            : `quitó a ${value('name') ?? 'un miembro'}`;
    case 'invitation':
      return action === 'CREATE'
        ? `invitó a ${value('email')} como ${role}`
        : userId
          ? `anuló la invitación a ${value('email')}`
          : `rechazó la invitación enviada a ${value('email')}`;
    case 'exchange_rate':
      return `${action === 'CREATE' ? 'guardó' : verb} ${thing}${value('from') ? ` de ${value('from')} a ${value('to')}` : ''}`;
    case 'budget': {
      const category = names.things.get(value('categoryId') ?? '');
      return `${action === 'CREATE' ? 'puso' : action === 'DELETE' ? 'quitó' : verb} ${category ? `el límite de «${category}»` : 'un límite'}`;
    }
    case 'installment_plan':
      if (action === 'REOPEN') {
        return `volvió a pendiente la cuota ${value('installment')} de «${value('description')}»`;
      }
      if (action === 'PAY') {
        const purchase = value('description');
        return `pagó la cuota ${value('installment')} de ${purchase ? `«${purchase}»` : 'una compra'}`;
      }
  }
  const title = value('name') ?? value('description') ?? names.things.get(entityId);
  const did = action === 'UPDATE' && archived ? (archived.after ? 'archivó' : 'reactivó') : verb;
  return `${did} ${thing}${title ? ` «${title}»` : ''}`;
}

/** Cuánto, en un movimiento o un aporte. En los antiguos que no dicen su moneda, solo el número. */
export function amountOf(entry: AuditEntry, names: Names): string | undefined {
  return ['transaction', 'contribution'].includes(entry.entity)
    ? readable(valueOf(entry, 'amount'), 'amount', 'money', entry, names)
    : undefined;
}

/** Lo que decide el dibujo y el color de un movimiento: si entra, sale o pasa de una cuenta a otra. */
export function kindOf(entry: AuditEntry): string {
  return entry.entity === 'transaction' ? (valueOf(entry, 'type') ?? entry.entity) : entry.entity;
}

/** Se editó algo que ya estaba: hay un antes y un después. */
export function isEdit({ action }: AuditEntry): boolean {
  return ['UPDATE', 'CONFIRM'].includes(action);
}

/** Al editar, el servidor manda también lo que dice de cuál se trata, con los dos valores iguales. */
const unchanged = ({ before, after }: { before?: unknown; after?: unknown }) =>
  JSON.stringify(before) === JSON.stringify(after);

/** De qué movimiento o aporte se habla al corregirlo, con lo que sigue igual: su fecha, su monto y su cuenta. */
export function aboutOf(entry: AuditEntry, names: Names): string {
  if (!isEdit(entry) || !['transaction', 'contribution'].includes(entry.entity)) {
    return '';
  }
  const values = valuesOf(entry);
  return ['date', 'amount', 'accountId']
    .flatMap((field) => {
      const change = values.get(field);
      return change && unchanged(change)
        ? (readable(change.after, field, FIELDS[field]?.kind, entry, names) ?? [])
        : [];
    })
    .join(' · ');
}

/** Los campos que cambiaron, con sus nombres y valores para leer. */
export function changesOf(entry: AuditEntry, names: Names): Change[] {
  return [...valuesOf(entry)].flatMap(([field, { before, after }]) => {
    const known = FIELDS[field];
    if (!known || (isEdit(entry) && unchanged({ before, after }))) {
      return [];
    }
    const read = (value: unknown) => readable(value, field, known.kind, entry, names);
    const change = { label: known.label, before: read(before), after: read(after) };
    return change.before === undefined && change.after === undefined ? [] : [change];
  });
}

function readable(
  value: unknown,
  field: string,
  kind: Kind | undefined,
  entry: AuditEntry,
  names: Names,
): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value ? 'Sí' : 'No';
  }
  if (Array.isArray(value)) {
    return value.map((one) => VALUES[String(one)] ?? String(one)).join(', ') || 'Ninguno';
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    return undefined;
  }
  const text = String(value);
  switch (kind) {
    case 'money': {
      const currency = currencyOf(field, entry, names);
      return formatMoney(Number(value), currency ?? names.base, { symbol: !!currency });
    }
    case 'date':
      return formatDate(text, 'short');
    case 'month':
      return formatDate(text, 'month');
    case 'name':
      return names.things.get(text) ?? 'Uno que ya no existe';
    default:
      return statusText(field, text, entry.entity) ?? text;
  }
}

/** `PLANNED` no es lo mismo en un movimiento que en un proyecto, ni `SAVINGS` en una cuenta que en los módulos. */
function statusText(field: string, value: string, entity: string): string | undefined {
  if (field === 'status' && entity === 'project') {
    return (PROJECT_STATUS as Record<string, string>)[value];
  }
  if (field === 'status' && entity === 'goal') {
    return (GOAL_STATUS as Record<string, string>)[value];
  }
  if (field === 'type' && value === 'SAVINGS') {
    return VALUES['SAVINGS_ACCOUNT'];
  }
  const coded = [
    ...['type', 'kind', 'status', 'role', 'interestType'],
    ...['weekStartsOn', 'cardAccountingMode'],
  ];
  return coded.includes(field) ? VALUES[value] : undefined;
}

/** La moneda de un monto, si se puede saber. En los cambios antiguos no viene la cuenta: se enseña solo el número. */
function currencyOf(field: string, entry: AuditEntry, names: Names): string | undefined {
  if (IN_BASE.includes(entry.entity)) {
    return names.base;
  }
  const account =
    field === 'toAmount'
      ? valueOf(entry, 'toAccountId')
      : (valueOf(entry, 'accountId') ?? valueOf(entry, 'cardAccountId') ?? entry.entityId);
  return valueOf(entry, 'currency') ?? names.currencies.get(account ?? '');
}
