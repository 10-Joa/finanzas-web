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
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    youreStillThinkingAboutIt:
      'Aún lo estás pensando. Al agregarle trabajos pasará solo a «Planificado».',
    youKnowWhatYoullDo:
      'Ya sabes qué harás. Con el primer pago, hecho o programado, pasará solo a «En curso».',
    itsUnderWayWithThe:
      'Ya está en marcha. Con el último pago pasará solo a «Terminado». Si sobra presupuesto, lo terminas tú.',
    nothingIsLeftToDo: 'Ya no falta nada. Baja en la lista, con los terminados.',
    itWontHappenItStays: 'No se hará. Queda guardado al final de la lista, y puedes reabrirlo.',
    itAlreadyHasTasks: 'ya tiene trabajos',
    itAlreadyHasPayments: 'ya tiene pagos',
    everythingIsAlreadyPaid: 'ya está todo pagado',
    nameIt: 'Nombre',
    eGHomeRenovation: 'Ej.: Remodelación casa',
    totalBudget: 'Presupuesto total (',
    optional: ') (opcional)',
    status: 'Estado',
    chooseAStatus: 'Elige un estado',
    yourTasksAddUpTo: (inItems: Value) =>
      `Tus trabajos suman ${inItems}. Si dejas vacío el presupuesto, será esa suma.`,
    datesPlaceAndPersonIn: 'Fechas, lugar y responsable (opcional)',
    starts: 'Empieza',
    ends: 'Termina',
    place: 'Lugar',
    personInCharge: 'Responsable',
    note: 'Nota',
    onlyTheNameAndThe:
      'Solo el nombre y el estado son obligatorios. Al crearlo podrás agregar sus trabajos y programar sus pagos.',
    cancel: 'Cancelar',
    saveChanges: 'Guardar cambios',
    createProject: 'Crear proyecto',
    editProject: 'Editar proyecto',
    newProject: 'Nuevo proyecto',
    enterAName: 'Escribe un nombre.',
    statusRequired: 'Elige un estado.',
    itCantEndBeforeIt: 'No puede terminar antes de empezar.',
    useUpTo120Characters: 'Usa hasta 120 caracteres.',
    useUpTo500Characters: 'Usa hasta 500 caracteres.',
    theStatusSaysHowIts: 'El estado dice en qué va. Después avanza solo con tus trabajos y pagos.',
    changesSaved: 'Cambios guardados.',
    projectCreated: 'Proyecto creado.',
  },
  en: {
    youreStillThinkingAboutIt:
      'You’re still thinking about it. Once you add tasks, it switches to “Planned” automatically.',
    youKnowWhatYoullDo:
      'You know what you’re going to do. With the first payment, made or scheduled, it switches to “In progress” automatically.',
    itsUnderWayWithThe:
      'It’s underway. With the last payment, it switches to “Done” automatically. If there’s budget left, you mark it as done yourself.',
    nothingIsLeftToDo: 'There’s nothing left to do. It moves down the list with the finished ones.',
    itWontHappenItStays:
      'It’s not going to happen. It stays at the bottom of the list, and you can reopen it.',
    itAlreadyHasTasks: 'it already has tasks',
    itAlreadyHasPayments: 'it already has payments',
    everythingIsAlreadyPaid: 'everything is already paid',
    nameIt: 'Name',
    eGHomeRenovation: 'e.g., Home renovation',
    totalBudget: 'Total budget (',
    optional: ') (optional)',
    status: 'Status',
    chooseAStatus: 'Choose a status',
    yourTasksAddUpTo: (inItems: Value) =>
      `Your tasks add up to ${inItems}. Leave the budget empty to use that total.`,
    datesPlaceAndPersonIn: 'Dates, place and person in charge (optional)',
    starts: 'Starts',
    ends: 'Ends',
    place: 'Place',
    personInCharge: 'Person in charge',
    note: 'Note',
    onlyTheNameAndThe:
      'Only the name and status are required. Once it’s created, you can add tasks and schedule payments.',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    createProject: 'Create project',
    editProject: 'Edit project',
    newProject: 'New project',
    enterAName: 'Enter a name.',
    statusRequired: 'Choose a status.',
    itCantEndBeforeIt: 'It can’t end before it starts.',
    useUpTo120Characters: 'Use up to 120 characters.',
    useUpTo500Characters: 'Use up to 500 characters.',
    theStatusSaysHowIts:
      'The status shows where things stand. After that, it updates on its own with your tasks and payments.',
    changesSaved: 'Changes saved.',
    projectCreated: 'Project created.',
  },
});

