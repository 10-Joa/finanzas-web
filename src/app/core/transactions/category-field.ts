import { Component, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Control, Field } from '../../shared/ui/field';
import { CategoryChoice, NEW_CATEGORY } from './categories';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    category: 'Categoría',
    chooseACategory: 'Elige una categoría',
    createCategory: '+ Crear categoría…',
    newCategoryName: 'Nombre de la nueva categoría',
    eGGym: 'Ej.: Gym',
  },
  en: {
    category: 'Category',
    chooseACategory: 'Choose a category',
    createCategory: '+ Create category…',
    newCategoryName: 'New category name',
    eGGym: 'e.g., Gym',
  },
});

/** Elegir una categoría o crearla ahí mismo. Sin ninguna, pide directamente el nombre de la primera. */
@Component({
  selector: 'app-category-field',
  imports: [Control, Field, FormField],
  template: `
    @if (choices().length > 0) {
      <app-field [label]="t.category">
        <select appControl [formField]="category()">
          <option value="">{{ t.chooseACategory }}</option>
          @for (choice of choices(); track choice.id) {
            <option [value]="choice.id">{{ choice.label }}</option>
          }
          <option [value]="newCategory">{{ t.createCategory }}</option>
        </select>
      </app-field>
    }
    @if (category()().value() === newCategory) {
      <app-field [label]="t.newCategoryName">
        <input appControl autocomplete="off" [placeholder]="t.eGGym" [formField]="name()" />
      </app-field>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class CategoryField {
  protected readonly t = TEXT;
  readonly category = input.required<FieldTree<string>>();
  readonly name = input.required<FieldTree<string>>();
  readonly choices = input.required<readonly CategoryChoice[]>();
  protected readonly newCategory = NEW_CATEGORY;
}
