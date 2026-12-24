import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F7. */
@Component({
  selector: 'app-goals-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Metas de ahorro" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás tus metas y cuánto llevas ahorrado."
    />
  `,
})
export class GoalsPage {}
