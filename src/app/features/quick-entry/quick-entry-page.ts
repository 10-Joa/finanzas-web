import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F4. */
@Component({
  selector: 'app-quick-entry-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Nuevo movimiento" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí anotarás un gasto, un ingreso o una transferencia."
    />
  `,
})
export class QuickEntryPage {}
