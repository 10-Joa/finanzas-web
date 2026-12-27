import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '../../shared/ui/page-header';
import { DeleteAccountForm } from './delete-account-form';

@Component({
  selector: 'app-delete-account-page',
  imports: [DeleteAccountForm, PageHeader, RouterLink],
  template: `
    <app-page-header heading="Eliminar mi cuenta">
      <a class="link" routerLink="/settings">Volver a Ajustes</a>
    </app-page-header>
    <app-delete-account-form />
  `,
  styles: `
    :host {
      display: block;
      max-inline-size: 44rem;
    }
  `,
})
export class DeleteAccountPage {}
