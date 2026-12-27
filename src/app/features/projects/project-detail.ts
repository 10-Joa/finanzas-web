import { Dialog } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { Catalog } from '../../core/transactions/catalog';
import { describe } from '../../core/transactions/describe';
import { SettleTitle } from '../../core/transactions/settle-title';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  deleteArea,
  deleteItem,
  deleteProject,
  listTransactions,
  updateProject,
} from '../../shared/api/functions';
import {
  ProjectArea,
  ProjectItem,
  ProjectItemSummary,
  ProjectStatus,
  ProjectSummary,
  Transaction,
} from '../../shared/api/models';
import { todayIn } from '../../shared/format/dates';
import { formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { PLAIN_DIALOG, openForm } from '../../shared/ui/dialog-frame';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { ProgressBar } from '../../shared/ui/progress-bar';
import { Toaster } from '../../shared/ui/toast';
import { AreaDialog, AreaDialogData } from './area-dialog';
import { ItemDialog, ItemDialogData } from './item-dialog';
import { PaymentDialog, PaymentDialogData } from './payment-dialog';
import {
  ITEM_STATUS,
  byMonth,
  costOf,
  costParts,
  detectedStatus,
  itemsBudget,
  itemsOf,
  itemsPaid,
  numbered,
  paidOutside,
  paidPercent,
  period,
  pending,
  statusOf,
} from './project';
import { openProject } from './project-dialog';
import { askToRemoveItem } from './remove-item';
import { ScheduleDialog, ScheduleDialogData } from './schedule-dialog';
import { StatusTag } from './status-tag';
import { rangeOf, timeline } from './timeline';
import { TimelineDialog, TimelineDialogData } from './timeline-dialog';

type View = 'items' | 'planned' | 'paid';

/** Un proyecto: cuánto cuesta, sus trabajos por área y sus pagos. */
@Component({
  selector: 'app-project-detail',
  imports: [Figures, LoadState, NgTemplateOutlet, ProgressBar, RouterLink, SettleTitle, StatusTag],
  templateUrl: './project-detail.html',
  styleUrl: './project-detail.scss',
})
export class ProjectDetail {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(Injector);
  private readonly toaster = inject(Toaster);
  protected readonly transactions = inject(Transactions);
  protected readonly active = inject(ActiveWorkspace);
  readonly summary = input.required<ProjectSummary>();
  readonly catalog = input.required<Catalog>();
  /** Se están pidiendo datos nuevos: aún no se puede decir que no hay nada. */
  readonly reloading = input(false);
  readonly removed = output();
  private readonly viewsTitle = viewChild.required<ElementRef<HTMLElement>>('views');

  private readonly projectId = computed(() => this.summary().project.id);
  protected readonly project = computed(() => {
    const { project } = this.summary();
    const { location, responsible, note } = project;
    return {
      name: project.name,
      detail: [location, responsible && `Responsable: ${responsible}`, period(project), note]
        .filter(Boolean)
        .join(' · '),
    };
  });
  protected readonly status = computed(() => statusOf(this.summary()));
  protected readonly closed = computed(() => ['DONE', 'CANCELLED'].includes(this.status()));
  /** Terminó solo, porque está todo pagado: no se reabre cambiando el estado. */
  protected readonly paidOff = computed(
    () => this.status() === 'DONE' && detectedStatus(this.summary()) === 'DONE',
  );
  /** Los trabajos están pagados y sobra presupuesto: solo la persona sabe si ya acabó. */
  protected readonly leftover = computed(() => {
    const summary = this.summary();
    const { remaining = 0, plannedPayments } = summary;
    return this.status() === 'IN_PROGRESS' &&
      remaining > 0 &&
      plannedPayments.length === 0 &&
      itemsPaid(summary) &&
      this.cost().missing === 0
      ? this.money(remaining)
      : null;
  });
  protected readonly changing = signal(false);
  /** Una cosa a la vez. Al cambiar de proyecto se vuelve a los trabajos. */
  protected readonly view = linkedSignal<string, View>({
    source: this.projectId,
    computation: () => 'items',
  });
  private readonly base = computed(() => this.active.workspace()?.baseCurrency ?? '');
  private readonly items = computed(() => itemsOf(this.summary()));
  protected readonly hasItems = computed(() => this.items().length > 0);
  protected readonly canPay = computed(() =>
    this.catalog().accounts.some(({ archived }) => !archived),
  );
  protected readonly outside = computed(() => {
    const amount = paidOutside(this.summary());
    return this.hasItems() && amount > 0 ? this.money(amount) : null;
  });
  private readonly cost = computed(() => costOf(this.summary()));
  /** Cuánto pasa del total que puso la persona con lo que falta de los trabajos. Si es por lo pagado, ya lo dice su tarjeta. */
  protected readonly excess = computed(() => {
    const total = this.summary().project.budgetTotal;
    const cost = this.cost();
    return total && cost.missing > 0 && cost.total > total && !this.paidOff()
      ? {
          cost: this.money(cost.total),
          over: this.money(cost.total - total),
          parts: costParts(cost, (value) => this.money(value)),
        }
      : null;
  });
  /** De dónde sale el presupuesto, o cuánto de él queda libre. */
  private readonly budgetNote = computed(() => {
    const total = this.summary().project.budgetTotal;
    if (!this.hasItems() || this.excess() || this.closed()) {
      return undefined;
    }
    if (!total) {
      return itemsBudget(this.summary()) > 0 ? 'La suma de tus trabajos.' : undefined;
    }
    const free = total - this.cost().total;
    return free > 0
      ? `Quedan ${this.money(free)} libres: sin pagar, programar ni poner en trabajos.`
      : 'No queda nada libre.';
  });

  protected readonly figures = computed((): Figure[] => {
    const { budget, paid, remaining, durationWeeks: weeks } = this.summary();
    const percent = paidPercent(paid, budget);
    const parts = pending(this.summary());
    const over = remaining !== undefined && remaining < 0;
    return [
      {
        label: 'Presupuesto',
        value: budget ? this.money(budget) : 'Sin definir',
        note: this.budgetNote(),
      },
      {
        label: 'Pagado',
        value: this.money(paid),
        tone: 'income',
        note: percent === undefined ? undefined : `El ${percent} % del presupuesto.`,
        action: paid > 0 ? { label: 'Ver pagos', run: () => this.show('paid') } : undefined,
      },
      ...(remaining === undefined
        ? []
        : [
            {
              label: over ? 'Pagado de más' : 'Falta pagar',
              value: this.money(Math.abs(remaining)),
              tone: remaining === 0 ? undefined : ('expense' as const),
              note:
                parts.planned > 0 && parts.free > 0
                  ? `${this.money(parts.planned)} programados y ${this.money(parts.free)} sin programar.`
                  : undefined,
              action:
                parts.total > 0
                  ? { label: 'Ver por pagar', run: () => this.show('planned') }
                  : undefined,
            },
          ]),
      ...this.duration(weeks),
    ];
  });

  /** Terminado o cancelado, el plazo ya no corre. */
  private readonly today = computed(() =>
    this.closed() ? undefined : todayIn(this.active.workspace()?.timezone ?? 'UTC'),
  );

  private duration(weeks: number | undefined): Figure[] {
    const [range, today] = [rangeOf(this.summary()), this.today()];
    if (!weeks || !range) {
      return today && this.active.canEdit()
        ? [
            {
              label: 'Duración',
              value: 'Sin fechas',
              action: { label: 'Poner fechas', run: () => this.edit() },
            },
          ]
        : [];
    }
    const now = today ? timeline(range, today) : undefined;
    return [
      {
        label: 'Duración',
        value: `${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`,
        bar: now && {
          filled: now.percent,
          level: now.level,
          label: [now.progress, now.outlook].filter(Boolean).join(' '),
        },
        action: { label: 'Ver calendario', run: () => this.showTimeline(range) },
      },
    ];
  }

  private showTimeline(range: { start: string; end: string }): void {
    const data: TimelineDialogData = { name: this.project().name, range, today: this.today() };
    const opened = this.dialog.open<boolean>(TimelineDialog, { ...PLAIN_DIALOG, data });
    opened.closed.subscribe((change) => {
      if (change) {
        this.edit();
      }
    });
  }

  /** Cambia de vista y baja hasta ella. */
  private show(view: View): void {
    this.view.set(view);
    const target = this.viewsTitle().nativeElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // La vista nueva puede ser más alta: hasta que se dibuja no hay a dónde bajar
    afterNextRender(
      () => {
        target.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
        // Con teclado o lector de pantalla se sigue desde ahí
        target.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Las áreas y, al final, lo que no tiene ninguna. */
  protected readonly groups = computed(() => {
    const { areas, unassignedItems } = this.summary();
    return [
      ...areas.map(({ area, budget, paid, items }) => ({
        id: area.id,
        area: area,
        name: area.name,
        detail: budget ? `Pagado ${this.money(paid)} de ${this.money(budget)}` : '',
        percent: paidPercent(paid, budget),
        items: items.map((one) => this.describeItem(one)),
      })),
      ...(unassignedItems.length > 0
        ? [
            {
              id: 'none',
              area: undefined,
              name: areas.length > 0 ? 'Sin área' : 'Trabajos',
              detail: '',
              percent: undefined,
              items: unassignedItems.map((one) => this.describeItem(one)),
            },
          ]
        : []),
    ];
  });

  /** Todos los hechos: hacen falta para saber cuál es el «3 de 4». */
  protected readonly payments = resource({
    params: () => this.projectId(),
    loader: async ({ params: projectId }) => {
      const all: Transaction[] = [];
      let cursor: string | undefined;
      do {
        const page = await firstValueFrom(
          this.api.invoke(listTransactions, { projectId, status: 'POSTED', limit: 200, cursor }),
        );
        all.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      return all;
    },
  });
  private readonly paid = computed(() => (this.payments.hasValue() ? this.payments.value() : []));
  protected readonly rows = computed(() => {
    const { plannedPayments } = this.summary();
    const planned = [...plannedPayments].sort((a, b) => a.date.localeCompare(b.date));
    const names = numbered([...planned, ...this.paid()]);
    const row = (transaction: Transaction) => {
      const one = describe(transaction, this.catalog(), this.base(), 'ON_PURCHASE');
      const item = this.items().find(({ item }) => item.id === transaction.projectItemId);
      const account = this.catalog().names.get(transaction.accountId);
      const title = transaction.note ?? item?.item.name ?? 'Pago del proyecto';
      return {
        ...one,
        title,
        detail: [
          item && item.item.name !== title && item.item.name,
          item?.area,
          names.get(transaction.id),
          account,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    };
    return { planned: planned.map(row), paid: this.paid().map(row) };
  });
  protected readonly months = computed(() => ({
    planned: byMonth(this.rows().planned),
    paid: byMonth(this.rows().paid),
  }));
  /** El total es el mismo de «Falta pagar»: si no, parece que no cuadra. */
  protected readonly pending = computed(() => {
    const { total, planned, free, excess } = pending(this.summary());
    const count = this.summary().plannedPayments.length;
    return {
      total: this.money(total),
      planned: this.money(planned),
      count: `${count} ${count === 1 ? 'pago' : 'pagos'} con fecha`,
      free: free > 0 ? this.money(free) : null,
      excess: excess > 0 ? this.money(excess) : null,
    };
  });
  protected readonly paidTotal = computed(() => this.money(this.summary().paid));
  protected readonly options = computed((): { value: View; label: string; count?: number }[] => [
    { value: 'items', label: 'Trabajos', count: this.items().length },
    { value: 'planned', label: 'Por pagar', count: this.rows().planned.length },
    {
      value: 'paid',
      label: 'Pagados',
      count: this.payments.hasValue() ? this.rows().paid.length : undefined,
    },
  ]);
  /** Con pagos el servidor no lo deja: se cancela cambiando su estado. */
  protected readonly canRemove = computed(
    () =>
      this.active.canEdit() &&
      this.payments.hasValue() &&
      this.paid().length === 0 &&
      this.summary().plannedPayments.length === 0,
  );

  constructor() {
    this.transactions.onChange(() => this.payments.reload());
  }

  private money(amount: number): string {
    return formatMoney(amount, this.base());
  }

  private describeItem({ item, paid, status }: ProjectItemSummary) {
    const { budgetAmount } = item;
    return {
      item,
      status,
      label: ITEM_STATUS[status],
      dates: period(item),
      amount: budgetAmount
        ? `${this.money(paid)} de ${this.money(budgetAmount)}`
        : `${this.money(paid)} · Sin presupuesto`,
    };
  }

  protected edit(): void {
    openProject(this.dialog, { projects: this.catalog().projects, summary: this.summary() });
  }

  protected finish(): void {
    const count = this.summary().plannedPayments.length;
    if (count === 0) {
      void this.setStatus('DONE', 'Proyecto terminado.');
      return;
    }
    askToConfirm(this.dialog, {
      heading: '¿Terminar con pagos pendientes?',
      message:
        count === 1
          ? 'Queda 1 pago programado. Seguirá en Pendientes hasta que lo confirmes o lo elimines.'
          : `Quedan ${count} pagos programados. Seguirán en Pendientes hasta que los confirmes o los elimines.`,
      action: 'Marcar como terminado',
      run: () => this.save('DONE', 'Proyecto terminado.'),
    });
  }

  protected reopen(): void {
    void this.setStatus('IN_PROGRESS', 'Proyecto reabierto.');
  }

  private async setStatus(status: ProjectStatus, done: string): Promise<void> {
    if (this.changing()) {
      return;
    }
    this.changing.set(true);
    try {
      await this.save(status, done);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.changing.set(false);
    }
  }

  private async save(status: ProjectStatus, done: string): Promise<void> {
    const { id: projectId, ...body } = this.summary().project;
    await firstValueFrom(this.api.invoke(updateProject, { projectId, body: { ...body, status } }));
    this.toaster.show(done);
    this.transactions.notify();
  }

  protected openItem(item?: ProjectItem, areaId?: string): void {
    const data: ItemDialogData = { summary: this.summary(), item, areaId };
    openForm(this.dialog, ItemDialog, data);
  }

  protected removeItem({ id, name }: ProjectItem): void {
    const projectId = this.projectId();
    askToRemoveItem(this.dialog, name, async () => {
      await firstValueFrom(this.api.invoke(deleteItem, { projectId, itemId: id }));
      this.toaster.show('Trabajo eliminado.');
      this.transactions.notify();
    });
  }

  protected editArea(area: ProjectArea): void {
    const data: AreaDialogData = { projectId: this.projectId(), area };
    openForm(this.dialog, AreaDialog, data);
  }

  protected pay(itemId?: string): void {
    const [summary, catalog] = [this.summary(), this.catalog()];
    const data: PaymentDialogData = { summary, catalog, itemId, paid: this.paid() };
    openForm<boolean>(this.dialog, PaymentDialog, data).closed.subscribe((saved) => {
      // Desde un trabajo se sigue ahí: su fila ya dice cómo quedó
      if (saved && !itemId) {
        this.view.set('paid');
      }
    });
  }

  protected schedule(): void {
    const data: ScheduleDialogData = { summary: this.summary(), catalog: this.catalog() };
    openForm<boolean>(this.dialog, ScheduleDialog, data).closed.subscribe((saved) => {
      if (saved) {
        this.view.set('planned');
      }
    });
  }

  protected removeArea({ id, name }: ProjectArea): void {
    const projectId = this.projectId();
    askToConfirm(this.dialog, {
      heading: '¿Eliminar esta área?',
      message: `«${name}» no tiene trabajos.`,
      action: 'Eliminar',
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteArea, { projectId, areaId: id }));
        this.toaster.show('Área eliminada.');
        this.transactions.notify();
      },
    });
  }

  protected remove(): void {
    const { id, name } = this.summary().project;
    askToConfirm(this.dialog, {
      heading: '¿Eliminar este proyecto?',
      message: `Se elimina «${name}» con sus áreas y trabajos. No se puede deshacer.`,
      action: 'Eliminar proyecto',
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteProject, { projectId: id }));
        this.toaster.show('Proyecto eliminado.');
        this.removed.emit();
        this.transactions.notify();
      },
    });
  }
}
