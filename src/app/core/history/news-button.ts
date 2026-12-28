import { Component, Injector, computed, inject } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { NewVersion } from '../layout/new-version';
import { News } from './news';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    news: 'Novedades',
    unseen: (count: Value) => `, ${count} sin ver`,
  },
  en: {
    news: 'Activity',
    unseen: (count: Value) => `, ${count} new`,
  },
});

/** Abre las novedades y dice cuántas hay sin ver. Quien la usa le da la forma de los demás elementos de su menú. */
@Component({
  selector: 'app-news-button',
  imports: [Icon],
  template: `
    @if (news.available()) {
      <button type="button" aria-haspopup="dialog" (click)="open()">
        <app-icon name="bell" />
        <span class="label">{{ t.news }}</span>
        @if (count(); as text) {
          <span class="count" aria-hidden="true">{{ text }}</span>
          <span class="visually-hidden">{{ t.unseen(text) }}</span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    button {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      inline-size: 100%;
      min-block-size: 52px;
      padding: 0 var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-card);
      background: var(--color-surface);
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .label {
      flex: 1;
    }
    app-icon {
      color: var(--color-text-muted);
    }
    .count {
      min-inline-size: 1.375rem;
      padding: 0 6px;
      border-radius: 1rem;
      background: var(--color-primary);
      color: var(--color-on-primary);
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1.375rem;
      text-align: center;
    }

    @media (width >= 768px) {
      :host(.in-menu) button {
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        min-block-size: 56px;
        padding: var(--space-1);
        border: 0;
        border-radius: var(--radius-control);
        background: none;
        color: var(--color-text-muted);
        font-size: 0.6875rem;
        text-align: center;

        &:hover {
          background: var(--color-primary-soft);
          color: var(--color-primary-strong);
        }
      }
      :host(.in-menu) .label {
        flex: none;
      }
      :host(.in-menu) app-icon {
        color: inherit;
      }
      :host(.in-menu) .count {
        position: absolute;
        inset-block-start: 4px;
        inset-inline-start: calc(50% + 4px);
      }
    }

    @media (width >= 1024px) {
      :host(.in-menu) button {
        flex-direction: row;
        justify-content: flex-start;
        gap: var(--space-2);
        min-block-size: var(--touch);
        padding-inline: 10px;
        font-size: var(--text-base);
        text-align: start;
      }
      :host(.in-menu) .label {
        flex: 1;
      }
      :host(.in-menu) .count {
        position: static;
      }
    }
  `,
})
export class NewsButton {
  protected readonly t = TEXT;
  private readonly injector = inject(Injector);
  private readonly version = inject(NewVersion);
  protected readonly news = inject(News);
  protected readonly count = computed(() => {
    const unseen = this.news.unseen();
    return unseen > 9 ? '9+' : unseen > 0 ? String(unseen) : '';
  });

  protected async open(): Promise<void> {
    const loaded = await this.version.load(() =>
      Promise.all([
        import('@angular/cdk/dialog'),
        import('./news-dialog'),
        import('../../shared/ui/dialog-frame'),
      ]),
    );
    if (!loaded) {
      return;
    }
    const [{ Dialog }, { NewsDialog }, { LOADING_DIALOG }] = loaded;
    this.injector.get(Dialog).open(NewsDialog, LOADING_DIALOG);
  }
}
