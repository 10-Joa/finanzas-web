import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F6. */
@Component({
  selector: 'app-projects-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Proyectos" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí verás tus proyectos, con sus trabajos y pagos."
    />
  `,
})
export class ProjectsPage {}
