import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TransactionEditor } from '../../core/transactions/transaction-editor';
import { PageHeader } from '../../shared/ui/page-header';

/** Registro rápido: el «+» del celular. */
@Component({
  selector: 'app-quick-entry-page',
  imports: [PageHeader, TransactionEditor],
  template: `
    <app-page-header heading="Nuevo movimiento" />
    <app-transaction-editor [compact]="true" (done)="leave()" />
  `,
  styles: `
    :host {
      display: block;
      max-inline-size: 40rem;
    }
  `,
})
export class QuickEntryPage {
  private readonly router = inject(Router);

  /** Al Resumen, donde se ve lo que se acaba de anotar. */
  protected leave(): void {
    void this.router.navigateByUrl('/summary');
  }
}
