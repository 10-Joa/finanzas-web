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
import { categoryTree, possibleParents } from '../../shared/format/category-tree';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    backToSettings: 'Volver a Ajustes',
    categories: 'Categorías',
    toKnowWhereItGoes: 'Para saber en qué se va y de dónde viene',
    newCategory: '+ Nueva categoría',
    type: 'Tipo',
    editOne: 'Editar ',
    edit: 'Editar',
    moveOne: 'Mover ',
    move: 'Mover',
    deleteOne: 'Eliminar ',
    deleteIt: 'Eliminar',
    subcategoryIn: '+ Subcategoría en ',
    subcategory: '+ Subcategoría',
    thereAreNoCategoriesOf: 'Aún no hay categorías de este tipo.',
    chooseFromExamples: 'Elegir entre ejemplos',
    archived: (archived: Value) => `Archivadas (${archived})`,
    theyDontShowUpWhen: 'No aparecen al registrar, pero siguen en los movimientos que ya las usan.',
    reactivateOne: 'Reactivar ',
    reactivate: 'Reactivar',
    expenses: 'Egresos',
    income: 'Ingresos',
    deleteNamed: (name: Value) => `Eliminar «${name}»`,
    itsSubcategoriesAreDeletedToo: 'También se eliminan sus subcategorías. ',
    yourTransactionsDontChangeThose:
      'Tus movimientos no cambian. Las que ya tengan alguno se archivan, y podrás reactivarlas.',
    youDeleted: (name: Value) => `Eliminaste «${name}».`,
    isActiveAgain: (name: Value) => `«${name}» vuelve a estar activa.`,
  },
  en: {
    backToSettings: 'Back to Settings',
    categories: 'Categories',
    toKnowWhereItGoes: 'See where your money goes and where it comes from',
    newCategory: '+ New category',
    type: 'Type',
    editOne: 'Edit ',
    edit: 'Edit',
    moveOne: 'Move ',
    move: 'Move',
    deleteOne: 'Delete ',
    deleteIt: 'Delete',
    subcategoryIn: '+ Subcategory in ',
    subcategory: '+ Subcategory',
    thereAreNoCategoriesOf: 'No categories of this type yet.',
    chooseFromExamples: 'Choose from examples',
    archived: (archived: Value) => `Archived (${archived})`,
    theyDontShowUpWhen:
      'They don’t show up when you add a transaction, but the ones already using them don’t change.',
    reactivateOne: 'Unarchive ',
    reactivate: 'Unarchive',
    expenses: 'Expenses',
    income: 'Income',
    deleteNamed: (name: Value) => `Delete “${name}”`,
    itsSubcategoriesAreDeletedToo: 'Its subcategories will be deleted too. ',
    yourTransactionsDontChangeThose:
      'Your transactions won’t change. Categories already in use are archived, and you can unarchive them.',
    youDeleted: (name: Value) => `You deleted “${name}”.`,
    isActiveAgain: (name: Value) => `“${name}” is no longer archived.`,
  },
});

