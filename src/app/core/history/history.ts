import { AuditEntry } from '../../shared/api/models';
import { Weekday, formatDate, weekdayName } from '../../shared/format/dates';
import {
  GOAL_STATUS,
  MODULE_LABELS,
  PROJECT_STATUS,
  ROLE_LABELS,
  TX_TYPE_LABELS,
} from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    transactions: 'Movimientos',
    aTransaction: 'un movimiento',
    accounts: 'Cuentas',
    theAccount: 'la cuenta',
    accountTypes: 'Tipos de cuenta',
    theAccountType: 'el tipo de cuenta',
    statements: 'Estados de cuenta',
    theStatement: 'el estado de cuenta',
    categories: 'Categorías',
    theCategory: 'la categoría',
    exchangeRates: 'Tipos de cambio',
    theExchangeRate: 'el tipo de cambio',
    recurring: 'Fijos',
    theRecurringItem: 'el fijo',
    installments: 'Cuotas',
    theInstallmentPurchase: 'la compra en cuotas',
    projects: 'Proyectos',
    theProject: 'el proyecto',
    projectAreas: 'Áreas de proyectos',
    theArea: 'el área',
    projectTasks: 'Trabajos de proyectos',
    theTask: 'el trabajo',
    goals: 'Metas',
    theGoal: 'la meta',
    goalPlaces: 'Lugares de metas',
    thePlace: 'el lugar',
    goalExpenses: 'Gastos de metas',
    aGoalExpense: 'el gasto de una meta',
    contributions: 'Aportes',
    aContribution: 'un aporte',
    budgets: 'Presupuestos',
    theLimit: 'el límite',
    imports: 'Importaciones',
    theImport: 'la importación',
    spaceSettings: 'Ajustes del espacio',
    theSpaceSettings: 'los ajustes del espacio',
    members: 'Miembros',
    aMember: 'a un miembro',
    invitations: 'Invitaciones',
    anInvitation: 'una invitación',
    created: 'creó',
    changed: 'cambió',
    deleted: 'eliminó',
    confirmed: 'confirmó',
    restored: 'recuperó',
    paid: 'pagó',
    recorded: 'registró',
    nameIt: 'Nombre',
    description: 'Descripción',
    type: 'Tipo',
    status: 'Estado',
    amount: 'Monto',
    account: 'Cuenta',
    destinationAccount: 'Cuenta destino',
    incomingAmount: 'Monto que entra',
    exchangeRate: 'Tipo de cambio',
    category: 'Categoría',
    date: 'Fecha',
    note: 'Nota',
    project: 'Proyecto',
    goal: 'Meta',
    customType: 'Tipo propio',
    inside: 'Dentro de',
    openingBalance: 'Saldo inicial',
    archived: 'Archivada',
    bankLink: 'Enlace del banco',
    closingDay: 'Día de corte',
    dueDay: 'Día de pago',
    cardLimit: 'Límite de la tarjeta',
    month: 'Mes',
    closingDate: 'Fecha de corte',
    dueDate: 'Fecha de pago',
    totalDue: 'Total a pagar',
    minimumPayment: 'Pago mínimo',
    from: 'De',
    estimatedAmount: 'Monto estimado',
    dayOfTheMonth: 'Día del mes',
    dayOfTheWeek: 'Día de la semana',
    otherCurrencyOf: 'Otra moneda de',
    amountInOtherCurrency: 'Monto en la otra moneda',
    totalFromTheBank: 'Total que cobra el banco',
    starts: 'Empieza',
    ends: 'Termina',
    active: 'Activo',
    card: 'Tarjeta',
    purchaseAmount: 'Monto de la compra',
    interest: 'Interés',
    annualRate: 'Tasa anual (%)',
    firstInstallment: 'Primera cuota',
    installment: 'Cuota',
    amountPaid: 'Monto pagado',
    budget: 'Presupuesto',
    place: 'Lugar',
    personInCharge: 'Responsable',
    goalAmount: 'Monto de la meta',
    currency: 'Moneda',
    targetDate: 'Para cuándo',
    monthlyContribution: 'Aporte al mes',
    annualReturn: 'Rendimiento anual (%)',
    goalAccount: 'Cuenta de la meta',
    estimatedCost: 'Costo estimado',
    visited: 'Visitado',
    destination: 'Destino',
    duration: 'Duración',
    quote: 'Frase',
    notes: 'Notas',
    limit: 'Límite',
    file: 'Archivo',
    role: 'Rol',
    email: 'Correo',
    baseCurrency: 'Moneda base',
    timeZone: 'Zona horaria',
    weekStartsOn: 'La semana empieza',
    cardPurchasesCount: 'Las compras con tarjeta cuentan',
    modules: 'Módulos',
    cash: 'Efectivo',
    savingsAccount: 'Cuenta de ahorro',
    creditCard: 'Tarjeta de crédito',
    custom: 'Propio',
    posted: 'Registrado',
    pending: 'Pendiente',
    noInterest: 'Sin interés',
    withInterest: 'Con interés',
    monday: 'Lunes',
    sunday: 'Domingo',
    whenYouPayTheCard: 'Al pagar la tarjeta',
    whenYouBuy: 'Al comprar',
    someoneNotSignedIn: 'Alguien sin sesión',
    someoneWhoIsNoLonger: 'Alguien que ya no está',
    aTransfer: 'una transferencia',
    noted: 'anotó',
    withTitle: (title: Value) => `: «${title}»`,
    to: (goal: Value) => ` a «${goal}»`,
    undidTheImportOf: (value: Value) => `deshizo la importación de «${value}»`,
    importedTransactionsFrom: (value: Value, value2: Value) =>
      `importó ${value} movimientos de «${value2}»`,
    createdThisSpaceFromA: 'creó este espacio desde una copia de seguridad',
    joinedTheSpaceAs: (role: Value) => `se unió al espacio como ${role}`,
    changedTheRoleOfTo: (people: Value, role: Value) => `cambió el rol de ${people} a ${role}`,
    someone: 'un miembro',
    leftTheSpace: 'salió del espacio',
    removed: (value: Value) => `quitó a ${value}`,
    invitedAs: (value: Value, role: Value) => `invitó a ${value} como ${role}`,
    revokedTheInvitationTo: (value: Value) => `anuló la invitación a ${value}`,
    declinedTheInvitationSentTo: (value: Value) => `rechazó la invitación enviada a ${value}`,
    saved: 'guardó',
    tookAway: 'quitó',
    theLimitFor: (category: Value) => `el límite de «${category}»`,
    aLimit: 'un límite',
    setInstallmentOfBackTo: (value: Value, value2: Value) =>
      `volvió a pendiente la cuota ${value} de «${value2}»`,
    paidInstallmentOf: (value: Value, part: Value) => `pagó la cuota ${value} de ${part}`,
    aPurchase: 'una compra',
    putAway: 'archivó',
    reactivated: 'reactivó',
    named: (title: Value) => ` «${title}»`,
    yes: 'Sí',
    none: 'Ninguno',
    oneThatNoLongerExists: 'Uno que ya no existe',
    undid: 'deshizo',
    something: 'algo',
    anIncome: 'un ingreso',
    anExpense: 'un egreso',
    fromTo: (from: Value, to: Value) => ` de ${from} a ${to}`,
    set: 'puso',
    quoted: (name: Value) => `«${name}»`,
  },
  en: {
    transactions: 'Transactions',
    aTransaction: 'a transaction',
    accounts: 'Accounts',
    theAccount: 'the account',
    accountTypes: 'Account types',
    theAccountType: 'the account type',
    statements: 'Statements',
    theStatement: 'the statement',
    categories: 'Categories',
    theCategory: 'the category',
    exchangeRates: 'Exchange rates',
    theExchangeRate: 'the exchange rate',
    recurring: 'Recurring',
    theRecurringItem: 'the recurring transaction',
    installments: 'Installments',
    theInstallmentPurchase: 'the installment plan',
    projects: 'Projects',
    theProject: 'the project',
    projectAreas: 'Project areas',
    theArea: 'the area',
    projectTasks: 'Project tasks',
    theTask: 'the task',
    goals: 'Goals',
    theGoal: 'the goal',
    goalPlaces: 'Goal places',
    thePlace: 'the place',
    goalExpenses: 'Goal expenses',
    aGoalExpense: 'a goal expense',
    contributions: 'Contributions',
    aContribution: 'a contribution',
    budgets: 'Budgets',
    theLimit: 'the limit',
    imports: 'Imports',
    theImport: 'the import',
    spaceSettings: 'Space settings',
    theSpaceSettings: 'the space settings',
    members: 'Members',
    aMember: 'a member',
    invitations: 'Invitations',
    anInvitation: 'an invitation',
    created: 'created',
    changed: 'changed',
    deleted: 'deleted',
    confirmed: 'confirmed',
    restored: 'restored',
    paid: 'paid',
    recorded: 'added',
    nameIt: 'Name',
    description: 'Description',
    type: 'Type',
    status: 'Status',
    amount: 'Amount',
    account: 'Account',
    destinationAccount: 'To account',
    incomingAmount: 'Amount received',
    exchangeRate: 'Exchange rate',
    category: 'Category',
    date: 'Date',
    note: 'Note',
    project: 'Project',
    goal: 'Goal',
    customType: 'Custom type',
    inside: 'Parent category',
    openingBalance: 'Opening balance',
    archived: 'Archived',
    bankLink: 'Bank website',
    closingDay: 'Closing day',
    dueDay: 'Due day',
    cardLimit: 'Card limit',
    month: 'Month',
    closingDate: 'Closing date',
    dueDate: 'Due date',
    totalDue: 'Statement balance',
    minimumPayment: 'Minimum payment',
    from: 'From',
    estimatedAmount: 'Estimated amount',
    dayOfTheMonth: 'Day of the month',
    dayOfTheWeek: 'Day of the week',
    otherCurrencyOf: 'Other currency of',
    amountInOtherCurrency: 'Amount in the other currency',
    totalFromTheBank: 'Total your bank charges',
    starts: 'Starts',
    ends: 'Ends',
    active: 'Active',
    card: 'Card',
    purchaseAmount: 'Purchase amount',
    interest: 'Interest',
    annualRate: 'Annual rate (%)',
    firstInstallment: 'First installment',
    installment: 'Installment',
    amountPaid: 'Amount paid',
    budget: 'Budget',
    place: 'Place',
    personInCharge: 'Person in charge',
    goalAmount: 'Goal amount',
    currency: 'Currency',
    targetDate: 'Target date',
    monthlyContribution: 'Monthly contribution',
    annualReturn: 'Annual return (%)',
    goalAccount: 'Goal account',
    estimatedCost: 'Estimated cost',
    visited: 'Visited',
    destination: 'Destination',
    duration: 'Duration',
    quote: 'Quote',
    notes: 'Notes',
    limit: 'Limit',
    file: 'File',
    role: 'Role',
    email: 'Email',
    baseCurrency: 'Base currency',
    timeZone: 'Time zone',
    weekStartsOn: 'Week starts on',
    cardPurchasesCount: 'Card purchases count',
    modules: 'Features',
    cash: 'Cash',
    savingsAccount: 'Savings account',
    creditCard: 'Credit card',
    custom: 'Custom',
    posted: 'Posted',
    pending: 'Pending',
    noInterest: 'No interest',
    withInterest: 'With interest',
    monday: 'Monday',
    sunday: 'Sunday',
    whenYouPayTheCard: 'When you pay the card',
    whenYouBuy: 'When you buy',
    someoneNotSignedIn: 'Someone not signed in',
    someoneWhoIsNoLonger: 'Someone who’s no longer a member',
    aTransfer: 'a transfer',
    noted: 'added',
    withTitle: (title: Value) => `: “${title}”`,
    to: (goal: Value) => ` to “${goal}”`,
    undidTheImportOf: (value: Value) => `undid the import of “${value}”`,
    importedTransactionsFrom: (value: Value, value2: Value) =>
      `imported ${value} transactions from “${value2}”`,
    createdThisSpaceFromA: 'created this space from a backup',
    joinedTheSpaceAs: (role: Value) => `joined the space as ${role}`,
    changedTheRoleOfTo: (people: Value, role: Value) => `changed the role of ${people} to ${role}`,
    someone: 'a member',
    leftTheSpace: 'left the space',
    removed: (value: Value) => `removed ${value}`,
    invitedAs: (value: Value, role: Value) => `invited ${value} as ${role}`,
    revokedTheInvitationTo: (value: Value) => `revoked the invitation to ${value}`,
    declinedTheInvitationSentTo: (value: Value) => `declined the invitation sent to ${value}`,
    saved: 'saved',
    tookAway: 'removed',
    theLimitFor: (category: Value) => `the limit for “${category}”`,
    aLimit: 'a limit',
    setInstallmentOfBackTo: (value: Value, value2: Value) =>
      `marked installment ${value} of “${value2}” as pending`,
    paidInstallmentOf: (value: Value, part: Value) => `paid installment ${value} of ${part}`,
    aPurchase: 'a purchase',
    putAway: 'archived',
    reactivated: 'unarchived',
    named: (title: Value) => ` “${title}”`,
    yes: 'Yes',
    none: 'None',
    oneThatNoLongerExists: 'No longer exists',
    undid: 'undid',
    something: 'something',
    anIncome: 'income',
    anExpense: 'an expense',
    fromTo: (from: Value, to: Value) => ` from ${from} to ${to}`,
    set: 'set',
    quoted: (name: Value) => `“${name}”`,
  },
});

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
  transaction: { label: TEXT.transactions, one: TEXT.aTransaction },
  account: { label: TEXT.accounts, one: TEXT.theAccount },
  account_type: { label: TEXT.accountTypes, one: TEXT.theAccountType },
  card_statement: { label: TEXT.statements, one: TEXT.theStatement },
  category: { label: TEXT.categories, one: TEXT.theCategory },
  exchange_rate: { label: TEXT.exchangeRates, one: TEXT.theExchangeRate },
  recurring_rule: { label: TEXT.recurring, one: TEXT.theRecurringItem },
  installment_plan: { label: TEXT.installments, one: TEXT.theInstallmentPurchase },
  project: { label: TEXT.projects, one: TEXT.theProject },
  project_area: { label: TEXT.projectAreas, one: TEXT.theArea },
  project_item: { label: TEXT.projectTasks, one: TEXT.theTask },
  goal: { label: TEXT.goals, one: TEXT.theGoal },
  goal_place: { label: TEXT.goalPlaces, one: TEXT.thePlace },
  goal_item: { label: TEXT.goalExpenses, one: TEXT.aGoalExpense },
  contribution: { label: TEXT.contributions, one: TEXT.aContribution },
  budget: { label: TEXT.budgets, one: TEXT.theLimit },
  import: { label: TEXT.imports, one: TEXT.theImport },
  workspace: { label: TEXT.spaceSettings, one: TEXT.theSpaceSettings },
  member: { label: TEXT.members, one: TEXT.aMember },
  invitation: { label: TEXT.invitations, one: TEXT.anInvitation },
};

