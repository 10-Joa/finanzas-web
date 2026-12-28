import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import { ApiError } from '../../core/http/api-error';
import { Api } from '../../shared/api/api';
import { createCategory, restoreCategory, updateCategory } from '../../shared/api/functions';
import { Category, CategoryKind } from '../../shared/api/models';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { DisplayableError, ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { possibleParents } from '../../shared/format/category-tree';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    nameIt: 'Nombre',
    eGTransport: 'Ej.: Transporte',
    eGSalary: 'Ej.: Sueldo',
    inside: 'Dentro de',
    noneItsAMainCategory: 'Ninguna: es una categoría principal',
    youAlreadyHaveButIts: (name: Value, part: Value) =>
      `Ya tienes «${name}», pero está archivada. Usa otro nombre ${part}`,
    orReactivateItFromArchived: 'o reactívala desde «Archivadas».',
    orReactivateIt: 'o reactívala.',
    reactivateIt: 'Reactivarla',
    cancel: 'Cancelar',
    save: 'Guardar',
    createCategory: 'Crear categoría',
    move: (name: Value) => `Mover «${name}»`,
    editCategory: 'Editar categoría',
    newCategory: (part: Value) => `Nueva categoría de ${part}`,
    expense: 'egresos',
    income: 'ingresos',
    enterTheCategoryName: 'Escribe el nombre de la categoría.',
    useUpTo80Characters: 'Usa hasta 80 caracteres.',
    changesSaved: 'Cambios guardados.',
    isReady: (name: Value) => `«${name}» está lista.`,
    isActiveAgain: (name: Value) => `«${name}» vuelve a estar activa.`,
  },
  en: {
    nameIt: 'Name',
    eGTransport: 'e.g., Transportation',
    eGSalary: 'e.g., Salary',
    inside: 'Parent category',
    noneItsAMainCategory: 'None (main category)',
    youAlreadyHaveButIts: (name: Value, part: Value) =>
      `You already have “${name}”, but it’s archived. Use another name ${part}`,
    orReactivateItFromArchived: 'or unarchive it under “Archived”.',
    orReactivateIt: 'or unarchive it.',
    reactivateIt: 'Unarchive it',
    cancel: 'Cancel',
    save: 'Save',
    createCategory: 'Create category',
    move: (name: Value) => `Move “${name}”`,
    editCategory: 'Edit category',
    newCategory: (part: Value) => `New ${part} category`,
    expense: 'expense',
    income: 'income',
    enterTheCategoryName: 'Enter a category name.',
    useUpTo80Characters: 'Use up to 80 characters.',
    changesSaved: 'Changes saved.',
    isReady: (name: Value) => `“${name}” is ready.`,
    isActiveAgain: (name: Value) => `“${name}” is no longer archived.`,
  },
});

export interface CategoryDialogData {
  kind: CategoryKind;
  all: readonly Category[];
  /** La que se edita. Sin ella se crea una. */
  category?: Category;
  /** Dónde se empieza a crear. */
  parentId?: string;
  /** Solo cambiar dentro de cuál va. */
  move?: boolean;
}

