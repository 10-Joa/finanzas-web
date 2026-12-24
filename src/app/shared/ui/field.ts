import { Component, Directive, computed, contentChild, inject, input } from '@angular/core';
import { FormField } from '@angular/forms/signals';

let nextId = 0;

/**
 * Etiqueta, control y su error. Dentro va el control nativo:
 * `<app-field label="Correo"><input appControl type="email" [formField]="form.fields.email" /></app-field>`
 */
@Component({
  selector: 'app-field',
  template: `
    <label [for]="id">{{ label() }}</label>
    <ng-content />
    <p [id]="messageId" aria-live="polite">{{ error() }}</p>
  `,
  styles: `
    :host {
      display: block;
    }
    label {
      display: block;
      margin-block-end: var(--space-1);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    p {
      color: var(--color-danger);
      font-size: var(--text-sm);
    }
    p:not(:empty) {
      margin-block-start: var(--space-1);
    }
  `,
})
export class Field {
  readonly label = input.required<string>();
  readonly id = `field-${++nextId}`;
  readonly messageId = `${this.id}-message`;
  private readonly control = contentChild.required(FormField);

  /** Se avisa al salir del campo, no mientras se escribe, y nunca por un campo que aún no se tocó. */
  readonly error = computed(() => {
    const state = this.control().state();
    return state.touched() && state.dirty() ? (state.errors().at(0)?.message ?? '') : '';
  });
}

/** Une el control con la etiqueta y el error de su `<app-field>`. */
@Directive({
  selector: '[appControl]',
  host: {
    class: 'control',
    '[id]': 'field.id',
    '[attr.aria-invalid]': 'field.error() ? true : null',
    '[attr.aria-describedby]': 'field.error() ? field.messageId : null',
  },
})
export class Control {
  protected readonly field = inject(Field);
}
