import { Component, computed, input } from '@angular/core';
import { GoalStatus } from '../../shared/api/models';
import { GOAL_STATUS } from './goal';

/** El estado de una meta, cada uno con su color. El texto lo dice igual. */
@Component({
  selector: 'app-goal-tag',
  template: `<span class="tag" [class]="status()">{{ label() }}</span>`,
  styles: `
    .IDEA,
    .CANCELLED {
      background: none;
      box-shadow: inset 0 0 0 1px var(--color-field-border);
      color: var(--color-text-muted);
    }
    .CANCELLED {
      text-decoration: line-through;
    }
    .PAUSED {
      background: var(--color-planned-soft);
      color: var(--color-planned);
    }
    .ACTIVE {
      background: var(--color-ongoing-soft);
      color: var(--color-ongoing);
    }
  `,
})
export class GoalTag {
  readonly status = input.required<GoalStatus>();
  protected readonly label = computed(() => GOAL_STATUS[this.status()]);
}
