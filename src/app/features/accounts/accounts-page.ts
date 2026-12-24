import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F3. */
@Component({
  selector: 'app-accounts-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Cuentas" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás los saldos de tus cuentas y la deuda de tus tarjetas."
    />
  `,
})
export class AccountsPage {}