/** Qué significa cada uno y cómo sigue. */
const MEANING: Record<ProjectStatus, string> = {
  IDEA: TEXT.youreStillThinkingAboutIt,
  PLANNED: TEXT.youKnowWhatYoullDo,
  IN_PROGRESS: TEXT.itsUnderWayWithThe,
  DONE: TEXT.nothingIsLeftToDo,
  CANCELLED: TEXT.itWontHappenItStays,
};
/** Por qué ya no se puede elegir uno anterior. */
const REACHED: Partial<Record<ProjectStatus, string>> = {
  PLANNED: TEXT.itAlreadyHasTasks,
  IN_PROGRESS: TEXT.itAlreadyHasPayments,
  DONE: TEXT.everythingIsAlreadyPaid,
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
        <app-field [label]="t.nameIt">
          <input
            appControl
            autocomplete="off"
            [placeholder]="t.eGHomeRenovation"
            [formField]="form.fields.name"
          />
        </app-field>
        <div class="pair">
          <app-field [label]="t.totalBudget + base + t.optional">
            <input
              appControl
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [formField]="form.fields.budgetTotal"
            />
          </app-field>
          <app-field [label]="t.status">
            <select appControl [formField]="form.fields.status">
              @if (!project) {
                <option value="">{{ t.chooseAStatus }}</option>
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
            {{ t.yourTasksAddUpTo(inItems) }}
          </p>
        }
        <details [open]="!!project">
          <summary class="link">{{ t.datesPlaceAndPersonIn }}</summary>
          <div class="form">
            <div class="pair">
              <app-field [label]="t.starts">
                <input appControl type="date" [formField]="form.fields.startDate" />
              </app-field>
              <app-field [label]="t.ends">
                <input appControl type="date" [formField]="form.fields.endDate" />
              </app-field>
              <app-field [label]="t.place">
                <input appControl autocomplete="off" [formField]="form.fields.location" />
              </app-field>
              <app-field [label]="t.personInCharge">
                <input appControl autocomplete="off" [formField]="form.fields.responsible" />
              </app-field>
            </div>
            <app-field [label]="t.note">
              <input appControl autocomplete="off" [formField]="form.fields.note" />
            </app-field>
          </div>
        </details>
        @if (!project) {
          <p class="hint">
            {{ t.onlyTheNameAndThe }}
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
            {{ t.cancel }}
          </button>
          <app-submit-button
            [label]="project ? t.saveChanges : t.createProject"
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
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly dialog = inject<DialogRef<Project>>(DialogRef);
  protected readonly data = inject<ProjectDialogData>(DIALOG_DATA);
  private readonly summary = this.data.summary;
  protected readonly project = this.summary?.project;
  protected readonly heading = this.project ? TEXT.editProject : TEXT.newProject;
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
      required(path.name, { message: TEXT.enterAName });
      required(path.status, { message: TEXT.statusRequired });
      optionalAmount(path.budgetTotal, () => this.base);
      validate(path.endDate, ({ value, valueOf }) =>
        value() && value() < valueOf(path.startDate)
          ? { kind: 'before', message: TEXT.itCantEndBeforeIt }
          : undefined,
      );
      for (const field of [path.name, path.location, path.responsible]) {
        maxLength(field, 120, { message: TEXT.useUpTo120Characters });
      }
      maxLength(path.note, 500, { message: TEXT.useUpTo500Characters });
    },
    send: () => this.save(),
  });

  protected readonly meaning = computed(() => {
    const { status } = this.form.model();
    return status ? MEANING[status] : TEXT.theStatusSaysHowIts;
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
    this.toaster.show(project ? TEXT.changesSaved : TEXT.projectCreated);
    this.transactions.notify();
    this.dialog.close(saved);
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
