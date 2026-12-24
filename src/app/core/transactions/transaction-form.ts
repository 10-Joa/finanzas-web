import { Dialog } from '@angular/cdk/dialog';
import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import {
  createCategory,
  createTransaction,
  listTransactions,
  restoreCategory,
  updateTransaction,
  setRate,
} from '../../shared/api/functions';
import {
  Category,
  CategoryKind,
  Transaction,
  TransactionInput,
  TxType,
} from '../../shared/api/models';
import { amountText, parseAmount, parseRate, rateText } from '../../shared/format/amounts';
import { categoryTree } from '../../shared/format/category-tree';
import { formatDate, todayIn } from '../../shared/format/dates';
import { TX_TYPE_LABELS } from '../../shared/format/labels';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { amountProblem, positiveAmount } from '../forms/amount-rules';
import { apiForm } from '../forms/api-form';
import { ApiError } from '../http/api-error';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Catalog } from './catalog';
import {
  Entry,
  EntryContext,
  SaveAttempt,
  currencies,
  effectiveRate,
  looksSame,
  shortMessage,
  shortOf,
  suggestedRate,
  toInput,
} from './entry';
import { TransactionStart, Transactions } from './transactions';

/** En la lista de categorías: crear una. */
const NEW_CATEGORY = 'NEW';

/** Para qué es cada tipo: sale debajo al elegirlo, y también al pasar el puntero. */
const TYPES: readonly { value: TxType; label: string; lead: string; help: string }[] = [
  {
    value: 'EXPENSE',
    label: 'Egreso',
    lead: 'Dinero que sale:',
    help: 'una compra, un recibo o un pago a alguien.',
  },
  {
    value: 'INCOME',
    label: 'Ingreso',
    lead: 'Dinero que entra:',
    help: 'tu sueldo, una venta o alguien que te paga.',
  },
  {
    value: 'TRANSFER',
    label: 'Transferir',
    lead: 'Mueve dinero entre tus cuentas:',
    help: 'no cuenta como gasto ni como ingreso. Si pagas a alguien, usa Egreso; si te pagan, Ingreso.',
  },
];

