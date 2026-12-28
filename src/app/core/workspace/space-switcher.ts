import { Component, Injector, inject } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { News } from '../history/news';
import { ActiveWorkspace } from './active-workspace';
import { texts } from '../../shared/i18n/language';
import { NewVersion } from '../layout/new-version';

const TEXT = texts({
  es: {
    space: 'Espacio: ',
    switch: '. Cambiar',
    theresNewsInAnotherSpace: ', hay novedades en otro espacio',
  },
  en: {
    space: 'Space: ',
    switch: '. Switch',
    theresNewsInAnotherSpace: ', new activity in another space',
  },
});

/** Dice en qué espacio se está y abre «Tus espacios». */
@Component({
  selector: 'app-space-switcher',
  imports: [Icon],
  template: `
    @if (active.workspace(); as workspace) {
      <button
        type="button"
        class="btn"
        aria-haspopup="dialog"
        [attr.aria-label]="
          t.space +
          workspace.name +
          t.switch +
          (news.elsewhere().size > 0 ? t.theresNewsInAnotherSpace : '')
        "
        (click)="open()"
      >
        <span class="name">{{ workspace.name }}</span>
        @if (news.elsewhere().size > 0) {
          <span class="dot"></span>
        }
        <app-icon name="switch" />
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    button {
      position: relative;
      justify-content: space-between;
      inline-size: 100%;
      min-inline-size: 0;
      padding-inline: 10px;
    }
    .name {
      flex: 1;
      overflow: hidden;
      text-align: start;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* En el riel de la tablet solo hay 80 px: el nombre va debajo y en dos líneas */
    @media (768px <= width < 1024px) {
      :host(.in-menu) button {
        flex-direction: column-reverse;
        gap: 2px;
        padding: var(--space-1);
        font-size: 0.6875rem;
      }
      :host(.in-menu) .dot {
        position: absolute;
        inset-block-start: 6px;
        inset-inline-start: calc(50% + 12px);
      }
      :host(.in-menu) .name {
        flex: none;
        display: -webkit-box;
        max-inline-size: 100%;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow-wrap: anywhere;
        text-align: center;
        white-space: normal;
      }
    }
  `,
})
export class SpaceSwitcher {
  protected readonly t = TEXT;
  private readonly injector = inject(Injector);
  private readonly version = inject(NewVersion);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly news = inject(News);

  /** Se descarga al usarlo: los diálogos no hacen falta para abrir la app. */
  protected async open(): Promise<void> {
    this.news.refresh();
    const loaded = await this.version.load(() =>
      Promise.all([
        import('@angular/cdk/dialog'),
        import('./spaces-dialog'),
        import('../../shared/ui/dialog-frame'),
      ]),
    );
    if (!loaded) {
      return;
    }
    const [{ Dialog }, { SpacesDialog }, { PLAIN_DIALOG }] = loaded;
    this.injector.get(Dialog).open(SpacesDialog, PLAIN_DIALOG);
  }
}
