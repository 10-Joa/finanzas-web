import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  createArea,
  createItem,
  deleteItem,
  projectSummary,
  updateItem,
} from '../../shared/api/functions';
import { ProjectItem, ProjectItemInput, ProjectSummary } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { costOf, costParts, itemsOf, paymentsOf } from './project';
import { askToRemoveItem } from './remove-item';

export interface ItemDialogData {
  summary: ProjectSummary;
  /** El que se edita. Sin él se agrega uno. */
  item?: ProjectItem;
  /** En qué área se agrega. */
  areaId?: string;
}

const NEW_AREA = 'new';
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Un trabajo del proyecto: qué es, cuánto cuesta y en qué área. El área se puede crear ahí mismo. */
@Component({
  selector: 'app-item-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="item ? 'Editar trabajo' : 'Agregar trabajo'" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field label="Trabajo">
          <input
            appControl
            autocomplete="off"
            placeholder="Ej.: Pintura"
            [formField]="form.fields.name"
          />
        </app-field>
        <div class="pair">
          <app-field [label]="'Presupuesto (' + base + ') (opcional)'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.budgetAmount"
            />
          </app-field>
          <app-field label="Área (opcional)">
            <select appControl [formField]="form.fields.areaId">
              <option value="">Sin área</option>
              @for (area of areas(); track area.id) {
                <option [value]="area.id">{{ area.name }}</option>
              }
              <option [value]="newArea">+ Crear área…</option>
            </select>
          </app-field>
          @if (creating()) {
            <app-field label="Nombre de la nueva área">
              <input
                appControl
                autocomplete="off"
                placeholder="Ej.: Cocina"
                [formField]="form.fields.areaName"
              />
            </app-field>
          }
          <app-field label="Empieza (opcional)">
            <input appControl type="date" [formField]="form.fields.startDate" />
          </app-field>
          <app-field label="Termina (opcional)">
            <input appControl type="date" [formField]="form.fields.endDate" />
          </app-field>
        </div>
        @if (share(); as text) {
          <p class="notice" [class.warning]="text.over" aria-live="polite">{{ text.says }}</p>
        }
        <app-error-message [error]="form.error()" />
        <div class="actions">
          @if (item) {
            <button
              type="button"
              class="btn btn-danger"
              [attr.aria-disabled]="form.busy() || null"
              (click)="remove(item)"
            >
              Eliminar
            </button>
          }
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            Cancelar
          </button>
          <app-submit-button
            [label]="item ? 'Guardar cambios' : 'Agregar'"
            [busy]="form.busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .notice {
      margin: 0;
    }
    .btn-danger {
      margin-inline-end: auto;
    }
  `,
})
export class ItemDialog {
  private readonly api = inject(Api);
  private readonly dialogs = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly data = inject<ItemDialogData>(DIALOG_DATA);
  protected readonly item = this.data.item;
  protected readonly base = inject(ActiveWorkspace).workspace()?.baseCurrency ?? '';
  protected readonly newArea = NEW_AREA;

  private readonly projectId = this.data.summary.project.id;
  protected readonly areas = signal(this.data.summary.areas.map(({ area }) => area));
  private readonly items = itemsOf(this.data.summary).map(({ item }) => item);
  private readonly once = new Once(this.items, async () =>
    itemsOf(await this.now()).map((i) => i.item),
  );

  protected readonly form = apiForm({
    initial: {
      name: this.item?.name ?? '',
      budgetAmount: amountText(this.item?.budgetAmount, this.base),
      areaId: this.item?.areaId ?? this.data.areaId ?? '',
      areaName: '',
      startDate: this.item?.startDate ?? '',
      endDate: this.item?.endDate ?? '',
    },
    rules: (path) => {
      required(path.name, { message: 'Escribe qué trabajo es.' });
      optionalAmount(path.budgetAmount);
      validate(path.areaName, ({ value }) =>
        this.creating() && !value().trim()
          ? { kind: 'required', message: 'Escribe el nombre del área.' }
          : undefined,
      );
      validate(path.endDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.startDate)
          ? { kind: 'before', message: 'No puede terminar antes de empezar.' }
          : undefined,
      );
      for (const field of [path.name, path.areaName]) {
        maxLength(field, 120, { message: 'Usa hasta 120 caracteres.' });
      }
    },
    send: () => this.save(),
  });
  protected readonly creating = computed(() => this.form.model().areaId === NEW_AREA);

  /** Cuánto queda libre del presupuesto del proyecto, contando lo ya pagado y programado, y si con este se pasa. */
  protected readonly share = computed(() => {
    const { summary } = this.data;
    const total = summary.project.budgetTotal;
    const amount = parseAmount(this.form.model().budgetAmount);
    if (!total || !amount) {
      return null;
    }
    const money = (value: number) => formatMoney(value, this.base);
    const own = this.item ? paymentsOf(summary, this.item.id) : 0;
    if (amount < own) {
      return {
        over: true,
        says: `Este trabajo ya tiene ${money(own)} en pagos, más que ese monto. Puedes guardarlo igual.`,
      };
    }
    const cost = costOf(summary, { itemId: this.item?.id, amount });
    const over = cost.total > total;
    if (!over) {
      return {
        over,
        says: `Con este trabajo te quedarían ${money(total - cost.total)} libres de los ${money(total)} del proyecto.`,
      };
    }
    const free = total - costOf(summary).total;
    return {
      over,
      says: [
        !this.item && free > 0 && `Te quedan ${money(free)} libres.`,
        `Con este trabajo el proyecto costaría ${money(cost.total)}: ${money(cost.total - total)} más que su presupuesto de ${money(total)}.`,
        costParts(cost, money),
        'Puedes guardarlo igual.',
      ]
        .filter(Boolean)
        .join(' '),
    };
  });

  private now(): Promise<ProjectSummary> {
    return firstValueFrom(this.api.invoke(projectSummary, { projectId: this.projectId }));
  }

  private async save(): Promise<void> {
    const { projectId, item } = this;
    if (this.creating()) {
      await this.createArea(this.form.model().areaName.trim());
    }
    const value = this.form.model();
    const body: ProjectItemInput = {
      name: value.name.trim(),
      budgetAmount: parseAmount(value.budgetAmount) ?? undefined,
      areaId: value.areaId || undefined,
      startDate: value.startDate || undefined,
      endDate: value.endDate || undefined,
    };
    if (item) {
      await firstValueFrom(this.api.invoke(updateItem, { projectId, itemId: item.id, body }));
    } else {
      await this.once.create(
        () => firstValueFrom(this.api.invoke(createItem, { projectId, body })),
        (one) => same(one.name, body.name) && one.areaId === body.areaId,
      );
    }
    this.toaster.show(item ? 'Cambios guardados.' : 'Trabajo agregado.');
    this.transactions.notify();
    this.dialog.close();
  }

  /** Con el nombre de una que ya existe se usa esa. Queda elegida: si después falla el trabajo, no se crea otra vez. */
  private async createArea(name: string): Promise<void> {
    const { projectId } = this;
    // Se mira de nuevo: tras un fallo de red pudo haber llegado
    const known = (await this.now()).areas.map(({ area }) => area);
    const area =
      known.find((one) => same(one.name, name)) ??
      (await firstValueFrom(this.api.invoke(createArea, { projectId, body: { name } })));
    this.areas.set([...known.filter(({ id }) => id !== area.id), area]);
    this.form.model.update((value) => ({ ...value, areaId: area.id, areaName: '' }));
  }

  protected remove({ id, name }: ProjectItem): void {
    if (this.form.busy()) {
      return;
    }
    askToRemoveItem(this.dialogs, name, async () => {
      const { projectId } = this;
      await firstValueFrom(this.api.invoke(deleteItem, { projectId, itemId: id }));
      this.toaster.show('Trabajo eliminado.');
      this.transactions.notify();
      this.dialog.close();
    });
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