/** Registrar o editar un egreso, un ingreso o una transferencia. */
@Component({
  selector: 'app-transaction-form',
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, MoneyPipe, RouterLink, SubmitButton],
  template: `
    <form class="form" [formRoot]="form.fields">
      @if (!start().heading) {
        <fieldset class="segmented" [class.expense]="form.model().type === 'EXPENSE'">
          <legend>Tipo</legend>
          @for (type of types; track type.value) {
            <label>
              <input
                type="radio"
                [value]="type.value"
                [title]="type.lead + ' ' + type.help"
                [formField]="form.fields.type"
              />
              <span>{{ type.label }}</span>
            </label>
          }
        </fieldset>
        @for (type of types; track type.value) {
          @if (type.value === form.model().type) {
            <p class="notice flush">
              <strong>{{ type.lead }}</strong> {{ type.help }}
            </p>
          }
        }
      }
      <div class="pair">
        <app-field [label]="money().asksToAmount ? 'Monto que sale' : 'Monto'">
          <div class="amount">
            <input
              #amount
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [class.expense]="form.model().type === 'EXPENSE'"
              [class.income]="form.model().type === 'INCOME'"
              [formField]="form.fields.amount"
            />
            <span>{{ money().from }}</span>
          </div>
        </app-field>
        <app-field [label]="transfer() ? 'Desde' : 'Cuenta'">
          <select appControl [formField]="form.fields.accountId">
            @for (account of accounts(); track account.id) {
              <option [value]="account.id">{{ catalog().names.get(account.id) }}</option>
            }
          </select>
        </app-field>
        @if (transfer()) {
          <app-field label="Hacia">
            <select appControl [formField]="form.fields.toAccountId">
              <option value="">Elige una cuenta</option>
              @for (account of accounts(); track account.id) {
                <option [value]="account.id">{{ catalog().names.get(account.id) }}</option>
              }
            </select>
          </app-field>
        }
        @if (money().asksToAmount) {
          <app-field label="Monto que entra">
            <div class="amount">
              <input
                appControl
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                [formField]="form.fields.toAmount"
              />
              <span>{{ money().to }}</span>
            </div>
          </app-field>
        }
      </div>
      @if (money().asksRate) {
        <div class="notice rate">
          <app-field [label]="'Tipo de cambio: ' + base() + ' por 1 ' + money().from">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.exchangeRate"
            />
          </app-field>
          <p>
            @if (inBase(); as amount) {
              <strong>Equivale a {{ amount | money: base() }}</strong>
            }
            @if (card()) {
              <span class="hint">Es aproximado: el banco usará el suyo al cobrarte.</span>
            }
          </p>
        </div>
      } @else if (money().implied && inBase()) {
        <p class="hint">
          Tipo de cambio: {{ impliedRate() }} {{ base() }} por 1 {{ money().from }}.
        </p>
      }
      @if (noCategories()) {
        <div class="notice flush">
          <p>
            Aún no tienes categorías de
            {{ form.model().type === 'INCOME' ? 'ingresos' : 'egresos' }}. Escribe aquí la primera,
            o crea varias en Ajustes.
          </p>
          <a class="link" routerLink="/settings/categories">Ir a Categorías en Ajustes</a>
        </div>
      }
      @if (!transfer() && compact()) {
        @if (!noCategories()) {
          <fieldset
            class="chips"
            [attr.aria-describedby]="categoryError() ? 'category-error' : null"
          >
            <legend>Categoría</legend>
            @for (category of categories(); track category.id) {
              <label>
                <input type="radio" [value]="category.id" [formField]="form.fields.categoryId" />
                <span>{{ category.label }}</span>
              </label>
            }
            <label>
              <input type="radio" [value]="newCategory" [formField]="form.fields.categoryId" />
              <span>+ Crear</span>
            </label>
            <p id="category-error" aria-live="polite">{{ categoryError() }}</p>
          </fieldset>
        }
        @if (creating()) {
          <app-field label="Nombre de la nueva categoría">
            <input
              appControl
              autocomplete="off"
              placeholder="Ej.: Gym"
              [formField]="form.fields.categoryName"
            />
          </app-field>
        }
      }
      <div class="pair">
        <app-field label="Fecha">
          <input appControl type="date" [formField]="form.fields.date" />
        </app-field>
        @if (!transfer() && !compact()) {
          @if (!noCategories()) {
            <app-field label="Categoría">
              <select appControl [formField]="form.fields.categoryId">
                <option value="">Elige una categoría</option>
                @for (category of categories(); track category.id) {
                  <option [value]="category.id">{{ category.label }}</option>
                }
                <option [value]="newCategory">+ Crear categoría…</option>
              </select>
            </app-field>
          }
          @if (creating()) {
            <app-field label="Nombre de la nueva categoría">
              <input
                appControl
                autocomplete="off"
                placeholder="Ej.: Gym"
                [formField]="form.fields.categoryName"
              />
            </app-field>
          }
        }
        <app-field label="Nota (opcional)">
          <input
            appControl
            autocomplete="off"
            [placeholder]="transfer() ? '' : 'Ej.: Mercado'"
            [formField]="form.fields.note"
          />
        </app-field>
        @if (asksProject()) {
          <app-field label="Proyecto (opcional)">
            <select appControl [formField]="form.fields.projectId">
              <option value="">Ninguno</option>
              @for (project of projects(); track project.id) {
                <option [value]="project.id">{{ project.name }}</option>
              }
            </select>
          </app-field>
        }
      </div>
      <label class="check">
        <input
          type="checkbox"
          title="Se guarda para después: no cambia tus saldos hasta que lo marques como pagado."
          [formField]="form.fields.pending"
        />
        Pendiente (aún no pagado)
      </label>
      <div role="alert">
        @if (repeated(); as known) {
          <p class="notice same">{{ describe(known) }}</p>
        }
      </div>
      <app-error-message [error]="form.error()" />
      <div class="actions">
        @if (start().original) {
          <button
            type="button"
            class="btn btn-danger first"
            [attr.aria-disabled]="busy() || null"
            (click)="remove()"
          >
            Eliminar
          </button>
        }
        <button type="button" class="btn" [attr.aria-disabled]="busy() || null" (click)="cancel()">
          Cancelar
        </button>
        <app-submit-button
          [label]="
            repeated() ? 'Guardar de todos modos' : start().original ? 'Guardar cambios' : 'Guardar'
          "
          [busy]="busy()"
          [wait]="form.wait()"
        />
      </div>
    </form>
  `,
  styles: `
    .pair {
      display: grid;
      align-items: start;
      gap: var(--space-3);

      @media (width >= 480px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    .expense :checked + span {
      border-color: var(--color-expense);
      background: var(--color-expense);
    }
    .amount {
      position: relative;

      input {
        padding-inline-end: 3.25rem;
        font-size: var(--text-kpi);
        font-weight: 700;
      }
      span {
        position: absolute;
        inset-block: 0;
        inset-inline-end: 10px;
        display: grid;
        place-items: center;
        color: var(--color-text-muted);
        pointer-events: none;
      }
      .expense {
        color: var(--color-expense);
      }
      .income {
        color: var(--color-income);
      }
    }
    .notice {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .flush {
      margin-block-end: 0;
    }
    .rate .hint {
      display: block;
    }
    .rate {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2) var(--space-4);

      app-field {
        flex: 1 1 10rem;
      }
      p {
        flex: 1 1 8rem;
        align-content: center;
        min-block-size: var(--touch);
      }
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;

      legend {
        margin-block-end: var(--space-1);
        padding: 0;
        color: var(--color-text-muted);
        font-size: var(--text-sm);
      }
      label {
        position: relative;
        display: grid;
        min-block-size: var(--touch);
        min-inline-size: var(--touch);
        max-inline-size: 100%;
      }
      input {
        position: absolute;
        inset: 0;
        z-index: 1;
        inline-size: 100%;
        block-size: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
      }
      span {
        display: grid;
        place-items: center;
        padding-inline: var(--space-3);
        border: 1px solid var(--color-field-border);
        border-radius: calc(var(--touch) / 2);
        background: var(--color-surface);
        overflow-wrap: anywhere;
      }
      :checked + span {
        border-color: var(--color-primary);
        background: var(--color-primary-soft);
        color: var(--color-primary-strong);
        font-weight: 600;
      }
      :focus-visible + span {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
      }
      p {
        flex-basis: 100%;
        color: var(--color-danger);
        font-size: var(--text-sm);
      }
      p:empty {
        display: none;
      }
    }
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: var(--touch);

      input {
        flex: none;
        inline-size: 1.25rem;
        block-size: 1.25rem;
        margin: 0;
        accent-color: var(--color-primary);
      }
    }
    .first {
      margin-inline-end: auto;
    }
  `,
})
export class TransactionForm implements OnInit {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly active = inject(ActiveWorkspace);
  readonly start = input.required<TransactionStart>();
  readonly catalog = input.required<Catalog>();
  readonly compact = input(false);
  readonly working = output<boolean>();
  readonly done = output();
  private readonly amountBox = viewChild.required<ElementRef<HTMLInputElement>>('amount');

