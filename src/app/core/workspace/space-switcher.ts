import { Component, Injector, inject } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { ActiveWorkspace } from './active-workspace';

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
        [attr.aria-label]="'Espacio: ' + workspace.name + '. Cambiar'"
        (click)="open()"
      >
        <span>{{ workspace.name }}</span>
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
      justify-content: space-between;
      inline-size: 100%;
      min-inline-size: 0;
      padding-inline: 10px;
    }
    span {
      overflow: hidden;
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
      :host(.in-menu) span {
        display: -webkit-box;
        max-inline-size: 100%;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow-wrap: anywhere;
        white-space: normal;
      }
    }
  `,
})
export class SpaceSwitcher {
  private readonly injector = inject(Injector);
  protected readonly active = inject(ActiveWorkspace);

  /** Se descarga al usarlo: los diálogos no hacen falta para abrir la app. */
  protected async open(): Promise<void> {
    const [{ Dialog }, { SpacesDialog }, { PLAIN_DIALOG }] = await Promise.all([
      import('@angular/cdk/dialog'),
      import('./spaces-dialog'),
      import('../../shared/ui/dialog-frame'),
    ]);
    this.injector.get(Dialog).open(SpacesDialog, PLAIN_DIALOG);
  }
}
