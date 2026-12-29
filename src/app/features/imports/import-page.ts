import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FileAccess } from '../../core/auth/file-access';
import { ApiError, displayable } from '../../core/http/api-error';
import { Transactions } from '../../core/transactions/transactions';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import {
  confirmImport,
  listAccounts,
  listCategories,
  previewImport,
  undoImport,
  uploadImport,
} from '../../shared/api/functions';
import { csvFile, download } from '../../shared/format/csv';
import { todayIn } from '../../shared/format/dates';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Figure, Figures } from '../../shared/ui/figures';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { Filter, FILTERS, MAX_BYTES, previewRows, TEMPLATE_NAME, templateCsv } from './import-file';
import { counted, texts, Value } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    backToSettings: 'Volver a Ajustes',
    importTransactions: 'Importar movimientos',
    fileWithTransactions: 'Archivo con movimientos',
    chooseACsvOrExcel: 'Elige un archivo CSV o Excel (.xlsx)',
    youllSeeWhatWasUnderstood:
      'Primero verás qué se entendió. Nada se guarda hasta que lo confirmes.',
    readingTheFile: 'Leyendo el archivo…',
    chooseFile: 'Elegir archivo',
    downloadAnExample: 'Descargar un ejemplo',
    whatItShouldHave: 'Qué debe tener',
    theFirstRowHasThe: 'La primera fila lleva los nombres de las columnas, en cualquier orden:',
    required: 'Obligatorias:',
    dateAmountAndAccount: 'fecha, monto y cuenta.',
    optional: 'Opcionales:',
    typeIncomeExpenseOrTransfer:
      'tipo (Ingreso, Egreso o Transferencia), categoría, nota, estado (Registrado o Pendiente), moneda, cuenta destino, monto destino y tipo de cambio.',
    withoutTheTypeColumnA:
      'Sin la columna tipo, un monto negativo es un egreso y uno positivo, un ingreso.',
    everyIncomeOrExpenseNeeds: 'Todo ingreso o egreso necesita su categoría.',
    theAccountsAndCategoriesMust:
      'Las cuentas y categorías deben existir ya, con el mismo nombre. Las fechas, como 24/12/2026 o 2026-12-24.',
    upTo5000RowsAnd: 'Hasta 5000 filas y 10 MB. El CSV que exportas en Reportes también sirve.',
    chooseAnotherFile: 'Elegir otro archivo',
    yourBalancesAlreadyIncludeThem:
      'Tus saldos ya los cuentan. Si algo no cuadra, deshaz la importación entera.',
    viewYourAccounts: 'Ver tus cuentas',
    importAnotherFile: 'Importar otro archivo',
    undoImport: 'Deshacer importación',
    thisImportWasUndone: 'Esta importación se deshizo',
    itsTransactionsNoLongerCount: 'Sus movimientos ya no cuentan en tus saldos.',
    importing: 'Importando…',
    importIt: 'Importar ',
    theresNothingToImport: (part: Value) => `No hay nada que importar. ${part}`,
    fixWhatEachRowSays: 'Corrige en tu archivo lo que dice cada fila y vuelve a elegirlo.',
    youAlreadyHaveAllThese: 'Ya tienes registrados todos estos movimientos.',
    whatTheFileContains: 'Lo que trae el archivo',
    view: 'Ver',
    fileRows: 'Filas del archivo',
    repeatedYouAlreadyHaveIt: 'Repetido: ya lo tienes, no se importa',
    none: 'Ninguna.',
    viewMore: (visible: Value) => `Ver más (${visible})`,
    theNumberCountsTheTransactions:
      'El número cuenta los movimientos del archivo, sin la fila de los nombres.',
    fromAFileSuchAs: 'Desde un archivo, por ejemplo el de tu banco o tu Excel',
    toBeImported: 'Se importarán',
    repeated: 'Repetidos',
    youAlreadyHaveThem: 'Ya los tienes.',
    withErrors: 'Con error',
    theyArentImported: 'No se importan.',
    importedOne: 'Se importó',
    importedMany: 'Se importaron',
    somethingChangedSinceYouChecked: (lost: Value, part: Value) =>
      `${lost} no se ${part}: algo cambió desde que revisaste el archivo. Mira el motivo en la lista.`,
    wasntImported: 'importó',
    werentImported: 'importaron',
    theFileIsLargerThan: 'El archivo pasa de 10 MB. Divídelo en varios.',
    transactionImported: 'Movimiento importado.',
    transactionsImported: 'Movimientos importados.',
    undoThisImport: '¿Deshacer esta importación?',
    fromWillBeDeletedIncluding: (okRows: Value, fileName: Value) =>
      `Se eliminarán ${okRows} de «${fileName}», también los que hayas corregido después.`,
    importUndone: 'Importación deshecha.',
    count: ['movimiento', 'movimientos'],
  },
  en: {
    backToSettings: 'Back to Settings',
    importTransactions: 'Import transactions',
    fileWithTransactions: 'Transactions file',
    chooseACsvOrExcel: 'Choose a CSV or Excel (.xlsx) file',
    youllSeeWhatWasUnderstood: 'You’ll get a preview first. Nothing is saved until you confirm.',
    readingTheFile: 'Reading the file…',
    chooseFile: 'Choose file',
    downloadAnExample: 'Download an example',
    whatItShouldHave: 'What the file needs',
    theFirstRowHasThe: 'Put the column names in the first row, in any order:',
    required: 'Required:',
    dateAmountAndAccount: 'date, amount and account.',
    optional: 'Optional:',
    typeIncomeExpenseOrTransfer:
      'type (Income, Expense or Transfer), category, note, status (Posted or Pending), currency, to account, to amount and exchange rate.',
    withoutTheTypeColumnA:
      'Without a type column, negative amounts are expenses and positive ones are income.',
    everyIncomeOrExpenseNeeds: 'All income and expenses need a category.',
    theAccountsAndCategoriesMust:
      'Accounts and categories must already exist with the same name. Write dates as 24/12/2026 (day first) or 2026-12-24.',
    upTo5000RowsAnd: 'Up to 5,000 rows and 10 MB. The CSV you export from Reports works too.',
    chooseAnotherFile: 'Choose another file',
    yourBalancesAlreadyIncludeThem:
      'They’re already in your balances. If something looks wrong, you can undo the whole import.',
    viewYourAccounts: 'View your accounts',
    importAnotherFile: 'Import another file',
    undoImport: 'Undo import',
    thisImportWasUndone: 'This import was undone',
    itsTransactionsNoLongerCount: 'Its transactions no longer count toward your balances.',
    importing: 'Importing…',
    importIt: 'Import ',
    theresNothingToImport: (part: Value) => `There’s nothing to import. ${part}`,
    fixWhatEachRowSays: 'Fix the errors shown on each row and choose the file again.',
    youAlreadyHaveAllThese: 'You already have all of these transactions.',
    whatTheFileContains: 'What the file contains',
    view: 'View',
    fileRows: 'File rows',
    repeatedYouAlreadyHaveIt: 'Duplicate: you already have it, so it won’t be imported',
    none: 'None.',
    viewMore: (visible: Value) => `View more (${visible})`,
    theNumberCountsTheTransactions:
      'Numbers count the transactions in the file, not the row with the column names.',
    fromAFileSuchAs: 'From your bank’s file or your own spreadsheet',
    toBeImported: 'Ready to import',
    repeated: 'Duplicates',
    youAlreadyHaveThem: 'You already have them.',
    withErrors: 'Errors',
    theyArentImported: 'They won’t be imported.',
    importedOne: 'Imported',
    importedMany: 'Imported',
    somethingChangedSinceYouChecked: (lost: Value, part: Value) =>
      `${lost} ${part}: something changed since you checked the file. See why in the list.`,
    wasntImported: 'wasn’t imported',
    werentImported: 'weren’t imported',
    theFileIsLargerThan: 'The file is larger than 10 MB. Split it into smaller ones.',
    transactionImported: 'Transaction imported.',
    transactionsImported: 'Transactions imported.',
    undoThisImport: 'Undo this import?',
    fromWillBeDeletedIncluding: (okRows: Value, fileName: Value) =>
      `${okRows} from “${fileName}” will be deleted, including any you edited later.`,
    importUndone: 'Import undone.',
    count: ['transaction', 'transactions'],
  },
});

