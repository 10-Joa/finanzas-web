import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { displayable } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { loadNames } from '../../core/transactions/catalog';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  byCategoryReport,
  commitmentsReport,
  exportCsv,
  listAccounts,
  listPlans,
  listRates,
  listRules,
  monthlyReport,
  weeklyReport,
} from '../../shared/api/functions';
import { BusinessDatePipe, formatDate, monthRange, todayIn } from '../../shared/format/dates';
import { MoneyPipe, formatMoney } from '../../shared/format/money';
import { EmptyState } from '../../shared/ui/empty-state';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { BarChart, ChartSeries } from './bar-chart';
import { CategoryTable } from './category-table';
import { csvFile, csvName, download } from '../../shared/format/csv';
import { RateForm } from './rate-form';
import {
  DEFAULT_PERIOD,
  PERIODS,
  averageOf,
  hasMovement,
  missingCurrencies,
  monthSteps,
  partsOf,
  percent,
  periodOf,
  rangeName,
  rangeOf,
  sumOf,
  weekSteps,
} from './report';

/** Cómo van los ingresos, los gastos y el ahorro mes a mes. El periodo y la cuenta van en la dirección. */
@Component({
  selector: 'app-reports-page',
  imports: [
    BarChart,
    BusinessDatePipe,
    CategoryTable,
    EmptyState,
    ErrorMessage,
    Figures,
    LoadState,
    MoneyPipe,
    PageHeader,
    RateForm,
    RouterLink,
  ],
  templateUrl: './reports-page.html',
  styleUrls: ['./tables.scss', './reports-page.scss'],
})
export class ReportsPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?period=3m&account=…`. */
  readonly period = input<string>();
  readonly account = input<string>();

  protected readonly periods = PERIODS;
  protected readonly defaultPeriod = DEFAULT_PERIOD;
  protected readonly both: ChartSeries[] = [
    { name: 'Ingresos', tone: 'income' },
    { name: 'Egresos', tone: 'expense' },
  ];
  protected readonly one: ChartSeries[] = [
    { name: 'Ahorro neto', tone: 'income', below: 'expense' },
  ];

  protected readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  protected readonly today = computed(() => todayIn(this.active.workspace()?.timezone ?? 'UTC'));
  protected readonly current = computed(() => this.today().slice(0, 7));
  protected readonly chosen = computed(() => periodOf(this.period()));
  private readonly range = computed(() => rangeOf(this.chosen(), this.current()));
  protected readonly subtitle = computed(() =>
    [rangeName(this.range()), this.active.workspace()?.name].filter(Boolean).join(' · '),
  );

  protected readonly names = resource({
    params: () => this.active.id() ?? undefined,
    loader: () => loadNames(this.api, this.active),
  });
  /** Las archivadas van al final: ya no se usan, pero su historia cuenta. */
  protected readonly accounts = computed(() => {
    if (!this.names.hasValue()) {
      return [];
    }
    const { accounts, names } = this.names.value();
    return accounts
      .toSorted((a, b) => Number(a.archived) - Number(b.archived))
      .map(({ id, type, archived }) => ({
        id,
        type,
        name: `${names.get(id)}${archived ? ' · archivada' : ''}`,
      }));
  });
  /** La de la dirección, si existe: la puede escribir cualquiera. */
  protected readonly filter = computed(() =>
    this.accounts().find(({ id }) => id === this.account()),
  );
  /** Qué suma y qué no, según cómo cuenta las tarjetas el espacio. */
  protected readonly criterion = computed(() => {
    const onPayment = this.active.workspace()?.cardAccountingMode === 'ON_PAYMENT';
    const filter = this.filter();
    if (filter?.type === 'CREDIT_CARD') {
      return onPayment
        ? `Los egresos de «${filter.name}» son lo que pagaste de la tarjeta. Sus compras no suman: cuentan cuando la pagas.`
        : `Los egresos de «${filter.name}» son las compras que hiciste con la tarjeta.`;
    }
    if (!this.accounts().some(({ type }) => type === 'CREDIT_CARD')) {
      return 'No cuenta el dinero que pasas entre tus cuentas.';
    }
    return onPayment
      ? 'Las compras con tarjeta cuentan cuando pagas la tarjeta. No cuenta el dinero que pasas entre tus cuentas.'
      : 'Las compras con tarjeta cuentan el día que las haces. No cuentan los pagos de tarjeta ni el dinero que pasas entre tus cuentas.';
  });

  protected readonly monthly = resource({
    params: () => {
      const id = this.active.id();
      // Con una cuenta en la dirección se espera a saber si existe
      if (!id || (this.account() && this.names.isLoading())) {
        return undefined;
      }
      return { id, period: this.chosen(), range: this.range(), filter: this.filter() };
    },
    loader: async ({ params: { period, range, filter } }) => {
      const query = { ...range, ...(filter ? { accountId: filter.id } : {}) };
      const [{ months }, weeks] = await Promise.all([
        firstValueFrom(this.api.invoke(monthlyReport, query)),
        period.months === 1 ? this.weeks(filter?.id) : undefined,
      ]);
      return { period, filter, months, steps: weeks ?? monthSteps(months, this.current()) };
    },
  });
  /** Mientras llega otro periodo se ve el anterior, atenuado y con sus propios títulos: la página no salta. */
  protected readonly shown = linkedSignal<
    ReturnType<typeof this.monthly.value>,
    ReturnType<typeof this.monthly.value>
  >({
    source: () => (this.monthly.hasValue() ? this.monthly.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
  protected readonly isEmpty = computed(() => !this.shown()?.months.some(hasMovement));
  protected readonly isCard = computed(() => this.shown()?.filter?.type === 'CREDIT_CARD');
  protected readonly average = computed(() =>
    averageOf(this.shown()?.months ?? [], this.current()),
  );
  protected readonly flows = computed(() =>
    (this.shown()?.steps ?? []).map((one) => ({ ...one, values: [one.income, one.expense] })),
  );
  protected readonly nets = computed(() =>
    (this.shown()?.steps ?? []).map((one) => ({ ...one, values: [one.net] })),
  );
  protected readonly figures = computed((): Figure[] => {
    const shown = this.shown();
    if (!shown) {
      return [];
    }
    const { income, expense, net, rate } = sumOf(shown.months);
    const money = (amount: number) => formatMoney(amount, this.base());
    const { months } = shown.period;
    const when = months === 1 ? 'este mes' : `${months} meses`;
    const flows: Figure[] = [
      { label: `Ingresos (${when})`, value: money(income), tone: 'income' },
      { label: `Egresos (${when})`, value: money(expense), tone: 'expense' },
    ];
    // De una tarjeta sola no se ahorra: restar sus pagos no dice nada
    return this.isCard()
      ? flows
      : [
          ...flows,
          {
            label: 'Ahorro neto',
            value: money(net),
            tone: net < 0 ? 'expense' : undefined,
            note:
              net < 0 ? 'Gastaste más de lo que ingresó.' : 'Lo que ingresó menos lo que gastaste.',
          },
          {
            label: 'Tasa de ahorro',
            value: rate === undefined ? '—' : percent(rate),
            tone: net < 0 && rate !== undefined ? 'expense' : undefined,
            note:
              rate === undefined ? 'No hubo ingresos.' : 'Qué parte de lo que ingresó no gastaste.',
          },
        ];
  });

  /** Siempre del mes en curso: su promedio es mensual y no se puede comparar con un periodo más largo. */
  protected readonly categories = resource({
    params: () => {
      const id = this.active.id();
      return id ? { id, month: this.current() } : undefined;
    },
    loader: ({ params: { month } }) =>
      firstValueFrom(
        this.api.invoke(byCategoryReport, { ...monthRange(month), compare: 'avg6m' as const }),
      ),
  });
  protected readonly soFar = computed(
    () =>
      `${formatDate(this.current(), 'month').split(' ')[0]} va por el día ${Number(this.today().slice(8))}. El promedio es de los 6 meses anteriores, también los que no tuvieron gastos.`,
  );

  protected readonly commitments = resource({
    params: () => this.active.id() ?? undefined,
    loader: async () => (await firstValueFrom(this.api.invoke(commitmentsReport, {}))).months,
  });
  protected readonly owed = computed(() =>
    this.commitments.hasValue()
      ? this.commitments.value().map((month) => ({
          month: month.month,
          total: month.total,
          parts: partsOf(month)
            .map(({ name, amount }) => `${name} ${this.plain(amount)}`)
            .join(' + '),
        }))
      : [],
  );
  protected readonly owesNothing = computed(() => this.owed().every(({ total }) => total === 0));
  /** La primera moneda sin tipo de cambio, si es por eso que no se pudieron sumar y se puede guardar. */
  protected readonly missing = resource({
    params: () => {
      const error = this.commitments.error();
      return error instanceof ApiError &&
        error.code === 'EXCHANGE_RATE_REQUIRED' &&
        this.active.canEdit()
        ? { error }
        : undefined;
    },
    loader: async () => {
      const [{ accounts }, plans, rules, rates] = await Promise.all([
        loadNames(this.api, this.active),
        firstValueFrom(this.api.invoke(listPlans)),
        firstValueFrom(this.api.invoke(listRules)),
        firstValueFrom(this.api.invoke(listRates)),
      ]);
      const known = { base: this.base(), today: this.today() };
      return missingCurrencies(accounts, plans, rules, rates, known).at(0) ?? '';
    },
  });
  protected readonly missingCurrency = computed(() =>
    this.missing.hasValue() ? this.missing.value() : '',
  );

  protected readonly exporting = signal(false);
  protected readonly exportError = signal<DisplayableError | null>(null);

  constructor() {
    inject(Transactions).onChange(() => {
      this.names.reload();
      this.monthly.reload();
      this.categories.reload();
      this.commitments.reload();
    });
  }

  /** Un mes solo se ve por semanas: con una barra no se sabría cómo va. */
  private async weeks(accountId?: string) {
    const [report, accounts] = await Promise.all([
      firstValueFrom(this.api.invoke(weeklyReport, { month: this.current() })),
      firstValueFrom(this.api.invoke(listAccounts, { includeArchived: true })),
    ]);
    const mode = this.active.workspace()?.cardAccountingMode ?? 'ON_PAYMENT';
    return weekSteps(report, accounts, {
      ...{ month: this.current(), today: this.today(), mode, accountId },
    });
  }

  protected plain(amount: number): string {
    return formatMoney(amount, this.base(), { symbol: false });
  }

  protected choose(account: string): void {
    void this.router.navigate([], {
      queryParams: { account: account || null },
      queryParamsHandling: 'merge',
    });
  }

  protected async export(): Promise<void> {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.exportError.set(null);
    const range = this.range();
    try {
      download(csvFile(await firstValueFrom(this.api.invoke(exportCsv, range))), csvName(range));
      this.toaster.show(
        `Descargado: ${rangeName(range).toLowerCase()}${this.filter() ? ', de todas las cuentas' : ''}.`,
      );
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.exportError.set(displayable(error));
    } finally {
      this.exporting.set(false);
    }
  }
}
