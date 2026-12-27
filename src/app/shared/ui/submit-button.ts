import { Component, computed, input } from '@angular/core';

/** Botón que envía el formulario. Dice cuándo está trabajando y cuánto hay que esperar. */
@Component({
  selector: 'app-submit-button',
  template: `
    <button
      type="submit"
      class="btn"
      [class.btn-primary]="!secondary() && !danger()"
      [class.btn-danger]="danger()"
      [attr.aria-disabled]="blocked() || null"
    >
      {{ text() }}
    </button>
  `,
  styles: `
    :host {
      display: grid;
    }
  `,
})
export class SubmitButton {
  readonly label = input.required<string>();
  readonly secondary = input(false);
  /** Borra algo que no se puede recuperar. */
  readonly danger = input(false);
  readonly busy = input(false);
  /** Segundos que faltan para poder volver a intentarlo. */
  readonly wait = input(0);
  // `aria-disabled` y no `disabled`: así no se pierde el foco. El formulario ya ignora los envíos repetidos
  protected readonly blocked = computed(() => this.busy() || this.wait() > 0);
  protected readonly text = computed(() => {
    if (this.wait() > 0) {
      return `Espera ${Math.floor(this.wait() / 60)}:${String(this.wait() % 60).padStart(2, '0')}`;
    }
    return this.busy() ? 'Un momento…' : this.label();
  });
}