/** Crear o editar una categoría. */
@Component({
  selector: 'app-category-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="busy()">
      <form class="form" [formRoot]="form.fields">
        @if (!data.move) {
          <app-field [label]="t.nameIt">
            <input
              appControl
              autocomplete="off"
              [placeholder]="data.kind === 'EXPENSE' ? t.eGTransport : t.eGSalary"
              [formField]="form.fields.name"
            />
          </app-field>
        }
        @if (parents.length > 0) {
          <app-field [label]="t.inside">
            <select appControl [formField]="form.fields.parentId">
              <option value="">{{ t.noneItsAMainCategory }}</option>
              @for (parent of parents; track parent.id) {
                <option [value]="parent.id">{{ parent.name }}</option>
              }
            </select>
          </app-field>
        }
        <div role="alert">
          @if (twin(); as archived) {
            <div class="notice">
              <p>
                {{
                  t.youAlreadyHaveButIts(
                    archived.name,
                    data.category ? t.orReactivateItFromArchived : t.orReactivateIt
                  )
                }}
              </p>
              @if (!data.category) {
                <button type="button" class="btn" (click)="restore(archived)">
                  {{ t.reactivateIt }}
                </button>
              }
            </div>
          }
        </div>
        <app-error-message [error]="form.error() ?? error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button
            [label]="data.category ? t.save : t.createCategory"
            [busy]="busy()"
            [wait]="form.wait()"
          />
        </div>
      </form>
    </app-dialog-frame>
  `,
  styles: `
    .notice {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .notice .btn {
      margin-block-start: var(--space-2);
    }
  `,
})
export class CategoryDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);
  protected readonly data = inject<CategoryDialogData>(DIALOG_DATA);

  protected readonly heading = this.data.category
    ? this.data.move
      ? TEXT.move(this.data.category.name)
      : TEXT.editCategory
    : TEXT.newCategory(this.data.kind === 'EXPENSE' ? TEXT.expense : TEXT.income);
  protected readonly parents = possibleParents(this.data.all, this.data.kind, this.data.category);

  private readonly archivedTwin = signal<Category | null>(null);
  private readonly working = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);
  protected readonly form = apiForm({
    initial: { name: this.data.category?.name ?? '', parentId: this.initialParent() },
    rules: (path) => {
      required(path.name, { message: TEXT.enterTheCategoryName });
      maxLength(path.name, 80, { message: TEXT.useUpTo80Characters });
    },
    // Al mover no se ve el nombre: lo que choca es el sitio
    fieldOfCode: { CATEGORY_NAME_TAKEN: this.data.move ? 'parentId' : 'name' },
    send: () => this.save(),
  });
  protected readonly busy = computed(() => this.form.busy() || this.working());
  /** Escribir otro nombre o elegir otro sitio quita el aviso. */
  protected readonly twin = computed(() => {
    const twin = this.archivedTwin();
    return twin && twin === this.findArchived() ? twin : null;
  });

  /** La categoría de una subcategoría archivada pudo borrarse: entonces ya no va dentro de ninguna. */
  private initialParent(): string {
    const wanted = this.data.category?.parentId ?? this.data.parentId;
    return this.parents.find(({ id }) => id === wanted)?.id ?? '';
  }

  private findArchived(): Category | null {
    const { name, parentId } = this.form.model();
    const key = name.trim().toLowerCase();
    return (
      this.data.all.find(
        (known) =>
          known.archived &&
          known.kind === this.data.kind &&
          (known.parentId ?? '') === parentId &&
          known.name.toLowerCase() === key,
      ) ?? null
    );
  }

  private async save(): Promise<void> {
    this.archivedTwin.set(null);
    this.error.set(null);
    const { name, parentId } = this.form.model();
    const body = { name: name.trim(), kind: this.data.kind, parentId: parentId || undefined };
    const { category } = this.data;
    try {
      await firstValueFrom(
        category
          ? this.api.invoke(updateCategory, { categoryId: category.id, body })
          : this.api.invoke(createCategory, { body }),
      );
    } catch (error) {
      const taken = error instanceof ApiError && error.code === 'CATEGORY_NAME_TAKEN';
      const twin = taken ? this.findArchived() : null;
      if (!twin) throw error;
      this.archivedTwin.set(twin);
      return;
    }
    this.toaster.show(category ? TEXT.changesSaved : TEXT.isReady(body.name));
    this.dialog.close();
  }

  protected async restore(archived: Category): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.working.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.invoke(restoreCategory, { categoryId: archived.id }));
      this.toaster.show(TEXT.isActiveAgain(archived.name));
      this.dialog.close();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    } finally {
      this.working.set(false);
    }
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }
}