  protected readonly types = TYPES;
  protected readonly newCategory = NEW_CATEGORY;
  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  private readonly today = () => todayIn(this.active.workspace()?.timezone ?? 'UTC');
  private readonly attempt = new SaveAttempt();

  protected readonly form = apiForm<Entry>({
    initial: {
      type: 'EXPENSE',
      amount: '',
      accountId: '',
      toAccountId: '',
      toAmount: '',
      exchangeRate: '',
      date: '',
      categoryId: '',
      categoryName: '',
      note: '',
      projectId: '',
      pending: false,
    },
    rules: (path) => {
      positiveAmount(path.amount);
      validate(path.amount, () => {
        const available = shortOf(this.form.model(), this.context(), this.catalog().balances);
        return available === undefined
          ? undefined
          : { kind: 'short', message: this.short(available) };
      });
      required(path.date, { message: 'Elige la fecha.' });
      maxLength(path.note, 500, { message: 'Usa hasta 500 caracteres.' });
      validate(path.date, ({ value, valueOf }) =>
        value() > this.today() && !valueOf(path.pending)
          ? {
              kind: 'future',
              message: 'Ese día aún no llega. Marca «Pendiente» para anotarlo desde ahora.',
            }
          : undefined,
      );
      validate(path.categoryId, ({ value, valueOf }) =>
        valueOf(path.type) !== 'TRANSFER' && !value()
          ? { kind: 'required', message: 'Elige una categoría.' }
          : undefined,
      );
      validate(path.categoryName, ({ value, valueOf }) =>
        valueOf(path.type) === 'TRANSFER' || valueOf(path.categoryId) !== NEW_CATEGORY
          ? undefined
          : !value().trim()
            ? { kind: 'required', message: 'Escribe el nombre de la categoría.' }
            : value().trim().length > 80
              ? { kind: 'maxLength', message: 'Usa hasta 80 caracteres.' }
              : undefined,
      );
      validate(path.toAccountId, ({ value, valueOf }) =>
        valueOf(path.type) !== 'TRANSFER'
          ? undefined
          : !value()
            ? { kind: 'required', message: 'Elige a qué cuenta va.' }
            : value() === valueOf(path.accountId)
              ? { kind: 'same', message: 'Elige una cuenta distinta de la de origen.' }
              : undefined,
      );
      validate(path.toAmount, ({ value }) =>
        this.money().asksToAmount ? amountProblem(value()) : undefined,
      );
      validate(path.exchangeRate, ({ value }) =>
        this.money().asksRate && parseRate(value()) === null
          ? { kind: 'rate', message: 'Escribe el tipo de cambio, como 3.74.' }
          : undefined,
      );
    },
    fieldOfCode: {
      AMOUNT_MUST_BE_POSITIVE: 'amount',
      CATEGORY_KIND_MISMATCH: 'categoryId',
      CATEGORY_NAME_TAKEN: 'categoryName',
      TRANSFER_SAME_ACCOUNT: 'toAccountId',
    },
    send: () => this.save(),
  });

