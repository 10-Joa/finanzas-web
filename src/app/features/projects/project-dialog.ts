import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { FormField, FormRoot, maxLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { optionalAmount } from '../../core/forms/amount-rules';
import { apiForm } from '../../core/forms/api-form';
import { Once } from '../../core/http/once';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { createProject, listProjects, updateProject } from '../../shared/api/functions';
import { Project, ProjectInput, ProjectStatus, ProjectSummary } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { formatMoney } from '../../shared/format/money';
import { DialogFrame, openForm } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { PROJECT_STATUS, detectedStatus, isBehind, itemsBudget, statusOf } from './project';

/** Qué significa cada uno y cómo sigue. */
const MEANING: Record<ProjectStatus, string> = {
  IDEA: 'Aún lo estás pensando. Al agregarle trabajos pasará solo a «Planificado».',
  PLANNED: 'Ya sabes qué harás. Con el primer pago, hecho o programado, pasará solo a «En curso».',
  IN_PROGRESS:
    'Ya está en marcha. Con el último pago pasará solo a «Terminado». Si sobra presupuesto, lo terminas tú.',
  DONE: 'Ya no falta nada. Baja en la lista, con los terminados.',
  CANCELLED: 'No se hará. Queda guardado al final de la lista, y puedes reabrirlo.',
};
/** Por qué ya no se puede elegir uno anterior. */
const REACHED: Partial<Record<ProjectStatus, string>> = {
  PLANNED: 'ya tiene trabajos',
  IN_PROGRESS: 'ya tiene pagos',
  DONE: 'ya está todo pagado',
};

export interface ProjectDialogData {
  /** Los que ya hay. */
  projects: readonly Project[];
  /** El que se edita. Sin él se crea uno. */
  summary?: ProjectSummary;
}

/** Crear un proyecto, o editar el que se indique. */
export function openProject(dialog: Dialog, data: ProjectDialogData) {
  return openForm<Project>(dialog, ProjectDialog, data);
}

/** Crear un proyecto solo con su nombre, o editar su ficha completa. */
@Component({
  selector: 'app-project-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field label="Nombre">
          <input
            appControl
            autocomplete="off"
            placeholder="Ej.: Remodelación casa"
            [formField]="form.fields.name"
          />
        </app-field>
        <div class="pair">
          <app-field [label]="'Presupuesto total (' + base + ') (opcional)'">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.budgetTotal"
            />
          </app-field>
          <app-field label="Estado">
            <select appControl [formField]="form.fields.status">
              @if (!project) {
                <option value="">Elige un estado</option>
              }
              @for (status of statuses; track status.value) {
                <option [value]="status.value" [disabled]="status.behind">
                  {{ status.label }}
                </option>
              }
            </select>
          </app-field>
        </div>
        <p class="notice" aria-live="polite">{{ meaning() }}</p>
        @if (inItems) {
          <p class="hint">
            Tus trabajos suman {{ inItems }}. Si dejas vacío el presupuesto, será esa suma.
          </p>
        }
        <details [open]="!!project">
          <summary class="link">Fechas, lugar y responsable (opcional)</summary>
          <div class="form">
            <div class="pair">
              <app-field label="Empieza">
                <input appControl type="date" [formField]="form.fields.startDate" />
              </app-field>
              <app-field label="Termina">
                <input appControl type="date" [formField]="form.fields.endDate" />
              </app-field>
              <app-field label="Lugar">
                <input appControl autocomplete="off" [formField]="form.fields.location" />
              </app-field>
              <app-field label="Responsable">
                <input appControl autocomplete="off" [formField]="form.fields.responsible" />
              </app-field>
            </div>
            <app-field label="Nota">
              <input appControl autocomplete="off" [formField]="form.fields.note" />
            </app-field>
          </div>
        </details>
        @if (!project) {
          <p class="hint">
            Solo el nombre y el estado son obligatorios. Al crearlo podrás agregar sus trabajos y
            programar sus pagos.
          </p>
        }
        <app-error-message [error]="form.error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            Cancelar
          </button>
          <app-submit-button
            [label]="project ? 'Guardar cambios' : 'Crear proyecto'"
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
    summary {
      cursor: pointer;
    }
  `,
})
export class ProjectDialog {
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef<Project>>(DialogRef);
  protected readonly data = inject<ProjectDialogData>(DIALOG_DATA);
  private readonly summary = this.data.summary;
  protected readonly project = this.summary?.project;
  protected readonly heading = this.project ? 'Editar proyecto' : 'Nuevo proyecto';
  protected readonly base = inject(ActiveWorkspace).workspace()?.baseCurrency ?? '';
  private readonly itemsSum = this.summary ? itemsBudget(this.summary) : 0;
  protected readonly inItems = this.itemsSum ? formatMoney(this.itemsSum, this.base) : null;
  /** El que se ve, que puede ir más adelantado que el guardado. */
  private readonly shown: ProjectStatus | '' = this.summary ? statusOf(this.summary) : '';
  protected readonly statuses = Object.entries(PROJECT_STATUS).map(([key, label]) => {
    const value = key as ProjectStatus;
    const reason =
      this.summary && isBehind(value, this.summary) && REACHED[detectedStatus(this.summary)];
    return { value, label: reason ? `${label} (${reason})` : label, behind: !!reason };
  });
  private readonly once = new Once(this.data.projects, () =>
    firstValueFrom(this.api.invoke(listProjects)),
  );

  protected readonly form = apiForm({
    initial: {
      name: this.project?.name ?? '',
      budgetTotal: amountText(this.project?.budgetTotal, this.base),
      // Al crear se elige: así se sabe con cuál empieza
      status: this.shown,
      startDate: this.project?.startDate ?? '',
      endDate: this.project?.endDate ?? '',
      location: this.project?.location ?? '',
      responsible: this.project?.responsible ?? '',
      note: this.project?.note ?? '',
    },
    rules: (path) => {
      required(path.name, { message: 'Escribe un nombre.' });
      required(path.status, { message: 'Elige un estado.' });
      optionalAmount(path.budgetTotal);
      validate(path.endDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.startDate)
          ? { kind: 'before', message: 'No puede terminar antes de empezar.' }
          : undefined,
      );
      for (const field of [path.name, path.location, path.responsible]) {
        maxLength(field, 120, { message: 'Usa hasta 120 caracteres.' });
      }
      maxLength(path.note, 500, { message: 'Usa hasta 500 caracteres.' });
    },
    send: () => this.save(),
  });

  protected readonly meaning = computed(() => {
    const { status } = this.form.model();
    return status
      ? MEANING[status]
      : 'El estado dice en qué va. Después avanza solo con tus trabajos y pagos.';
  });

  private async save(): Promise<void> {
    const value = this.form.model();
    const text = (field: string) => field.trim() || undefined;
    const body: ProjectInput = {
      name: value.name.trim(),
      // Sin tocarlo se conserva el guardado: si no, lo que avanzó solo quedaría fijo
      status: value.status === this.shown ? this.project?.status : value.status || undefined,
      budgetTotal: parseAmount(value.budgetTotal) ?? undefined,
      startDate: value.startDate || undefined,
      endDate: value.endDate || undefined,
      location: text(value.location),
      responsible: text(value.responsible),
      note: text(value.note),
    };
    const { project } = this;
    const saved = project
      ? await firstValueFrom(this.api.invoke(updateProject, { projectId: project.id, body }))
      : await this.once.create(
          () => firstValueFrom(this.api.invoke(createProject, { body })),
          (one) => one.name === body.name && one.budgetTotal === body.budgetTotal,
        );
    this.toaster.show(project ? 'Cambios guardados.' : 'Proyecto creado.');
    this.transactions.notify();
    this.dialog.close(saved);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
