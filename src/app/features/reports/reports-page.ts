import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F8. */
@Component({
  selector: 'app-reports-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Reportes" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás cómo cambian tus gastos y tu ahorro."
    />
  `,
})
export class ReportsPage {}