  protected readonly busy = this.form.busy;

  protected readonly transfer = computed(() => this.form.model().type === 'TRANSFER');
  /** Una archivada solo si el movimiento que se edita ya la tenía. */
  protected readonly accounts = computed(() => {
    const { original } = this.start();
    return this.catalog().accounts.filter(
      ({ id, archived }) => !archived || id === original?.accountId || id === original?.toAccountId,
    );
  });
  protected readonly projects = computed(() =>
    this.catalog().projects.filter(
      ({ id, status }) =>
        (status !== 'DONE' && status !== 'CANCELLED') || id === this.start().original?.projectId,
    ),
  );
  protected readonly asksProject = computed(
    () => this.form.model().type === 'EXPENSE' && this.projects().length > 0,
  );
  /** Creadas o reactivadas desde aquí: aún no están en lo que se pidió al abrir. */
  private readonly added = signal<readonly Category[]>([]);
  private readonly allCategories = computed(() => [
    ...this.catalog().categories.filter(({ id }) => !this.added().some((own) => own.id === id)),
    ...this.added(),
  ]);
  protected readonly creating = computed(
    () => !this.transfer() && this.form.model().categoryId === NEW_CATEGORY,
  );
  protected readonly categories = computed(() => {
    const { type } = this.form.model();
    if (type === 'TRANSFER') {
      return [];
    }
    const { roots, archived } = categoryTree(this.allCategories(), type);
    const own = archived.filter(({ id }) => id === this.start().original?.categoryId);
    return [
      ...roots.flatMap(({ category, children }) => [
        { id: category.id, label: category.name },
        ...children.map(({ id, name }) => ({ id, label: `${category.name} · ${name}` })),
      ]),
      ...own.map(({ id, name }) => ({ id, label: `${name} (archivada)` })),
    ];
  });
  /** De este tipo. Se pide el nombre directamente, sin una lista vacía. */
  protected readonly noCategories = computed(
    () => !this.transfer() && this.categories().length === 0,
  );
  private openedByItself = false;
  protected readonly categoryError = computed(() => {
    const state = this.form.fields.categoryId();
    return state.touched() && state.dirty() ? (state.errors().at(0)?.message ?? '') : '';
  });

  private readonly context = computed<EntryContext>(() => ({
    accounts: this.catalog().accounts,
    base: this.base(),
    original: this.start().original,
    projects: this.projects().length > 0,
  }));
  protected readonly money = computed(() => currencies(this.form.model(), this.context()));
  /** Con tarjeta no se sabe aún a cuánto lo cobrará el banco. */
  protected readonly card = computed(() =>
    this.catalog().accounts.some(
      ({ id, type }) => id === this.form.model().accountId && type === 'CREDIT_CARD',
    ),
  );
  private readonly rate = computed(() => effectiveRate(this.form.model(), this.context()));
  protected readonly impliedRate = computed(() => rateText(this.rate()));
  protected readonly inBase = computed(() => {
    const amount = parseAmount(this.form.model().amount);
    const rate = this.rate();
    return amount && rate ? Math.round(amount * rate * 100) / 100 : null;
  });

