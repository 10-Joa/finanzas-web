import { Dialog } from '@angular/cdk/dialog';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { deleteTransaction, restoreTransaction } from '../../shared/api/functions';
import { Transaction, TxType } from '../../shared/api/models';
import { formatDate } from '../../shared/format/dates';
import { TX_TYPE_LABELS } from '../../shared/format/labels';
import { formatMoney } from '../../shared/format/money';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { LOADING_DIALOG } from '../../shared/ui/dialog-frame';
import { Toaster } from '../../shared/ui/toast';
import { ApiError, mayHaveArrived } from '../http/api-error';
import { NewVersion } from '../layout/new-version';
import { CardRole } from './cards';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    moveMoney: 'Mover dinero',
    quoted: (note: Value) => `«${note}»`,
    cardPayment: 'Pago de tarjeta',
    deleteThisTransaction: '¿Eliminar este movimiento?',
    onItWillStopCounting: (what: Value, amount: Value, date: Value) =>
      `${what}, ${amount}, del ${date}. Dejará de contar en tus saldos.`,
    deleteIt: 'Eliminar',
    transactionDeleted: 'Movimiento eliminado.',
    undo: 'Deshacer',
    transactionRestored: 'Movimiento recuperado.',
    itCouldntBeRestored: (message: Value) => `No se pudo recuperar. ${message}`,
  },
  en: {
    moveMoney: 'Move money',
    quoted: (note: Value) => `“${note}”`,
    cardPayment: 'Card payment',
    deleteThisTransaction: 'Delete this transaction?',
    onItWillStopCounting: (what: Value, amount: Value, date: Value) =>
      `${what}, ${amount}, on ${date}. It will no longer count toward your balances.`,
    deleteIt: 'Delete',
    transactionDeleted: 'Transaction deleted.',
    undo: 'Undo',
    transactionRestored: 'Transaction restored.',
    itCouldntBeRestored: (message: Value) => `We couldn’t restore it. ${message}`,
  },
});

/** Con qué se abre el formulario. */
export interface TransactionStart {
  /** El que se edita. Sin él se registra uno nuevo. */
  original?: Transaction;
  /** Se edita una compra con tarjeta o el pago de una: así se llama, y el tipo queda fijo. */
  card?: CardRole;
  /** Título propio, como «Pagar Visa». El tipo queda fijo. */
  heading?: string;
  /** Con título propio, decir igual qué hace ese tipo. */
  explains?: boolean;
  type?: TxType;
  accountId?: string;
  toAccountId?: string;
  /** Lo que se propone que llegue a `toAccountId`, en su moneda. */
  arrives?: number;
}

/** Abrir el formulario, eliminar con «Deshacer» y avisar a las páginas de que algo cambió. */
@Injectable({ providedIn: 'root' })
export class Transactions {
  private readonly api = inject(Api);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  private readonly version = inject(NewVersion);
  private opening = false;
  private readonly changes = new Subject<void>();

  async open(start: TransactionStart = {}): Promise<void> {
    // Dos toques seguidos mientras se descarga abrirían dos
    if (this.opening) {
      return;
    }
    this.opening = true;
    try {
      const loaded = await this.version.load(() => import('./transaction-dialog'));
      if (loaded) {
        this.dialog.open(loaded.TransactionDialog, { ...LOADING_DIALOG, data: start });
      }
    } finally {
      this.opening = false;
    }
  }

  /** Pasar dinero de una cuenta propia a otra: sacar del cajero, ahorrar. `from`: de cuál sale. */
  moveMoney(from?: string): void {
    void this.open({ heading: TEXT.moveMoney, type: 'TRANSFER', accountId: from, explains: true });
  }

  /** Se registró, cambió o borró algún movimiento. */
  notify(): void {
    this.changes.next();
  }

  /**
   * Para crear algo. Si se corta la red no se sabe si llegó: la página de atrás se pone al día, y así se ve si ya está antes
   * de cerrar el formulario y repetirlo.
   */
  async creating<T>(send: Promise<T>): Promise<T> {
    try {
      return await send;
    } catch (error) {
      if (mayHaveArrived(error)) {
        this.notify();
      }
      throw error;
    }
  }

  /** Para que una página vuelva a pedir sus datos. Se llama en su constructor. */
  onChange(reload: () => void): void {
    this.changes.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(reload);
  }

  /** Pregunta antes de eliminar. `done`: después de hacerlo. */
  askToRemove(transaction: Transaction, done?: () => void, card?: CardRole): void {
    const { note, amount, currency, date, type } = transaction;
    const what = note
      ? TEXT.quoted(note)
      : card === 'payment'
        ? TEXT.cardPayment
        : TX_TYPE_LABELS[type];
    askToConfirm(this.dialog, {
      heading: TEXT.deleteThisTransaction,
      message: TEXT.onItWillStopCounting(what, formatMoney(amount, currency), formatDate(date)),
      action: TEXT.deleteIt,
      run: async () => {
        await this.remove(transaction);
        done?.();
      },
    });
  }

  private async remove({ id }: Transaction): Promise<void> {
    await firstValueFrom(this.api.invoke(deleteTransaction, { transactionId: id }));
    this.toaster.show(TEXT.transactionDeleted, {
      label: TEXT.undo,
      run: () => void this.restore(id),
    });
    this.notify();
  }

  private async restore(transactionId: string): Promise<void> {
    try {
      await firstValueFrom(this.api.invoke(restoreTransaction, { transactionId }));
      this.toaster.show(TEXT.transactionRestored);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // El formulario ya se cerró: el aviso es el único sitio donde decirlo
      this.toaster.show(TEXT.itCouldntBeRestored(error.message));
    }
    this.notify();
  }
}
