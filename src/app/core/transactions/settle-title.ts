import { Component, computed, inject, input } from '@angular/core';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Described } from './describe';
import { Settle, SettleTarget, settleHint } from './settle';

/** El nombre de algo por confirmar: se toca y se confirma dentro. Quien solo consulta ve solo el nombre. */
@Component({
  selector: 'app-settle-title',
  template: `
    @if (active.canEdit()) {
      <button
        type="button"
        class="link"
        [attr.aria-disabled]="settle.opening() || null"
        (click)="settle.open(row())"
      >
        <span class="title">{{ row().title }}</span>
        <span class="tag">{{ hint() }}</span>
      </button>
    } @else {
      <p>{{ row().title }}</p>
    }
  `,
  styles: `
    button {
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-1);
      text-align: start;
    }
    .title {
      color: var(--color-text);
    }
  `,
})
export class SettleTitle {
  protected readonly active = inject(ActiveWorkspace);
  protected readonly settle = inject(Settle);
  readonly row = input.required<Described & SettleTarget>();
  protected readonly hint = computed(() => settleHint(this.row()));
}