@Component({
  selector: 'app-categories-page',
  imports: [ErrorMessage, LoadState, NgTemplateOutlet, PageHeader, RouterLink],
  template: `
    <a class="link" routerLink="/settings">{{ t.backToSettings }}</a>
    <app-page-header [heading]="t.categories" [subtitle]="t.toKnowWhereItGoes">
      @if (active.canEdit()) {
        <button type="button" class="btn btn-primary" (click)="edit({})">
          {{ t.newCategory }}
        </button>
      }
    </app-page-header>
    <fieldset class="segmented">
      <legend>{{ t.type }}</legend>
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
    <ng-template #actions let-category>
      @if (active.canEdit()) {
        <div class="actions">
          <button
            type="button"
            class="link"
            [attr.aria-label]="t.editOne + category.name"
            (click)="edit({ category })"
          >
            {{ t.edit }}
          </button>
          @if (canMove(category)) {
            <button
              type="button"
              class="link"
              [attr.aria-label]="t.moveOne + category.name"
              (click)="edit({ category, move: true })"
            >
              {{ t.move }}
            </button>
          }
          <button
            type="button"
            class="link danger"
            [attr.aria-label]="t.deleteOne + category.name"
            (click)="remove(category)"
          >
            {{ t.deleteIt }}
          </button>
        </div>
      }
    </ng-template>
    @if (tree(); as all) {
      @if (all.roots.length > 0) {
        <ul class="tree">
          @for (node of all.roots; track node.category.id) {
            <li class="card">
              <div class="line">
                <h2>{{ node.category.name }}</h2>
                <ng-container *ngTemplateOutlet="actions; context: { $implicit: node.category }" />
              </div>
              @if (node.children.length > 0) {
                <ul>
                  @for (child of node.children; track child.id) {
                    <li class="line">
                      <span>{{ child.name }}</span>
                      <ng-container *ngTemplateOutlet="actions; context: { $implicit: child }" />
                    </li>
                  }
                </ul>
              }
              @if (active.canEdit() && !node.category.parentId) {
                <button
                  type="button"
                  class="link"
                  [attr.aria-label]="t.subcategoryIn + node.category.name"
                  (click)="edit({ parentId: node.category.id })"
                >
                  {{ t.subcategory }}
                </button>
              }
            </li>
          }
        </ul>
      } @else {
        <div class="card">
          <p>{{ t.thereAreNoCategoriesOf }}</p>
          @if (active.canEdit() && data.value()?.length === 0) {
            <a
              class="link"
              routerLink="/welcome/categories"
              [queryParams]="{ returnUrl: '/settings/categories' }"
              >{{ t.chooseFromExamples }}</a
            >
          }
        </div>
      }
      @if (all.archived.length > 0) {
        <details>
          <summary>{{ t.archived(all.archived.length) }}</summary>
          <p class="hint">
            {{ t.theyDontShowUpWhen }}
          </p>
          <ul class="rows">
            @for (category of all.archived; track category.id) {
              <li>
                <p>{{ path(category) }}</p>
                @if (active.canEdit()) {
                  <button
                    type="button"
                    class="btn"
                    [attr.aria-label]="t.reactivateOne + category.name"
                    (click)="restore(category)"
                  >
                    {{ t.reactivate }}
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
      overflow-wrap: anywhere;
    }
    .segmented {
      max-inline-size: 40rem;
      margin-block-end: var(--space-4);
    }
    .tree,
    .tree ul {
      list-style: none;
    }
    /* Tantas columnas como quepan */
    .tree {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
      align-items: start;
      gap: var(--space-3);
    }
    .tree .card {
      min-inline-size: 0;
      padding-block: var(--space-2);
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0 var(--space-3);

      > :first-child {
        flex: 1 1 6rem;
        min-inline-size: 0;
      }
    }
    .tree ul {
      padding-inline-start: var(--space-3);
      border-inline-start: 2px solid var(--color-border);
    }
    .actions {
      flex-wrap: nowrap;
      gap: var(--space-3);
    }
    .link {
      font-size: var(--text-sm);
    }
    .danger {
      color: var(--color-danger);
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
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  protected readonly active = inject(ActiveWorkspace);
  protected readonly kinds: readonly { kind: CategoryKind; label: string }[] = [
    { kind: 'EXPENSE', label: TEXT.expenses },
    { kind: 'INCOME', label: TEXT.income },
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

  protected readonly canMove = (category: Category) =>
    possibleParents(this.all(), category.kind, category).length > 0;

  protected edit(what: Pick<CategoryDialogData, 'category' | 'parentId' | 'move'>): void {
    const data: CategoryDialogData = { kind: this.kind(), all: this.all(), ...what };
    this.dialog
      .open(CategoryDialog, { ...FORM_DIALOG, data, autoFocus: what.move ? 'select' : 'input' })
      .closed.subscribe(() => this.data.reload());
  }

  protected remove(category: Category): void {
    const parent = this.all().some(({ parentId }) => parentId === category.id);
    askToConfirm(this.dialog, {
      heading: TEXT.deleteNamed(category.name),
      message:
        (parent ? TEXT.itsSubcategoriesAreDeletedToo : '') + TEXT.yourTransactionsDontChangeThose,
      action: TEXT.deleteIt,
      run: async () => {
        await firstValueFrom(this.api.invoke(deleteCategory, { categoryId: category.id }));
        this.toaster.show(TEXT.youDeleted(category.name));
        this.data.reload();
      },
    });
  }

  protected async restore(category: Category): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.api.invoke(restoreCategory, { categoryId: category.id }));
      this.toaster.show(TEXT.isActiveAgain(category.name));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    }
    this.data.reload();
  }
}
