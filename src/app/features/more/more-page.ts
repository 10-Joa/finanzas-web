import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Account } from '../../core/auth/account';
import { NewsButton } from '../../core/history/news-button';
import { Navigation } from '../../core/layout/navigation';
import { SpaceSwitcher } from '../../core/workspace/space-switcher';
import { Icon } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    more: 'Más',
    signingOut: 'Cerrando…',
    signOut: 'Cerrar sesión',
  },
  en: {
    more: 'More',
    signingOut: 'Signing out…',
    signOut: 'Sign out',
  },
});

/** Secciones que no caben en la barra inferior del celular. */
@Component({
  selector: 'app-more-page',
  imports: [Icon, NewsButton, PageHeader, RouterLink, SpaceSwitcher],
  template: `
    <app-page-header [heading]="t.more" />
    <app-space-switcher />
    <app-news-button />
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
    <button
      type="button"
      class="card"
      [attr.aria-disabled]="account.signingOut() || null"
      (click)="account.signOut()"
    >
      <app-icon name="leave" />
      <span>{{ account.signingOut() ? t.signingOut : t.signOut }}</span>
    </button>
  `,
  styles: `
    app-space-switcher,
    app-news-button {
      margin-block-end: var(--space-4);
    }
    ul {
      padding-block: 0;
      list-style: none;
    }
    li + li {
      border-block-start: 1px solid var(--color-border);
    }
    button {
      inline-size: 100%;
      margin-block-start: var(--space-4);
      padding-block: 0;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    a,
    button {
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
  protected readonly t = TEXT;
  protected readonly account = inject(Account);
  protected readonly navigation = inject(Navigation);
}
