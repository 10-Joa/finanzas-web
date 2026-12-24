import { Dialog } from '@angular/cdk/dialog';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { deleteTransaction, restoreTransaction } from '../../shared/api/functions';
import { Transaction, TxType } from '../../shared/api/models';
import { LOADING_DIALOG } from '../../shared/ui/dialog-frame';
import { Toaster } from '../../shared/ui/toast';
import { ApiError } from '../http/api-error';

/** Con qué se abre el formulario. */
export interface TransactionStart {
  /** El que se edita. Sin él se registra uno nuevo. */
  original?: Transaction;
  /** Título propio, como «Pagar Visa». El tipo queda fijo. */
  heading?: string;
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
  private readonly changes = new Subject<void>();

  async open(start: TransactionStart = {}): Promise<void> {
    const { TransactionDialog } = await import('./transaction-dialog');
    this.dialog.open(TransactionDialog, { ...LOADING_DIALOG, data: start });
  }

  /** Se registró, cambió o borró algún movimiento. */
  notify(): void {
    this.changes.next();
  }

  /** Para que una página vuelva a pedir sus datos. Se llama en su constructor. */
  onChange(reload: () => void): void {
    this.changes.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(reload);
  }

  async remove({ id }: Transaction): Promise<void> {
    await firstValueFrom(this.api.invoke(deleteTransaction, { transactionId: id }));
    this.toaster.show('Movimiento eliminado.', {
      label: 'Deshacer',
      run: () => void this.restore(id),
    });
    this.notify();
  }

  private async restore(transactionId: string): Promise<void> {
    try {
      await firstValueFrom(this.api.invoke(restoreTransaction, { transactionId }));
      this.toaster.show('Movimiento recuperado.');
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // El formulario ya se cerró: el aviso es el único sitio donde decirlo
      this.toaster.show(`No se pudo recuperar. ${error.message}`);
    }
    this.notify();
  }
}
