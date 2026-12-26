import { Component, computed, input } from '@angular/core';
import { ProjectStatus } from '../../shared/api/models';
import { PROJECT_STATUS } from './project';

/** El estado de un proyecto, cada uno con su color. El texto lo dice igual. */
@Component({
  selector: 'app-status-tag',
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
    .PLANNED {
      background: var(--color-planned-soft);
      color: var(--color-planned);
    }
    .IN_PROGRESS {
      background: var(--color-ongoing-soft);
      color: var(--color-ongoing);
    }
  `,
})
export class StatusTag {
  readonly status = input.required<ProjectStatus>();
  protected readonly label = computed(() => PROJECT_STATUS[this.status()]);
}
