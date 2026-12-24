import { Component, inject, input, output, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../shared/api/api';
import { EmptyState } from '../../shared/ui/empty-state';
import { LoadState } from '../../shared/ui/load-state';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { loadCatalog } from './catalog';
import { TransactionForm } from './transaction-form';
import { TransactionStart } from './transactions';

/** Pide las cuentas, las categorías y lo demás, y muestra el formulario. Igual en el diálogo y en la página. */
@Component({
  selector: 'app-transaction-editor',
  imports: [EmptyState, LoadState, RouterLink, TransactionForm],
  template: `
    <app-load-state [of]="catalog" />
    @if (catalog.hasValue()) {
      @if (hasAccounts()) {
        <app-transaction-form
          [start]="start()"
          [catalog]="catalog.value()"
          [compact]="compact()"
          (working)="working.emit($event)"
          (done)="done.emit()"
        />
      } @else {
        <app-empty-state
          heading="Primero crea una cuenta"
          description="Cada movimiento sale de una cuenta o entra en ella: tu efectivo, tu banco o una tarjeta."
        >
          <a class="btn btn-primary" routerLink="/accounts">Ir a Cuentas</a>
        </app-empty-state>
      }
    }
  `,
})
export class TransactionEditor {
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  readonly start = input<TransactionStart>({});
  /** En el celular: las categorías a la vista, para elegir con un toque. */
  readonly compact = input(false);
  readonly working = output<boolean>();
  readonly done = output();
  protected readonly catalog = resource({ loader: () => loadCatalog(this.api, this.active) });

  protected hasAccounts(): boolean {
    return (
      this.start().original !== undefined ||
      (this.catalog.hasValue() && this.catalog.value().accounts.some(({ archived }) => !archived))
    );
  }
}