  /** El que se propone: el suyo si se edita y, si no, el último guardado a esa fecha. */
  private readonly proposed = computed(() => {
    const { from, asksRate } = this.money();
    if (!from || !asksRate) {
      return null;
    }
    const { original } = this.start();
    return rateText(
      original?.currency === from && original.exchangeRate
        ? original.exchangeRate
        : suggestedRate(this.catalog().rates, from, this.base(), this.form.model().date),
    );
  });
  private lastProposed: { currency?: string; text: string } = { text: '' };

  private readonly warned = signal<Transaction | null>(null);
  /** El aviso de repetido, mientras siga siendo cierto con lo que hay escrito. */
  protected readonly repeated = computed(() => {
    const known = this.warned();
    return known && looksSame(known, toInput(this.form.model(), this.context())) ? known : null;
  });

  constructor() {
    effect(() => this.working.emit(this.busy()));
    // Lo que la persona escribió no se toca, salvo que cambie de moneda
    effect(() => {
      const text = this.proposed();
      const currency = this.money().from;
      untracked(() => {
        if (text === null) {
          return;
        }
        const { exchangeRate } = this.form.model();
        const own =
          currency === this.lastProposed.currency && exchangeRate !== this.lastProposed.text;
        // Sin la comparación se escribiría a sí mismo sin parar
        if (!own && exchangeRate !== text) {
          this.form.model.update((value) => ({ ...value, exchangeRate: text }));
        }
        this.lastProposed = { currency, text };
      });
    });
    // Una categoría de egreso no vale para un ingreso, y sin ninguna se pasa a crear la primera
    effect(() => {
      const { type, categoryId } = this.form.model();
      if (this.noCategories()) {
        this.openedByItself = true;
        if (categoryId !== NEW_CATEGORY) {
          this.form.model.update((value) => ({ ...value, categoryId: NEW_CATEGORY }));
        }
        return;
      }
      if (type !== 'TRANSFER' && this.openedByItself) {
        this.openedByItself = false;
        if (categoryId === NEW_CATEGORY) {
          this.form.model.update((value) => ({ ...value, categoryId: '' }));
          return;
        }
      }
      if (
        type !== 'TRANSFER' &&
        categoryId &&
        categoryId !== NEW_CATEGORY &&
        !this.categories().some((c) => c.id === categoryId)
      ) {
        this.form.model.update((value) => ({ ...value, categoryId: '' }));
      }
    });
    // El diálogo se abrió antes de tener los datos: el foco se pone ahora
    afterNextRender(() => this.amountBox().nativeElement.focus());
  }

  ngOnInit(): void {
    const { original } = this.start();
    this.form.model.set(original ? this.read(original) : this.blank());
  }

  private read(original: Transaction): Entry {
    const to = this.catalog().accounts.find(({ id }) => id === original.toAccountId);
    return {
      type: original.type,
      amount: amountText(original.amount, original.currency),
      accountId: original.accountId,
      toAccountId: original.toAccountId ?? '',
      toAmount: amountText(original.toAmount, to?.currency ?? original.currency),
      exchangeRate: '',
      date: original.date,
      categoryId: original.categoryId ?? '',
      categoryName: '',
      note: original.note ?? '',
      projectId: original.projectId ?? '',
      pending: original.status === 'PLANNED',
    };
  }

  private blank(): Entry {
    const { type = 'EXPENSE', accountId, toAccountId = '', arrives } = this.start();
    const to = this.catalog().accounts.find(({ id }) => id === toAccountId);
    const usable = this.accounts().filter(({ id }) => id !== toAccountId);
    const money = usable.filter((account) => account.type !== 'CREDIT_CARD');
    // Para pagar una tarjeta, mejor una cuenta de su misma moneda
    const from =
      usable.find(({ id }) => id === accountId) ??
      money.find(({ currency }) => currency === (to?.currency ?? this.base())) ??
      money.at(0) ??
      usable.at(0);
    const arrival = to && arrives ? amountText(arrives, to.currency) : '';
    const sameCurrency = from?.currency === to?.currency;
    return {
      type,
      amount: sameCurrency ? arrival : '',
      accountId: from?.id ?? this.accounts().at(0)?.id ?? '',
      toAccountId,
      toAmount: sameCurrency ? '' : arrival,
      exchangeRate: '',
      date: this.today(),
      categoryId: '',
      categoryName: '',
      note: '',
      projectId: '',
      pending: false,
    };
  }

