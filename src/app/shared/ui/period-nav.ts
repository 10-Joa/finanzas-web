import { Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { Icon } from './icon';

/** Anterior, hoy y siguiente. Son enlaces: cada periodo tiene su dirección, y «atrás» vuelve al que se estaba viendo. */
@Component({
  selector: 'app-period-nav',
  imports: [Icon, RouterLink],
  template: `
    <nav [attr.aria-label]="'Cambiar de ' + unit()">
      <a
        class="btn arrow back"
        [routerLink]="[]"
        [queryParams]="previous()"
        [attr.aria-label]="unit() === 'mes' ? 'Mes anterior' : 'Semana anterior'"
        ><app-icon name="chevron"
      /></a>
      <a class="btn" [routerLink]="[]" [queryParams]="today()">Hoy</a>
      <a
        class="btn arrow"
        [routerLink]="[]"
        [queryParams]="next()"
        [attr.aria-label]="unit() === 'mes' ? 'Mes siguiente' : 'Semana siguiente'"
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
  readonly unit = input.required<'mes' | 'semana'>();
  readonly previous = input.required<Params>();
  readonly today = input.required<Params>();
  readonly next = input.required<Params>();
}
