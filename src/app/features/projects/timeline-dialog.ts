import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { addDays, formatDate, startOfWeek } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { calendar, timeline } from './timeline';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    duration: 'Duración',
    fromTo: (start: Value, end: Value) => `Del ${start} al ${end}.`,
    past: 'Ya pasó',
    left: 'Falta',
    late: 'Retraso',
    today: 'Hoy',
    changeDates: 'Cambiar fechas',
    close: 'Cerrar',
  },
  en: {
    duration: 'Duration',
    fromTo: (start: Value, end: Value) => `From ${start} to ${end}.`,
    past: 'Past',
    left: 'Left',
    late: 'Late',
    today: 'Today',
    changeDates: 'Change dates',
    close: 'Close',
  },
});

export interface TimelineDialogData {
  name: string;
  range: { start: string; end: string };
  /** Sin él, el proyecto ya se cerró: solo se ven sus fechas. */
  today?: string;
}

/** De cuándo a cuándo va el proyecto, en un calendario. Devuelve `true` si se quieren cambiar las fechas. */
@Component({
  selector: 'app-timeline-dialog',
  imports: [DialogFrame],
  template: `
    <app-dialog-frame [heading]="t.duration">
      <div class="form">
        <p class="hint">{{ data.name }}</p>
        <p>
          <strong>{{ t.fromTo(start, end) }}</strong>
          @if (now) {
            {{ now.progress }} {{ now.outlook }}
          }
        </p>
        @if (data.today) {
          <!-- Lo mismo ya está dicho en palabras -->
          <p class="legend hint" aria-hidden="true">
            <span><i class="past"></i> {{ t.past }}</span>
            <span><i class="left"></i> {{ t.left }}</span>
            @if (now?.level === 'high') {
              <span><i class="late"></i> {{ t.late }}</span>
            }
            <span><i class="today"></i> {{ t.today }}</span>
          </p>
        }
        @for (month of months; track month.month) {
          <section aria-hidden="true">
            <h3>{{ title(month.month) }}</h3>
            <div class="grid">
              @for (day of week; track day) {
                <span class="hint">{{ day }}</span>
              }
              @for (day of month.days; track $index) {
                <span [class]="day?.kind" [class.today]="day?.today">{{ day?.number }}</span>
              }
            </div>
          </section>
        }
        <div class="actions">
          @if (active.canEdit()) {
            <button type="button" class="btn" (click)="dialog.close(true)">
              {{ t.changeDates }}
            </button>
          }
          <button type="button" class="btn btn-primary" (click)="dialog.close()">
            {{ t.close }}
          </button>
        </div>
      </div>
    </app-dialog-frame>
  `,
  styles: `
    h3 {
      margin: 0 0 var(--space-2);
      font-size: var(--text-base);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 4px;

      span {
        display: grid;
        place-items: center;
        min-block-size: 32px;
        border: 2px solid transparent;
        border-radius: 6px;
        font-variant-numeric: tabular-nums;
      }
    }
    .none {
      color: var(--color-text-muted);
    }
    .past {
      background: var(--color-level-low);
    }
    .left {
      background: var(--color-primary-soft);
    }
    .late {
      background: var(--color-level-high);
      color: var(--color-surface);
    }
    .grid .today,
    i.today {
      border: 2px solid var(--color-text);
      font-weight: 700;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);

      span {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
      }
      i {
        inline-size: 16px;
        block-size: 16px;
        border-radius: 4px;
      }
    }
  `,
})
export class TimelineDialog {
  protected readonly t = TEXT;
  protected readonly active = inject(ActiveWorkspace);
  protected readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<TimelineDialogData>(DIALOG_DATA);
  private readonly startsOn = this.active.workspace()?.weekStartsOn ?? 'MONDAY';

  protected readonly start = formatDate(this.data.range.start, 'short');
  protected readonly end = formatDate(this.data.range.end, 'short');
  protected readonly now = this.data.today ? timeline(this.data.range, this.data.today) : null;
  protected readonly months = calendar(this.data.range, this.data.today, this.startsOn);
  protected readonly week = Array.from({ length: 7 }, (_, i) =>
    formatDate(addDays(startOfWeek(this.data.range.start, this.startsOn), i), 'weekday').slice(
      0,
      3,
    ),
  );

  protected title(month: string): string {
    return formatDate(month, 'month');
  }
}
