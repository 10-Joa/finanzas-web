import { Dialog } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { Api } from '../../shared/api/api';
import { deleteCategory, listCategories, restoreCategory } from '../../shared/api/functions';
import { Category, CategoryKind } from '../../shared/api/models';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { FORM_DIALOG } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { LoadState } from '../../shared/ui/load-state';
import { PageHeader } from '../../shared/ui/page-header';
import { Toaster } from '../../shared/ui/toast';
import { CategoryDialog, CategoryDialogData } from './category-dialog';
import { categoryTree } from './category-tree';

@Component({
  selector: 'app-categories-page',
  imports: [ErrorMessage, LoadState, NgTemplateOutlet, PageHeader, RouterLink],
  template: `
    <a class="link" routerLink="/settings">Volver a Ajustes</a>
    <app-page-header heading="Categorías" subtitle="Para saber en qué se va y de dónde viene">
      @if (active.canEdit()) {
        <button type="button" class="btn btn-primary" (click)="edit({})">+ Nueva categoría</button>
      }
    </app-page-header>
    <fieldset class="segmented">
      <legend>Tipo</legend>
      @for (option of kinds; track option.kind) {
        <label>
          <input
            type="radio"
            name="kind"
            [checked]="kind() === option.kind"
            (change)="kind.set(option.kind)"
          />
          <span>{{ option.label }}</span>
        </label>
      }
    </fieldset>
    <app-load-state [of]="data" />
    <app-error-message [error]="error()" />
    <ng-template #name let-category>
      @if (active.canEdit()) {
        <button
          type="button"
          class="link"
          [attr.aria-label]="'Editar ' + category.name"
          (click)="edit({ category })"
        >
          {{ category.name }}
        </button>
      } @else {
        <span class="name">{{ category.name }}</span>
      }
    </ng-template>
    @if (tree(); as all) {
      @if (all.roots.length > 0) {
        @if (active.canEdit()) {
          <p class="hint tip">Toca un nombre para editarla o eliminarla.</p>
        }
        <ul class="card tree">
          @for (node of all.roots; track node.category.id) {
            <li>
              <div class="root">
                <ng-container *ngTemplateOutlet="name; context: { $implicit: node.category }" />
                @if (active.canEdit() && !node.category.parentId) {
                  <button
                    type="button"
                    class="link add"
                    [attr.aria-label]="'Añadir subcategoría a ' + node.category.name"
                    (click)="edit({ parentId: node.category.id })"
                  >
                    + Subcategoría
                  </button>
                }
              </div>
              @if (node.children.length > 0) {
                <ul>
                  @for (child of node.children; track child.id) {
                    <li>
                      <ng-container *ngTemplateOutlet="name; context: { $implicit: child }" />
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="card">Aún no hay categorías de este tipo.</p>
      }
      @if (all.archived.length > 0) {
        <details>
          <summary>Archivadas ({{ all.archived.length }})</summary>
          <p class="hint">
            No aparecen al registrar, pero siguen en los movimientos que ya las usan.
          </p>
          <ul class="rows">
            @for (category of all.archived; track category.id) {
              <li>
                <p>{{ path(category) }}</p>
                @if (active.canEdit()) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="'Reactivar ' + category.name"
                    (click)="restore(category)"
                  >
                    Reactivar
                  </button>
                }
              </li>
            }
          </ul>
        </details>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      max-inline-size: 40rem;
      overflow-wrap: anywhere;
    }
    .segmented {
      margin-block-end: var(--space-4);
    }
    .tip {
      margin-block-end: var(--space-2);
    }
    .tree {
      padding-block: var(--space-1);
    }
    .tree,
    .tree ul {
      list-style: none;
    }
    .tree > li + li {
      border-block-start: 1px solid var(--color-border);
    }
    .root {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .root .add {
      flex: none;
      color: var(--color-primary-strong);
      font-size: var(--text-sm);
    }
    .tree ul {
      margin-block-end: var(--space-2);
      padding-inline-start: var(--space-4);
      border-inline-start: 2px solid var(--color-border);
    }
    .tree .link {
      min-inline-size: 0;
      text-align: start;
    }
    .tree .link:not(.add) {
      color: var(--color-text);
    }
    .tree ul .link,
    .tree ul .name {
      font-weight: 400;
    }
    .name {
      display: inline-flex;
      align-items: center;
      min-block-size: var(--touch);
      font-weight: 600;
    }
    details {
      margin-block-start: var(--space-4);
    }
    summary {
      align-content: center;
      min-block-size: var(--touch);
      color: var(--color-primary-strong);
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class CategoriesPage {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly kinds: readonly { kind: CategoryKind; label: string }[] = [
    { kind: 'EXPENSE', label: 'Egresos' },
    { kind: 'INCOME', label: 'Ingresos' },
  ];
  protected readonly kind = signal<CategoryKind>('EXPENSE');
  protected readonly error = signal<ApiError | null>(null);

  protected readonly data = resource({
    params: () => this.active.id() ?? undefined,
    loader: () => firstValueFrom(this.api.invoke(listCategories)),
  });
  private readonly all = computed(() => (this.data.hasValue() ? this.data.value() : []));
  protected readonly tree = computed(() =>
    this.data.hasValue() ? categoryTree(this.all(), this.kind()) : null,
  );

  /** `Comida › Delivery`, para distinguir dos archivadas con el mismo nombre. */
  protected path(category: Category): string {
    const parent = this.all().find(({ id }) => id === category.parentId);
    return parent ? `${parent.name} › ${category.name}` : category.name;
  }

  protected edit(what: Pick<CategoryDialogData, 'category' | 'parentId'>): void {
    const data: CategoryDialogData = { kind: this.kind(), all: this.all(), ...what };
    this.dialog
      .open<'delete'>(CategoryDialog, { ...FORM_DIALOG, data })
      .closed.subscribe((next) => {
        this.data.reload();
        if (what.category && next === 'delete') {
          this.remove(what.category);
        }
      });
  }

  private remove(category: Category): void {
    const parent = this.all().some(({ parentId }) => parentId === category.id);
    askToConfirm(this.dialog, {
      heading: `Eliminar «${category.name}»`,
      message:
        (parent ? 'También se eliminan sus subcategorías. ' : '') +
        'Tus movimientos no cambian. Las que ya tengan alguno se archivan, y podrás reactivarlas.',
      action: 'Eliminar',
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteCategory, { categoryId: category.id }));
        this.toaster.show(`Eliminaste «${category.name}».`);
        this.data.reload();
      },
    });
  }

  protected async restore(category: Category): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.api.invoke(restoreCategory, { categoryId: category.id }));
      this.toaster.show(`«${category.name}» vuelve a estar activa.`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    }
    this.data.reload();
  }
}