  protected describe({ type, amount, currency, date, note }: Transaction): string {
    const what = `${TX_TYPE_LABELS[type].toLowerCase()} de ${formatMoney(amount, currency)}`;
    const detail = note ? `: «${note}»` : '';
    return `Ya anotaste ${type === 'TRANSFER' ? 'una' : 'un'} ${what} el ${formatDate(date)} en esa cuenta${detail}. Si es otro, guárdalo de todos modos.`;
  }

  private async save(): Promise<void> {
    const { original } = this.start();
    if (await this.mayBeRepeated(toInput(this.form.model(), this.context()))) {
      return;
    }
    // Después del aviso: si la persona no sigue, no queda una categoría sin usar
    if (this.creating()) {
      await this.createCategory();
    }
    const body = toInput(this.form.model(), this.context());
    await firstValueFrom(
      original
        ? this.api.invoke(updateTransaction, { transactionId: original.id, body })
        : this.api.invoke(createTransaction, {
            'Idempotency-Key': this.attempt.keyFor(body),
            body,
          }),
    );
    await this.rememberRate(body);
    this.toaster.show(original ? 'Cambios guardados.' : 'Movimiento guardado.');
    this.transactions.notify();
    this.done.emit();
  }

  /** Queda elegida: si después falla el movimiento, al reintentar no se crea otra vez. */
  private async createCategory(): Promise<void> {
    const { type, categoryName } = this.form.model();
    const kind: CategoryKind = type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const name = categoryName.trim();
    const known = this.allCategories().find(
      (one) => one.kind === kind && !one.parentId && one.name.toLowerCase() === name.toLowerCase(),
    );
    // Si ya la tiene se usa esa, y si la había archivado vuelve a estar activa
    const chosen = !known
      ? await firstValueFrom(this.api.invoke(createCategory, { body: { name, kind } }))
      : known.archived
        ? await firstValueFrom(this.api.invoke(restoreCategory, { categoryId: known.id }))
        : known;
    this.added.update((all) => [...all, chosen]);
    this.form.model.update((value) => ({ ...value, categoryId: chosen.id, categoryName: '' }));
  }

  /** Avisa una vez. No pregunta si es un reintento: el «repetido» sería el mismo, que sí llegó. */
  private async mayBeRepeated(body: TransactionInput): Promise<boolean> {
    const { original } = this.start();
    if (this.repeated() || this.attempt.isRetry(body) || (original && looksSame(original, body))) {
      return false;
    }
    try {
      const { date, accountId, type } = body;
      const { items } = await firstValueFrom(
        this.api.invoke(listTransactions, { from: date, to: date, accountId, type, limit: 200 }),
      );
      const known = items.find((item) => item.id !== original?.id && looksSame(item, body));
      this.warned.set(known ?? null);
      return known !== undefined;
    } catch (error) {
      // Es solo una ayuda: si no se puede comprobar, no impide guardar
      if (!(error instanceof ApiError)) throw error;
      return false;
    }
  }

  /** El servidor no guarda aparte el tipo de cambio de un movimiento: con esto se propone el último que se escribió. */
  private async rememberRate({ exchangeRate: rate, date }: TransactionInput): Promise<void> {
    const { from } = this.money();
    const known =
      !from ||
      !rate ||
      date > this.today() ||
      rate === this.start().original?.exchangeRate ||
      rate === suggestedRate(this.catalog().rates, from, this.base(), date);
    if (known) {
      return;
    }
    try {
      const body = { fromCurrency: from, toCurrency: this.base(), date, rate };
      await firstValueFrom(this.api.invoke(setRate, { body }));
    } catch (error) {
      // El movimiento ya está guardado: esto solo ayuda al siguiente
      if (!(error instanceof ApiError)) throw error;
    }
  }

  private short(available: number): string {
    const { accountId } = this.form.model();
    return shortMessage(
      this.catalog().names.get(accountId) ?? '',
      available,
      this.money().from ?? this.base(),
    );
  }

  protected remove(): void {
    const { original } = this.start();
    if (!original || this.busy()) {
      return;
    }
    const { note, amount, currency, date, type } = original;
    const what = note ? `«${note}»` : TX_TYPE_LABELS[type];
    askToConfirm(this.dialog, {
      heading: '¿Eliminar este movimiento?',
      message: `${what}, ${formatMoney(amount, currency)}, del ${formatDate(date)}. Dejará de contar en tus saldos.`,
      action: 'Eliminar',
      run: async () => {
        await this.transactions.remove(original);
        this.done.emit();
      },
    });
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.done.emit();
    }
  }
}
