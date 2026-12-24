import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F4. */
@Component({
  selector: 'app-week-page',
  imports: [EmptyState, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Semana">
      @if (workspace.canEdit()) {
        <a class="btn btn-primary from-tablet" routerLink="/transactions/new">+ Nuevo movimiento</a>
      }
    </app-page-header>
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás tus movimientos día por día."
    />
  `,
})
export class WeekPage {
  protected readonly workspace = inject(ActiveWorkspace);
}
