import { Component } from '@angular/core';
import { NewTransactionButton } from '../../core/transactions/new-transaction-button';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F4B. */
@Component({
  selector: 'app-week-page',
  imports: [EmptyState, NewTransactionButton, PageHeader],
  template: `
    <app-page-header heading="Semana">
      <app-new-transaction-button />
    </app-page-header>
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás tus movimientos día por día."
    />
  `,
})
export class WeekPage {}
