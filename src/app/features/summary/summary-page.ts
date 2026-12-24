import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkspace } from '../../core/workspace/active-workspace';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F4. */
@Component({
  selector: 'app-summary-page',
  imports: [EmptyState, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Resumen">
      @if (workspace.canEdit()) {
        <a class="btn btn-primary from-tablet" routerLink="/transactions/new">+ Nuevo movimiento</a>
      }
    </app-page-header>
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás tus ingresos, tus egresos y el balance del mes."
    />
  `,
})
export class SummaryPage {
  protected readonly workspace = inject(ActiveWorkspace);
}