/** Cuántas filas se ven de una vez: un archivo puede traer 5000. */
const PAGE = 50;

const plural = (many: number) => counted(many, TEXT.count);

/** Traer movimientos de un archivo: elegirlo, revisar qué se entendió, confirmar y, si hace falta, deshacer. */
@Component({
  selector: 'app-import-page',
  imports: [ErrorMessage, Figures, LoadState, PageHeader, RouterLink],
  template: `
    <a class="link" routerLink="/settings">{{ t.backToSettings }}</a>
    <app-page-header [heading]="t.importTransactions" [subtitle]="subtitle()" />
    <input
      type="file"
      accept=".csv,.xlsx,text/csv"
      [attr.aria-label]="t.fileWithTransactions"
      hidden
      (change)="upload(file)"
      #file
    />
    @if (!batch()) {
      <section class="card" aria-labelledby="choose">
        <h2 id="choose">{{ t.chooseACsvOrExcel }}</h2>
        <p>{{ t.youllSeeWhatWasUnderstood }}</p>
        <div class="buttons">
          <button
            type="button"
            class="btn btn-primary"
            [attr.aria-disabled]="busy() || null"
            (click)="busy() || !files.canUpload() || file.click()"
          >
            {{ busy() ? t.readingTheFile : t.chooseFile }}
          </button>
          <button type="button" class="btn" (click)="template()">{{ t.downloadAnExample }}</button>
        </div>
        <app-error-message [error]="error()" />
      </section>
      <section class="card" aria-labelledby="columns">
        <h2 id="columns">{{ t.whatItShouldHave }}</h2>
        <p>{{ t.theFirstRowHasThe }}</p>
        <ul class="plain">
          <li>
            <strong>{{ t.required }}</strong> {{ t.dateAmountAndAccount }}
          </li>
          <li>
            <strong>{{ t.optional }}</strong> {{ t.typeIncomeExpenseOrTransfer }}
          </li>
          <li>{{ t.withoutTheTypeColumnA }}</li>
          <li>{{ t.everyIncomeOrExpenseNeeds }}</li>
          <li>
            {{ t.theAccountsAndCategoriesMust }}
          </li>
          <li>{{ t.upTo5000RowsAnd }}</li>
        </ul>
      </section>
    } @else {
      <app-load-state [of]="data" />
      @if (data.error()) {
        <a class="btn" [routerLink]="[]">{{ t.chooseAnotherFile }}</a>
      }
      @if (data.hasValue()) {
        @let info = data.value().batch;
        @switch (info.status) {
          @case ('CONFIRMED') {
            <section class="card" aria-labelledby="done">
              <h2 id="done">{{ imported() }}</h2>
              @if (fewer(); as text) {
                <p class="notice">{{ text }}</p>
              }
              <p>{{ t.yourBalancesAlreadyIncludeThem }}</p>
              <div class="buttons">
                <a class="btn btn-primary" routerLink="/accounts">{{ t.viewYourAccounts }}</a>
                <a class="btn" [routerLink]="[]">{{ t.importAnotherFile }}</a>
                <button type="button" class="btn btn-danger" (click)="undo()">
                  {{ t.undoImport }}
                </button>
              </div>
            </section>
          }
          @case ('UNDONE') {
            <section class="card" aria-labelledby="undone">
              <h2 id="undone">{{ t.thisImportWasUndone }}</h2>
              <p>{{ t.itsTransactionsNoLongerCount }}</p>
              <a class="btn" [routerLink]="[]">{{ t.importAnotherFile }}</a>
            </section>
          }
          @default {
            <app-figures [items]="figures()" />
            <div class="buttons">
              @if (info.okRows > 0) {
                <button
                  type="button"
                  class="btn btn-primary"
                  [attr.aria-disabled]="busy() || null"
                  (click)="confirm()"
                >
                  {{ busy() ? t.importing : t.importIt + count(info.okRows) }}
                </button>
              }
              <button
                type="button"
                class="btn"
                [attr.aria-disabled]="busy() || null"
                (click)="discard()"
              >
                {{ t.chooseAnotherFile }}
              </button>
            </div>
            @if (info.okRows === 0) {
              <p class="notice">
                {{
                  t.theresNothingToImport(
                    info.errorRows > 0 ? t.fixWhatEachRowSays : t.youAlreadyHaveAllThese
                  )
                }}
              </p>
            }
            <app-error-message [error]="error()" />
          }
        }
        @if (info.status !== 'UNDONE') {
          <section class="card" aria-labelledby="rows">
            <h2 id="rows">{{ t.whatTheFileContains }}</h2>
            <fieldset class="segmented">
              <legend>{{ t.view }}</legend>
              @for (one of filters(); track one.id) {
                <label>
                  <input
                    type="radio"
                    name="filter"
                    [checked]="filter() === one.id"
                    (change)="filter.set(one.id)"
                  />
                  <span>{{ one.label }} ({{ one.count }})</span>
                </label>
              }
            </fieldset>
            <ul class="rows" [attr.aria-label]="t.fileRows">
              @for (row of visible(); track row.index) {
                <li>
                  <div>
                    <p>{{ row.title }}</p>
                    <p class="hint">N.º {{ row.index }} · {{ row.detail }}</p>
                    @if (row.status === 'ERROR') {
                      <p class="problem">{{ row.error }}</p>
                    } @else if (row.status === 'DUPLICATE') {
                      <span class="tag">{{ t.repeatedYouAlreadyHaveIt }}</span>
                    }
                  </div>
                  <strong>{{ row.amount }}</strong>
                </li>
              } @empty {
                <li>
                  <p>{{ t.none }}</p>
                </li>
              }
            </ul>
            @if (shown().length > visible().length) {
              <button type="button" class="btn" (click)="limit.set(limit() + page)">
                {{ t.viewMore(shown().length - visible().length) }}
              </button>
            }
            <p class="hint">
              {{ t.theNumberCountsTheTransactions }}
            </p>
          </section>
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-4);
      overflow-wrap: anywhere;
    }
    app-load-state:not(:has(p, button)),
    app-error-message:empty {
      display: none;
    }
    app-page-header {
      margin: 0;
    }
    .link,
    :host > .btn {
      justify-self: start;
    }
    section {
      display: grid;
      justify-items: start;
      gap: var(--space-3);
    }
    section > ul,
    section > fieldset,
    section > app-error-message {
      inline-size: 100%;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .plain {
      display: grid;
      gap: var(--space-2);
      padding-inline-start: var(--space-4);
    }
    .notice {
      margin: 0;
    }
    .rows li {
      flex-wrap: nowrap;
      align-items: start;
    }
    .rows strong {
      flex: none;
      max-inline-size: 45%;
      font-variant-numeric: tabular-nums;
      text-align: end;
    }
    .tag {
      display: inline-block;
      white-space: normal;
    }
    .problem {
      color: var(--color-danger);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    /* Cuatro no caben en el celular */
    @media (width < 480px) {
      .segmented {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class ImportPage {
  protected readonly t = TEXT;
  protected readonly files = inject(FileAccess);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly transactions = inject(Transactions);
  private readonly active = inject(ActiveWorkspace);
  /** De la dirección: `?batch=…`. Al recargar, o desde el historial, se vuelve a ver. */
  readonly batch = input<string>();

  protected readonly page = PAGE;
  protected readonly count = plural;
  protected readonly busy = signal(false);
  /** De este archivo: con otro ya no se ve. */
  protected readonly error = linkedSignal<string | undefined, DisplayableError | null>({
    source: this.batch,
    computation: () => null,
  });

  protected readonly data = resource({
    params: () => {
      const [id, batchId] = [this.active.id(), this.batch()];
      return id && batchId ? { id, batchId } : undefined;
    },
    loader: ({ params: { batchId } }) =>
      firstValueFrom(this.api.invoke(previewImport, { batchId })),
  });
  private readonly info = computed(() =>
    this.data.hasValue() ? this.data.value().batch : undefined,
  );
  protected readonly subtitle = computed(() =>
    this.batch() && this.info() ? this.info()?.fileName : TEXT.fromAFileSuchAs,
  );
  protected readonly figures = computed((): Figure[] => {
    const info = this.info();
    return info
      ? [
          { label: TEXT.toBeImported, value: `${info.okRows}`, tone: 'income' },
          { label: TEXT.repeated, value: `${info.duplicateRows}`, note: TEXT.youAlreadyHaveThem },
          {
            label: TEXT.withErrors,
            value: `${info.errorRows}`,
            tone: info.errorRows > 0 ? 'expense' : undefined,
            note: TEXT.theyArentImported,
          },
        ]
      : [];
  });

  protected readonly filter = linkedSignal<string | undefined, Filter>({
    source: this.batch,
    computation: () => '',
  });
  protected readonly limit = linkedSignal({
    source: () => [this.batch(), this.filter()],
    computation: () => PAGE,
  });
  private readonly rows = computed(() =>
    this.data.hasValue() ? previewRows(this.data.value()) : [],
  );
  protected readonly filters = computed(() =>
    FILTERS.map((one) => ({
      ...one,
      count: this.rows().filter(({ status }) => !one.id || status === one.id).length,
    })),
  );
  protected readonly shown = computed(() =>
    this.rows().filter(({ status }) => !this.filter() || status === this.filter()),
  );
  protected readonly visible = computed(() => this.shown().slice(0, this.limit()));

  /** Cuántos se iban a importar al confirmar: entretanto algo pudo cambiar. */
  private readonly planned = linkedSignal<string | undefined, number>({
    source: this.batch,
    computation: () => 0,
  });
  protected readonly imported = computed(() => {
    const many = this.info()?.okRows ?? 0;
    return `${many === 1 ? TEXT.importedOne : TEXT.importedMany} ${plural(many)}`;
  });
  protected readonly fewer = computed(() => {
    const lost = this.planned() - (this.info()?.okRows ?? 0);
    return lost > 0
      ? TEXT.somethingChangedSinceYouChecked(
          plural(lost),
          lost === 1 ? TEXT.wasntImported : TEXT.werentImported,
        )
      : '';
  });

  protected async upload(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // Para poder elegir el mismo otra vez, ya corregido
    input.value = '';
    if (!file) {
      return;
    }
    if (file.size > MAX_BYTES) {
      this.error.set({ message: TEXT.theFileIsLargerThan });
      return;
    }
    await this.run(async () => {
      const { id } = await firstValueFrom(this.api.invoke(uploadImport, { body: { file } }));
      await this.router.navigate([], { queryParams: { batch: id } });
    });
  }

  protected async confirm(): Promise<void> {
    const info = this.info();
    if (!info) {
      return;
    }
    await this.run(async () => {
      try {
        const { okRows } = await firstValueFrom(
          this.api.invoke(confirmImport, { batchId: info.id }),
        );
        this.planned.set(info.okRows);
        this.toaster.show(okRows === 1 ? TEXT.transactionImported : TEXT.transactionsImported);
        this.transactions.notify();
      } finally {
        // También si falló: con la red cortada pudo haberse importado
        this.data.reload();
      }
    });
  }

  protected undo(): void {
    const info = this.info();
    if (!info) {
      return;
    }
    askToConfirm(this.dialog, {
      heading: TEXT.undoThisImport,
      message: TEXT.fromWillBeDeletedIncluding(plural(info.okRows), info.fileName),
      action: TEXT.undoImport,
      run: async () => {
        await firstValueFrom(this.api.invoke(undoImport, { batchId: info.id }));
        this.toaster.show(TEXT.importUndone);
        this.transactions.notify();
        this.data.reload();
      },
    });
  }

  /** Sin confirmar no creó nada: se borra lo que se leyó. Si no se puede, el servidor lo borra a los 30 días. */
  protected async discard(): Promise<void> {
    const batchId = this.batch();
    if (!batchId) {
      return;
    }
    await this.run(async () => {
      try {
        await firstValueFrom(this.api.invoke(undoImport, { batchId }));
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
      }
      await this.router.navigate([]);
    });
  }

  protected async template(): Promise<void> {
    await this.run(async () => {
      const [accounts, categories] = await Promise.all([
        firstValueFrom(this.api.invoke(listAccounts)),
        firstValueFrom(this.api.invoke(listCategories)),
      ]);
      const today = todayIn(this.active.workspace()?.timezone ?? 'UTC');
      download(csvFile(templateCsv(accounts, categories, today)), TEMPLATE_NAME);
    });
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(displayable(error));
    } finally {
      this.busy.set(false);
    }
  }
}
