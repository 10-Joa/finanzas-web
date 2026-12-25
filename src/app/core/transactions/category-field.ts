import { Component, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { Control, Field } from '../../shared/ui/field';
import { CategoryChoice, NEW_CATEGORY } from './categories';

/** Elegir una categoría o crearla ahí mismo. Sin ninguna, pide directamente el nombre de la primera. */
@Component({
  selector: 'app-category-field',
  imports: [Control, Field, FormField],
  template: `
    @if (choices().length > 0) {
      <app-field label="Categoría">
        <select appControl [formField]="category()">
          <option value="">Elige una categoría</option>
          @for (choice of choices(); track choice.id) {
            <option [value]="choice.id">{{ choice.label }}</option>
          }
          <option [value]="newCategory">+ Crear categoría…</option>
        </select>
      </app-field>
    }
    @if (category()().value() === newCategory) {
      <app-field label="Nombre de la nueva categoría">
        <input appControl autocomplete="off" placeholder="Ej.: Gym" [formField]="name()" />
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
  readonly category = input.required<FieldTree<string>>();
  readonly name = input.required<FieldTree<string>>();
  readonly choices = input.required<readonly CategoryChoice[]>();
  protected readonly newCategory = NEW_CATEGORY;
}
