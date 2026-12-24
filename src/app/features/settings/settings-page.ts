import { Component } from '@angular/core';

import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

/** Provisional: se construye en F2. */
@Component({
  selector: 'app-settings-page',
  imports: [EmptyState, PageHeader],
  template: `
    <app-page-header heading="Ajustes" />
    <app-empty-state
      heading="Estamos construyendo esta sección"
      description="Aquí podrás configurar tu espacio y sus miembros."
    />
  `,
})
export class SettingsPage {}
