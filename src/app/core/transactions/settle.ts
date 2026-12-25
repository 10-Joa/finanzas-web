import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../../shared/api/api';
import { RecurringRule, Transaction, TxType } from '../../shared/api/models';
import { openForm } from '../../shared/ui/dialog-frame';
import { Toaster } from '../../shared/ui/toast';
import { ApiError } from '../http/api-error';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { loadCatalog } from './catalog';

/** Cómo se dice que un pendiente ya ocurrió. */
export const SETTLED: Record<TxType, string> = {
  EXPENSE: 'pagado',
  INCOME: 'recibido',
  TRANSFER: 'hecho',
};

export interface SettleTarget {
  /** Un pendiente. Si hay `rule`, lo que saldría de ella: aún no existe en el servidor. */
  transaction: Transaction;
  rule?: RecurringRule;
}

/** Lo que invita a tocar la fila. Un fijo aún no llega: solo se toca si se adelantó. */
export function settleHint({ transaction, rule }: SettleTarget): string {
  const done = transaction.type === 'INCOME' ? 'recibiste' : 'pagaste';
  return rule ? `Toca si ya lo ${done}` : 'Toca para confirmar';
}

/** Confirmar que algo ya se pagó o se recibió, con el día y el monto de verdad. */
@Injectable({ providedIn: 'root' })
export class Settle {
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  /** Pidiendo los saldos: un segundo toque no abre otro. */
  readonly opening = signal(false);

  async open(target: SettleTarget): Promise<void> {
    if (this.opening()) {
      return;
    }
    this.opening.set(true);
    try {
      const [{ SettleDialog }, catalog] = await Promise.all([
        import('./settle-dialog'),
        loadCatalog(this.api, this.active),
      ]);
      openForm(this.dialog, SettleDialog, { ...target, catalog });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.opening.set(false);
    }
  }
}
