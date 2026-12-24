import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F5. */
@Component({
  selector: 'app-installments-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Cuotas" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás tus compras en cuotas y lo que falta pagar."
    />
  `,
})
export class InstallmentsPage {}
