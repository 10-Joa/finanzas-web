import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiForm } from '../../core/forms/api-form';
import {
  CategoryChoice,
  NEW_CATEGORY,
  categoryNamed,
  categoryRules,
} from '../../core/transactions/categories';
import { CategoryField } from '../../core/transactions/category-field';
import { Api } from '../../shared/api/api';
import { upsertBudget } from '../../shared/api/functions';
import { Budget, Category } from '../../shared/api/models';
import { amountText, parseAmount } from '../../shared/format/amounts';
import { formatDate, inSentence } from '../../shared/format/dates';
import { DialogFrame } from '../../shared/ui/dialog-frame';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { Toaster } from '../../shared/ui/toast';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    cantFindTheOneYou:
      '¿No está la que buscas? Elige «+ Crear categoría…». Para cambiarles el nombre o archivarlas, ve a Ajustes.',
    goToCategoriesInSettings: 'Ir a Categorías en Ajustes',
    limitForTheMonth: 'Límite del mes (',
    itsOnlyForTheLimit: (month: Value) =>
      `Vale solo para ${month}. El límite cuenta también sus subcategorías.`,
    cancel: 'Cancelar',
    save: 'Guardar',
    limitFor: (name: Value) => `Límite de ${name}`,
    newLimit: 'Nuevo límite',
    thatCategoryAlreadyHasA: 'Esa categoría ya tiene un límite: cámbialo en la lista.',
    enterAnAmountLike1: 'Escribe un monto como 1,500.00.',
    limitSaved: 'Límite guardado.',
  },
  en: {
    cantFindTheOneYou:
      'Can’t find the one you need? Choose “+ Create category…”. To rename or archive categories, go to Settings.',
    goToCategoriesInSettings: 'Go to Categories in Settings',
    limitForTheMonth: 'Monthly limit (',
    itsOnlyForTheLimit: (month: Value) =>
      `This is only for ${month}. The limit includes its subcategories.`,
    cancel: 'Cancel',
    save: 'Save',
    limitFor: (name: Value) => `Limit for ${name}`,
    newLimit: 'New limit',
    thatCategoryAlreadyHasA: 'That category already has a limit. Change it in the list.',
    enterAnAmountLike1: 'Enter an amount like 1,500.00.',
    limitSaved: 'Limit saved.',
  },
});

export interface BudgetDialogData {
  month: string;
  currency: string;
  /** Las que aún no tienen límite ese mes. */
  choices: readonly CategoryChoice[];
  /** Todas, para no crear una que ya existe. */
  categories: readonly Category[];
  /** Con cuál se empieza. */
  categoryId?: string;
  /** El que se cambia, y cómo se llama su categoría. */
  original?: { budget: Budget; name: string };
}

/** Poner o cambiar el límite de una categoría en un mes. La categoría se puede crear aquí mismo. */
@Component({
  selector: 'app-budget-dialog',
  imports: [
    CategoryField,
    Control,
    DialogFrame,
    ErrorMessage,
    Field,
    FormField,
    FormRoot,
    RouterLink,
    SubmitButton,
  ],
  template: `
    <app-dialog-frame [heading]="heading" [busy]="form.busy()">
      <form class="form" [formRoot]="form.fields">
        @if (!data.original) {
          <app-category-field
            [category]="form.fields.categoryId"
            [name]="form.fields.categoryName"
            [choices]="choices()"
          />
          <p class="hint">
            {{ t.cantFindTheOneYou }}
          </p>
          <a class="link" routerLink="/settings/categories">{{ t.goToCategoriesInSettings }}</a>
        }
        <app-field [label]="t.limitForTheMonth + data.currency + ')'">
          <input
            appControl
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
            [formField]="form.fields.limit"
          />
        </app-field>
        <p class="hint">{{ t.itsOnlyForTheLimit(month) }}</p>
        <app-error-message [error]="form.error()" />
        <div class="actions">
          <button
            type="button"
            class="btn"
            [attr.aria-disabled]="form.busy() || null"
            (click)="cancel()"
          >
            {{ t.cancel }}
          </button>
          <app-submit-button [label]="t.save" [busy]="form.busy()" [wait]="form.wait()" />
        </div>
      </form>
    </app-dialog-frame>
  `,
})
export class BudgetDialog {
  protected readonly t = TEXT;
  private readonly api = inject(Api);
  private readonly dialog = inject<DialogRef>(DialogRef);
  private readonly toaster = inject(Toaster);
  protected readonly data = inject<BudgetDialogData>(DIALOG_DATA);
  protected readonly month = inSentence(formatDate(this.data.month, 'month'));
  protected readonly heading = this.data.original
    ? TEXT.limitFor(this.data.original.name)
    : TEXT.newLimit;

  protected readonly choices = signal(this.data.choices);
  private readonly categories = signal(this.data.categories);

  protected readonly form = apiForm({
    initial: {
      categoryId:
        this.data.original?.budget.categoryId ??
        this.data.categoryId ??
        // Sin ninguna por elegir, se pide directamente el nombre de la nueva
        (this.data.choices.length > 0 ? '' : NEW_CATEGORY),
      categoryName: '',
      limit: amountText(this.data.original?.budget.limitAmount, this.data.currency),
    },
    rules: (path) => {
      categoryRules(path);
      validate(path.categoryName, ({ value, valueOf }) =>
        valueOf(path.categoryId) === NEW_CATEGORY && this.hasLimit(value())
          ? { kind: 'limited', message: TEXT.thatCategoryAlreadyHasA }
          : undefined,
      );
      // Cero vale: es no querer gastar nada ahí
      validate(path.limit, ({ value }) =>
        parseAmount(value()) === null
          ? { kind: 'amount', message: TEXT.enterAnAmountLike1 }
          : undefined,
      );
    },
    fieldOfCode: { CATEGORY_KIND_MISMATCH: 'categoryId', CATEGORY_NAME_TAKEN: 'categoryName' },
    send: async ({ categoryId: chosen, categoryName, limit }) => {
      const categoryId = chosen === NEW_CATEGORY ? await this.create(categoryName) : chosen;
      const body = { categoryId, month: this.data.month, limitAmount: parseAmount(limit) ?? 0 };
      await firstValueFrom(this.api.invoke(upsertBudget, { body }));
      this.toaster.show(TEXT.limitSaved);
      this.dialog.close();
    },
  });

  /** Una de las activas que no se ofrece es que ya lo tiene. Sin esto, escribir su nombre se lo cambiaría. */
  private hasLimit(text: string): boolean {
    const name = text.trim().toLowerCase();
    const known = this.categories().find(
      (one) =>
        one.kind === 'EXPENSE' && !one.parentId && !one.archived && one.name.toLowerCase() === name,
    );
    return !!known && !this.choices().some(({ id }) => id === known.id);
  }

  private async create(name: string): Promise<string> {
    const { id, name: label } = await categoryNamed(this.api, this.categories(), 'EXPENSE', name);
    // Queda elegida: si después falla el límite, al reintentar no se crea otra vez
    this.choices.update((all) =>
      all.some((one) => one.id === id) ? all : [...all, { id, label }],
    );
    this.form.model.update((value) => ({ ...value, categoryId: id, categoryName: '' }));
    return id;
  }

  protected cancel(): void {
    if (!this.form.busy()) {
      this.dialog.close();
    }
  }
}
