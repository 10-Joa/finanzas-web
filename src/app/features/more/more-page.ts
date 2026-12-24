import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Navigation } from '../../core/layout/navigation';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';

/** Secciones que no caben en la barra inferior del celular. */
@Component({
  selector: 'app-more-page',
  imports: [Icon, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Más" />
    <ul class="card">
      @for (item of navigation.more(); track item.path) {
        <li>
          <a [routerLink]="item.path">
            <app-icon [name]="item.icon" />
            <span>{{ item.label }}</span>
            <app-icon name="chevron" />
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      padding-block: 0;
      list-style: none;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    a {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-block-size: 52px;
      color: inherit;
      text-decoration: none;
    }
    span {
      flex: 1;
    }
    app-icon {
      color: var(--color-text-muted);
    }
  `,
})
export class MorePage {
  protected readonly navigation = inject(Navigation);
}
