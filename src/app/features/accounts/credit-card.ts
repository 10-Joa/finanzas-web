import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../shared/format/money';
import { AccountRow } from '../../core/accounts/overview';

/** Una tarjeta de crédito: deuda, límite, fechas y cuánto del límite está usado. */
@Component({
  selector: 'app-credit-card',
  imports: [MoneyPipe, RouterLink],
  template: `
    <header>
      <strong>{{ card().name }}</strong>
      <div class="buttons">
        @if (card().paymentUrl; as url) {
          <a
            class="btn"
            target="_blank"
            rel="noopener noreferrer"
            [href]="url"
            [attr.aria-label]="'Abrir banco de ' + card().name + ' (otra pestaña)'"
            >Abrir banco</a
          >
        }
        @if (editable()) {
          <button
            type="button"
            class="btn btn-primary"
            [attr.aria-label]="'Pagar ' + card().name"
            [disabled]="card().debt <= 0"
            [title]="card().debt > 0 ? '' : 'No debes nada en esta tarjeta.'"
            (click)="pay.emit()"
          >
            Pagar
          </button>
          <button
            type="button"
            class="btn"
            [attr.aria-label]="'Compra con ' + card().name"
            (click)="purchase.emit()"
          >
            + Compra
          </button>
        }
        <button
          type="button"
          class="btn"
          [attr.aria-label]="'Estado de cuenta de ' + card().name"
          (click)="statement.emit()"
        >
          Estado de cuenta
        </button>
        <a
          class="btn"
          [routerLink]="['/accounts', card().id]"
          [attr.aria-label]="'Movimientos de ' + card().name"
          >Movimientos</a
        >
        @if (editable()) {
          <button
            type="button"
            class="btn"
            [attr.aria-label]="'Editar ' + card().name"
            (click)="edit.emit()"
          >
            Editar
          </button>
        }
      </div>
    </header>
    <dl>
      <div>
        <dt>{{ card().balance > 0 ? 'Saldo a favor' : 'Deuda' }}</dt>
        <dd>{{ (card().balance > 0 ? card().balance : card().debt) | money: card().currency }}</dd>
      </div>
      <div>
        <dt>Límite</dt>
        <dd>{{ card().creditLimit | money: card().currency }}</dd>
      </div>
      <div>
        <dt>Corte / pago</dt>
        <dd>{{ days() }}</dd>
      </div>
    </dl>
    @if (card().used !== undefined) {
      <div
        class="track"
        role="img"
        [attr.aria-label]="'Usaste el ' + card().used + ' % del límite'"
      >
        <div [class.over]="card().used! > 100" [style.inline-size.%]="card().used"></div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    header,
    .buttons {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    header {
      justify-content: space-between;
    }
    header > :first-child {
      min-inline-size: 0;
      color: var(--color-text);
      font-size: var(--text-h2);
      font-weight: 700;
      text-align: start;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      margin: var(--space-2) 0 0;
    }
    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
      font-weight: 700;
    }
    .track {
      block-size: 8px;
      margin-block-start: var(--space-3);
      overflow: hidden;
      border-radius: 4px;
      background: var(--color-track);
    }
    .track > div {
      max-inline-size: 100%;
      block-size: 100%;
      border-radius: inherit;
      background: var(--color-primary);
    }
    .track > .over {
      background: var(--color-expense);
    }
  `,
})
export class CreditCard {
  readonly card = input.required<AccountRow>();
  readonly editable = input(false);
  readonly edit = output();
  readonly statement = output();
  readonly pay = output();
  readonly purchase = output();
  protected readonly days = computed(() => {
    const { closingDay, dueDay } = this.card();
    const day = (value?: number) => (value ? `día ${value}` : '—');
    return closingDay || dueDay ? `${day(closingDay)} / ${day(dueDay)}` : '—';
  });
}
