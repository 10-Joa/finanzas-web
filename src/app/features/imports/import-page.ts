import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { displayable } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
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
import { FILTERS, Filter, MAX_BYTES, previewRows, templateCsv } from './import-file';

/** Cuántas filas se ven de una vez: un archivo puede traer 5000. */
const PAGE = 50;

const plural = (many: number) => `${many} ${many === 1 ? 'movimiento' : 'movimientos'}`;

/** Traer movimientos de un archivo: elegirlo, revisar qué se entendió, confirmar y, si hace falta, deshacer. */
@Component({
  selector: 'app-import-page',
  imports: [ErrorMessage, Figures, LoadState, PageHeader, RouterLink],
  template: `
    <a class="link" routerLink="/settings">Volver a Ajustes</a>
    <app-page-header heading="Importar movimientos" [subtitle]="subtitle()" />
    <input
      type="file"
      accept=".csv,.xlsx,text/csv"
      aria-label="Archivo con movimientos"
      hidden
      (change)="upload(file)"
      #file
    />
    @if (!batch()) {
      <section class="card" aria-labelledby="choose">
        <h2 id="choose">Elige un archivo CSV o Excel (.xlsx)</h2>
        <p>Primero verás qué se entendió. Nada se guarda hasta que lo confirmes.</p>
        <div class="buttons">
          <button
            type="button"
            class="btn btn-primary"
            [attr.aria-disabled]="busy() || null"
            (click)="busy() || file.click()"
          >
            {{ busy() ? 'Leyendo el archivo…' : 'Elegir archivo' }}
          </button>
          <button type="button" class="btn" (click)="template()">Descargar un ejemplo</button>
        </div>
        <app-error-message [error]="error()" />
      </section>
      <section class="card" aria-labelledby="columns">
        <h2 id="columns">Qué debe tener</h2>
        <p>La primera fila lleva los nombres de las columnas, en cualquier orden:</p>
        <ul class="plain">
          <li><strong>Obligatorias:</strong> fecha, monto y cuenta.</li>
          <li>
            <strong>Opcionales:</strong> tipo (Ingreso, Egreso o Transferencia), categoría, nota,
            estado (Registrado o Pendiente), moneda, cuenta destino, monto destino y tipo de cambio.
          </li>
          <li>Sin la columna tipo, un monto negativo es un egreso y uno positivo, un ingreso.</li>
          <li>Todo ingreso o egreso necesita su categoría.</li>
          <li>
            Las cuentas y categorías deben existir ya, con el mismo nombre. Las fechas, como
            24/12/2026 o 2026-12-24.
          </li>
          <li>Hasta 5000 filas y 10 MB. El CSV que exportas en Reportes también sirve.</li>
        </ul>
      </section>
    } @else {
      <app-load-state [of]="data" />
      @if (data.error()) {
        <a class="btn" [routerLink]="[]">Elegir otro archivo</a>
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
              <p>Tus saldos ya los cuentan. Si algo no cuadra, deshaz la importación entera.</p>
              <div class="buttons">
                <a class="btn btn-primary" routerLink="/accounts">Ver tus cuentas</a>
                <a class="btn" [routerLink]="[]">Importar otro archivo</a>
                <button type="button" class="btn btn-danger" (click)="undo()">
                  Deshacer importación
                </button>
              </div>
            </section>
          }
          @case ('UNDONE') {
            <section class="card" aria-labelledby="undone">
              <h2 id="undone">Esta importación se deshizo</h2>
              <p>Sus movimientos ya no cuentan en tus saldos.</p>
              <a class="btn" [routerLink]="[]">Importar otro archivo</a>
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
                  {{ busy() ? 'Importando…' : 'Importar ' + count(info.okRows) }}
                </button>
              }
              <button
                type="button"
                class="btn"
                [attr.aria-disabled]="busy() || null"
                (click)="discard()"
              >
                Elegir otro archivo
              </button>
            </div>
            @if (info.okRows === 0) {
              <p class="notice">
                No hay nada que importar.
                {{
                  info.errorRows > 0
                    ? 'Corrige en tu archivo lo que dice cada fila y vuelve a elegirlo.'
                    : 'Ya tienes registrados todos estos movimientos.'
                }}
              </p>
            }
            <app-error-message [error]="error()" />
          }
        }
        @if (info.status !== 'UNDONE') {
          <section class="card" aria-labelledby="rows">
            <h2 id="rows">Lo que trae el archivo</h2>
            <fieldset class="segmented">
              <legend>Ver</legend>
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
            <ul class="rows" aria-label="Filas del archivo">
              @for (row of visible(); track row.index) {
                <li>
                  <div>
                    <p>{{ row.title }}</p>
                    <p class="hint">N.º {{ row.index }} · {{ row.detail }}</p>
                    @if (row.status === 'ERROR') {
                      <p class="problem">{{ row.error }}</p>
                    } @else if (row.status === 'DUPLICATE') {
                      <span class="tag">Repetido: ya lo tienes, no se importa</span>
                    }
                  </div>
                  <strong>{{ row.amount }}</strong>
                </li>
              } @empty {
                <li><p>Ninguna.</p></li>
              }
            </ul>
            @if (shown().length > visible().length) {
              <button type="button" class="btn" (click)="limit.set(limit() + page)">
                Ver más ({{ shown().length - visible().length }})
              </button>
            }
            <p class="hint">
              El número cuenta los movimientos del archivo, sin la fila de los nombres.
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
    this.batch() && this.info()
      ? this.info()?.fileName
      : 'Desde un archivo, por ejemplo el de tu banco o tu Excel',
  );
  protected readonly figures = computed((): Figure[] => {
    const info = this.info();
    return info
      ? [
          { label: 'Se importarán', value: `${info.okRows}`, tone: 'income' },
          { label: 'Repetidos', value: `${info.duplicateRows}`, note: 'Ya los tienes.' },
          {
            label: 'Con error',
            value: `${info.errorRows}`,
            tone: info.errorRows > 0 ? 'expense' : undefined,
            note: 'No se importan.',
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
    return `${many === 1 ? 'Se importó' : 'Se importaron'} ${plural(many)}`;
  });
  protected readonly fewer = computed(() => {
    const lost = this.planned() - (this.info()?.okRows ?? 0);
    return lost > 0
      ? `${plural(lost)} no se ${lost === 1 ? 'importó' : 'importaron'}: algo cambió desde que revisaste el archivo. Mira el motivo en la lista.`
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
      this.error.set({ message: 'El archivo pasa de 10 MB. Divídelo en varios.' });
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
        this.toaster.show(okRows === 1 ? 'Movimiento importado.' : 'Movimientos importados.');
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
      heading: '¿Deshacer esta importación?',
      message: `Se eliminarán ${plural(info.okRows)} de «${info.fileName}», también los que hayas corregido después.`,
      action: 'Deshacer importación',
      run: async () => {
        await firstValueFrom(this.api.invoke(undoImport, { batchId: info.id }));
        this.toaster.show('Importación deshecha.');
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
      download(csvFile(templateCsv(accounts, categories, today)), 'ejemplo-movimientos.csv');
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
