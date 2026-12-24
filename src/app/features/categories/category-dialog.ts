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
import { categoryTree } from './category-tree';

export interface CategoryDialogData {
  kind: CategoryKind;
  all: readonly Category[];
  /** La que se edita. Sin ella se crea una. */
  category?: Category;
  /** Dónde se empieza a crear. */
  parentId?: string;
}

/** Crear o editar una categoría. Se cierra con `'delete'` si la persona quiere eliminarla. */
@Component({
  selector: 'app-category-dialog',
  imports: [Control, DialogFrame, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="busy()">
      <form class="form" [formRoot]="form.fields">
        <app-field label="Nombre">
          <input
            appControl
            autocomplete="off"
            [placeholder]="data.kind === 'EXPENSE' ? 'Ej.: Transporte' : 'Ej.: Sueldo'"
            [formField]="form.fields.name"
          />
        </app-field>
        @if (parents.length > 0) {
          <app-field label="Dentro de">
            <select appControl [formField]="form.fields.parentId">
              <option value="">Ninguna: es una categoría principal</option>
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
                Ya tienes «{{ archived.name }}», pero está archivada. Usa otro nombre
                {{ data.category ? 'o reactívala desde «Archivadas».' : 'o reactívala.' }}
              </p>
              @if (!data.category) {
                <button type="button" class="btn" (click)="restore(archived)">Reactivarla</button>
              }
            </div>
          }
        </div>
        <app-error-message [error]="form.error() ?? error()" />
        <div class="actions">
          @if (data.category) {
            <button type="button" class="btn btn-danger first" (click)="remove()">Eliminar</button>
          }
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="busy() || null"
            (click)="cancel()"
          >
            Cancelar
          </button>
          <app-submit-button
            [label]="data.category ? 'Guardar' : 'Crear categoría'"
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
    .first {
      margin-inline-end: auto;
    }
  `,
})
export class CategoryDialog {
  private readonly api = inject(Api);
  private readonly dialog = inject<DialogRef<'delete'>>(DialogRef);
  private readonly toaster = inject(Toaster);
  protected readonly data = inject<CategoryDialogData>(DIALOG_DATA);

  protected readonly heading = this.data.category
    ? 'Editar categoría'
    : `Nueva categoría de ${this.data.kind === 'EXPENSE' ? 'egresos' : 'ingresos'}`;
  /** Solo hay un nivel: la que tiene subcategorías no puede ir dentro de otra. */
  protected readonly parents = this.possibleParents();

  private readonly archivedTwin = signal<Category | null>(null);
  private readonly working = signal(false);
  protected readonly error = signal<DisplayableError | null>(null);
  protected readonly form = apiForm({
    initial: { name: this.data.category?.name ?? '', parentId: this.initialParent() },
    rules: (path) => {
      required(path.name, { message: 'Escribe el nombre de la categoría.' });
      maxLength(path.name, 80, { message: 'Usa hasta 80 caracteres.' });
    },
    fieldOfCode: { CATEGORY_NAME_TAKEN: 'name' },
    send: () => this.save(),
  });
  protected readonly busy = computed(() => this.form.busy() || this.working());
  /** Escribir otro nombre o elegir otro sitio quita el aviso. */
  protected readonly twin = computed(() => {
    const twin = this.archivedTwin();
    return twin && twin === this.findArchived() ? twin : null;
  });

  private possibleParents(): Category[] {
    const { all, category, kind } = this.data;
    if (category && all.some(({ parentId }) => parentId === category.id)) {
      return [];
    }
    return categoryTree(all, kind)
      .roots.map((node) => node.category)
      .filter(({ id, parentId }) => id !== category?.id && !parentId);
  }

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
    this.toaster.show(category ? 'Cambios guardados.' : `«${body.name}» está lista.`);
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
      this.toaster.show(`«${archived.name}» vuelve a estar activa.`);
      this.dialog.close();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.error.set(error);
    } finally {
      this.working.set(false);
    }
  }

  protected remove(): void {
    if (!this.busy()) {
      this.dialog.close('delete');
    }
  }

  protected cancel(): void {
    if (!this.busy()) {
      this.dialog.close();
    }
  }
}
