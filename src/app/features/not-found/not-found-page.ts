import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

@Component({
  selector: 'app-not-found-page',
  imports: [EmptyState, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Página no encontrada" />
    <app-empty-state
      heading="Esta dirección no existe"
      description="Puede que el enlace esté incompleto o que la página haya cambiado de lugar."
    >
      <a class="btn" routerLink="/summary">Ir al Resumen</a>
    </app-empty-state>
  `,
})
export class NotFoundPage {}
