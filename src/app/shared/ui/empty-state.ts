import { Component, input } from '@angular/core';

/** Sección sin datos: qué es y, dentro, el botón que invita a empezar. */
@Component({
  selector: 'app-empty-state',
  host: { class: 'card' },
  template: `
    <h2>{{ heading() }}</h2>
    <p>{{ description() }}</p>
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin-block-end: var(--space-3);
      color: var(--color-text-muted);
    }
    p:last-child {
      margin-block-end: 0;
    }
  `,
})
export class EmptyState {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