const VERBS: Record<string, string | undefined> = {
  CREATE: TEXT.created,
  UPDATE: TEXT.changed,
  DELETE: TEXT.deleted,
  CONFIRM: TEXT.confirmed,
  RESTORE: TEXT.restored,
  PAY: TEXT.paid,
  REGISTER: TEXT.recorded,
  UNDO: TEXT.undid,
};

type Kind = 'money' | 'date' | 'month' | 'name' | 'text';

/** Los campos que se enseñan. Los que no están son internos (orden, identificadores sin nombre) y se omiten. */
const FIELDS: Record<string, { label: string; kind?: Kind } | undefined> = {
  name: { label: TEXT.nameIt },
  description: { label: TEXT.description },
  type: { label: TEXT.type },
  kind: { label: TEXT.type },
  status: { label: TEXT.status },
  amount: { label: TEXT.amount, kind: 'money' },
  accountId: { label: TEXT.account, kind: 'name' },
  toAccountId: { label: TEXT.destinationAccount, kind: 'name' },
  toAmount: { label: TEXT.incomingAmount, kind: 'money' },
  exchangeRate: { label: TEXT.exchangeRate },
  categoryId: { label: TEXT.category, kind: 'name' },
  date: { label: TEXT.date, kind: 'date' },
  note: { label: TEXT.note },
  projectId: { label: TEXT.project, kind: 'name' },
  goalId: { label: TEXT.goal, kind: 'name' },
  customTypeId: { label: TEXT.customType, kind: 'name' },
  parentId: { label: TEXT.inside, kind: 'name' },
  openingBalance: { label: TEXT.openingBalance, kind: 'money' },
  archived: { label: TEXT.archived },
  paymentUrl: { label: TEXT.bankLink },
  closingDay: { label: TEXT.closingDay },
  dueDay: { label: TEXT.dueDay },
  mainCardId: { label: TEXT.otherCurrencyOf, kind: 'name' },
  creditLimit: { label: TEXT.cardLimit, kind: 'money' },
  period: { label: TEXT.month, kind: 'month' },
  closingDate: { label: TEXT.closingDate, kind: 'date' },
  dueDate: { label: TEXT.dueDate, kind: 'date' },
  statementAmount: { label: TEXT.totalDue, kind: 'money' },
  extraAmount: { label: TEXT.amountInOtherCurrency },
  totalAmount: { label: TEXT.totalFromTheBank, kind: 'money' },
  minimumPayment: { label: TEXT.minimumPayment, kind: 'money' },
  from: { label: TEXT.from },
  to: { label: 'A' },
  rate: { label: TEXT.exchangeRate },
  estimated: { label: TEXT.estimatedAmount },
  dayOfMonth: { label: TEXT.dayOfTheMonth },
  dayOfWeek: { label: TEXT.dayOfTheWeek },
  startDate: { label: TEXT.starts, kind: 'date' },
  endDate: { label: TEXT.ends, kind: 'date' },
  active: { label: TEXT.active },
  cardAccountId: { label: TEXT.card, kind: 'name' },
  principal: { label: TEXT.purchaseAmount, kind: 'money' },
  interestType: { label: TEXT.interest },
  annualRate: { label: TEXT.annualRate },
  firstDueDate: { label: TEXT.firstInstallment, kind: 'date' },
  installment: { label: TEXT.installment },
  actualAmount: { label: TEXT.amountPaid, kind: 'money' },
  budgetTotal: { label: TEXT.budget, kind: 'money' },
  budgetAmount: { label: TEXT.budget, kind: 'money' },
  location: { label: TEXT.place },
  responsible: { label: TEXT.personInCharge },
  manualTarget: { label: TEXT.goalAmount, kind: 'money' },
  currency: { label: TEXT.currency },
  targetDate: { label: TEXT.targetDate, kind: 'date' },
  plannedMonthly: { label: TEXT.monthlyContribution, kind: 'money' },
  expectedReturnRate: { label: TEXT.annualReturn },
  linkedAccountId: { label: TEXT.goalAccount, kind: 'name' },
  estimatedCost: { label: TEXT.estimatedCost, kind: 'money' },
  visited: { label: TEXT.visited },
  destination: { label: TEXT.destination },
  durationLabel: { label: TEXT.duration },
  motivationQuote: { label: TEXT.quote },
  notes: { label: TEXT.notes },
  limitAmount: { label: TEXT.limit, kind: 'money' },
  month: { label: TEXT.month, kind: 'month' },
  fileName: { label: TEXT.file },
  transactions: { label: TEXT.transactions },
  role: { label: TEXT.role },
  email: { label: TEXT.email },
  baseCurrency: { label: TEXT.baseCurrency },
  timezone: { label: TEXT.timeZone },
  weekStartsOn: { label: TEXT.weekStartsOn },
  cardAccountingMode: { label: TEXT.cardPurchasesCount },
  enabledModules: { label: TEXT.modules },
};

