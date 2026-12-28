import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TransactionEditor } from '../../core/transactions/transaction-editor';
import { PageHeader } from '../../shared/ui/page-header';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    newTransaction: 'Nuevo movimiento',
  },
  en: {
    newTransaction: 'New transaction',
  },
});

/** Registro rápido: el «+» del celular. */
@Component({
  selector: 'app-quick-entry-page',
  imports: [PageHeader, TransactionEditor],
  template: `
    <app-page-header [heading]="t.newTransaction" />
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
  protected readonly t = TEXT;
  private readonly router = inject(Router);

  /** Al Resumen, donde se ve lo que se acaba de anotar. */
  protected leave(): void {
    void this.router.navigateByUrl('/summary');
  }
}
