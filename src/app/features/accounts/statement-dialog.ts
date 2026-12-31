import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { listStatements } from '../../shared/api/functions';
import { Account } from '../../shared/api/models';
import { formatDate, todayIn } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { LoadState } from '../../shared/ui/load-state';
import { addMonths } from '../../shared/format/dates';
import { StatementForm } from './statement-form';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    statement: 'Estado de cuenta · ',
    period: 'Periodo',
    saved: ' · guardado',
  },
  en: {
    statement: 'Statement · ',
    period: 'Period',
    saved: ' · saved',
  },
});

/** `extra`: su segunda moneda, si tiene. */
export type StatementDialogData = Account & { extra?: Pick<Account, 'currency'> };

/** Fechas y montos reales de una tarjeta, mes a mes. */
@Component({
  selector: 'app-statement-dialog',
  imports: [DialogFrame, LoadState, StatementForm],
  template: `
    <app-dialog-frame [heading]="t.statement + card.name" [busy]="busy()">
      <div class="form">
        <div>
          <label class="hint" for="period">{{ t.period }}</label>
          <select
            id="period"
            class="control"
            [disabled]="busy()"
            (change)="period.set($any($event.target).value)"
          >
            @for (month of months; track month) {
              <option [value]="month" [selected]="month === period()">
                {{ name(month) }}{{ saved().has(month) ? t.saved : '' }}
              </option>
            }
          </select>
        </div>
        <app-load-state [of]="statements" />
        @if (statements.hasValue()) {
          @for (month of [period()]; track month) {
            <app-statement-form
              [card]="card"
              [extra]="card.extra?.currency"
              [period]="month"
              [statement]="saved().get(month)"
              (working)="busy.set($event)"
              (done)="dialog.close()"
            />
          }
        }
      </div>
    </app-dialog-frame>
  `,
  styles: `
    label {
      display: block;
      margin-block-end: var(--space-1);
    }
  `,
})
export class StatementDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly workspace = inject(ActiveWorkspace).workspace();
  protected readonly dialog = inject<DialogRef>(DialogRef);
  protected readonly card = inject<StatementDialogData>(DIALOG_DATA);
  protected readonly busy = signal(false);

  private readonly current = todayIn(this.workspace?.timezone ?? 'UTC').slice(0, 7);
  /** Del mes que viene a un año atrás. */
  protected readonly months = Array.from({ length: 14 }, (_, back) =>
    addMonths(this.current, 1 - back),
  );
  protected readonly period = signal(this.current);
  protected readonly name = (month: string) => formatDate(month, 'month');

  protected readonly statements = resource({
    loader: () => firstValueFrom(this.api.invoke(listStatements, { accountId: this.card.id })),
  });
  protected readonly saved = computed(
    () =>
      new Map(
        (this.statements.hasValue() ? this.statements.value() : []).map((statement) => [
          statement.period,
          statement,
        ]),
      ),
  );
}