const VALUES: Record<string, string | undefined> = {
  ...TX_TYPE_LABELS,
  ...ROLE_LABELS,
  ...MODULE_LABELS,
  CASH: TEXT.cash,
  SAVINGS_ACCOUNT: TEXT.savingsAccount,
  CREDIT_CARD: TEXT.creditCard,
  CUSTOM: TEXT.custom,
  POSTED: TEXT.posted,
  PLANNED: TEXT.pending,
  NONE: TEXT.noInterest,
  RATE: TEXT.withInterest,
  MONDAY: TEXT.monday,
  SUNDAY: TEXT.sunday,
  ON_PAYMENT: TEXT.whenYouPayTheCard,
  ON_PURCHASE: TEXT.whenYouBuy,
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
    ? TEXT.someoneNotSignedIn
    : (people.get(userId) ?? userName ?? TEXT.someoneWhoIsNoLonger);
}

/** Qué pasó, en una frase sin sujeto: `creó la cuenta «Interbank»`. */
export function whatOf(entry: AuditEntry, names: Names): string {
  const { entity, action, entityId = '', userId } = entry;
  const value = (field: string) => valueOf(entry, field);
  const archived = valuesOf(entry).get('archived');
  /** Dentro de una frase. */
  const shown = (field: string) => value(field) ?? '—';
  const verb = VERBS[action] ?? TEXT.changed;
  const thing = Object.hasOwn(ENTITIES, entity) ? ENTITIES[entity].one : TEXT.something;
  const role = VALUES[value('role') ?? '']?.toLowerCase() ?? '';

  switch (entity) {
    case 'transaction': {
      const type = value('type');
      const what =
        type === 'TRANSFER'
          ? TEXT.aTransfer
          : type === 'INCOME'
            ? TEXT.anIncome
            : type === 'EXPENSE'
              ? TEXT.anExpense
              : '';
      const title = value('note') ?? names.things.get(value('categoryId') ?? '');
      return `${action === 'CREATE' ? TEXT.noted : verb} ${what || thing}${title ? TEXT.withTitle(title) : ''}`;
    }
    case 'contribution': {
      const goal = names.things.get(value('goalId') ?? '');
      return `${action === 'CREATE' ? TEXT.noted : verb} ${thing}${goal ? TEXT.to(goal) : ''}`;
    }
    case 'import':
      return action === 'UNDO'
        ? TEXT.undidTheImportOf(shown('fileName'))
        : TEXT.importedTransactionsFrom(shown('transactions'), shown('fileName'));
    case 'workspace':
      if (action === 'RESTORE') {
        return TEXT.createdThisSpaceFromA;
      }
      break;
    case 'member':
      return action === 'CREATE'
        ? TEXT.joinedTheSpaceAs(role)
        : action === 'UPDATE'
          ? TEXT.changedTheRoleOfTo(names.people.get(entityId) ?? TEXT.someone, role)
          : userId === entityId
            ? TEXT.leftTheSpace
            : TEXT.removed(value('name') ?? TEXT.someone);
    case 'invitation':
      return action === 'CREATE'
        ? TEXT.invitedAs(shown('email'), role)
        : userId
          ? TEXT.revokedTheInvitationTo(shown('email'))
          : TEXT.declinedTheInvitationSentTo(shown('email'));
    case 'exchange_rate':
      return `${action === 'CREATE' ? TEXT.saved : verb} ${thing}${value('from') ? TEXT.fromTo(shown('from'), shown('to')) : ''}`;
    case 'budget': {
      const category = names.things.get(value('categoryId') ?? '');
      return `${action === 'CREATE' ? TEXT.set : action === 'DELETE' ? TEXT.tookAway : verb} ${category ? TEXT.theLimitFor(category) : TEXT.aLimit}`;
    }
    case 'installment_plan':
      if (action === 'REOPEN') {
        return TEXT.setInstallmentOfBackTo(shown('installment'), shown('description'));
      }
      if (action === 'PAY') {
        const purchase = value('description');
        return TEXT.paidInstallmentOf(
          shown('installment'),
          purchase ? TEXT.quoted(purchase) : TEXT.aPurchase,
        );
      }
  }
  const title = value('name') ?? value('description') ?? names.things.get(entityId);
  const did =
    action === 'UPDATE' && archived ? (archived.after ? TEXT.putAway : TEXT.reactivated) : verb;
  return `${did} ${thing}${title ? TEXT.named(title) : ''}`;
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
    return value ? TEXT.yes : 'No';
  }
  if (Array.isArray(value)) {
    return value.map((one) => VALUES[String(one)] ?? String(one)).join(', ') || TEXT.none;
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
      return names.things.get(text) ?? TEXT.oneThatNoLongerExists;
    default:
      if (field === 'dayOfWeek') {
        return weekdayName(text as Weekday);
      }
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
