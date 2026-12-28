import { Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { Icon } from './icon';
import { texts } from '../i18n/language';

const TEXT = texts({
  es: {
    changeMonth: 'Cambiar de mes',
    changeWeek: 'Cambiar de semana',
    previousMonth: 'Mes anterior',
    previousWeek: 'Semana anterior',
    today: 'Hoy',
    nextMonth: 'Mes siguiente',
    nextWeek: 'Semana siguiente',
  },
  en: {
    changeMonth: 'Change month',
    changeWeek: 'Change week',
    previousMonth: 'Previous month',
    previousWeek: 'Previous week',
    today: 'Today',
    nextMonth: 'Next month',
    nextWeek: 'Next week',
  },
});

/** Anterior, hoy y siguiente. Son enlaces: cada periodo tiene su dirección, y «atrás» vuelve al que se estaba viendo. */
@Component({
  selector: 'app-period-nav',
  imports: [Icon, RouterLink],
  template: `
    <nav [attr.aria-label]="unit() === 'month' ? t.changeMonth : t.changeWeek">
      <a
        class="btn arrow back"
        [routerLink]="[]"
        [queryParams]="previous()"
        [attr.aria-label]="unit() === 'month' ? t.previousMonth : t.previousWeek"
        ><app-icon name="chevron"
      /></a>
      <a class="btn" [routerLink]="[]" [queryParams]="today()">{{ t.today }}</a>
      <a
        class="btn arrow"
        [routerLink]="[]"
        [queryParams]="next()"
        [attr.aria-label]="unit() === 'month' ? t.nextMonth : t.nextWeek"
        ><app-icon name="chevron"
      /></a>
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      gap: var(--space-2);
    }
    .arrow {
      min-inline-size: var(--touch);
      padding-inline: var(--space-2);
    }
    .back app-icon {
      transform: scaleX(-1);
    }
  `,
})
export class PeriodNav {
  protected readonly t = TEXT;
  readonly unit = input.required<'month' | 'week'>();
  readonly previous = input.required<Params>();
  readonly today = input.required<Params>();
  readonly next = input.required<Params>();
}
