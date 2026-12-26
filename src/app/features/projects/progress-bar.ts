import { Component, computed, input } from '@angular/core';

/** Cuánto se ha pagado del presupuesto. Se llena de verde; en rojo, si se pagó de más. */
@Component({
  selector: 'app-progress-bar',
  template: `<span [class.over]="percent() > 100" [style.inline-size.%]="filled()"></span>`,
  styles: `
    :host {
      display: block;
      overflow: hidden;
      block-size: 8px;
      margin-block: var(--space-1);
      border-radius: 4px;
      background: var(--color-track);
    }
    span {
      display: block;
      block-size: 100%;
      background: var(--color-primary);
    }
    .over {
      background: var(--color-level-high);
    }
  `,
})
export class ProgressBar {
  readonly percent = input.required<number>();
  protected readonly filled = computed(() => Math.min(100, Math.max(0, this.percent())));
}
