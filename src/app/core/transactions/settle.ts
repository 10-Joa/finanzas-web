import { Dialog } from '@angular/cdk/dialog';
import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../../shared/api/api';
import { RecurringRule, Transaction, TxType } from '../../shared/api/models';
import { openForm } from '../../shared/ui/dialog-frame';
import { Toaster } from '../../shared/ui/toast';
import { ApiError } from '../http/api-error';
import { NewVersion } from '../layout/new-version';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { loadCatalog } from './catalog';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    paid: 'pagado',
    received: 'recibido',
    done: 'hecho',
    tapIfPaid: 'Toca si ya lo pagaste',
    tapIfReceived: 'Toca si ya lo recibiste',
    tapToConfirm: 'Toca para confirmar',
  },
  en: {
    paid: 'paid',
    received: 'received',
    done: 'done',
    tapIfPaid: 'Tap if you’ve already paid it',
    tapIfReceived: 'Tap if you’ve already received it',
    tapToConfirm: 'Tap to confirm',
  },
});

/** Cómo se dice que un pendiente ya ocurrió. */
export const SETTLED: Record<TxType, string> = {
  EXPENSE: TEXT.paid,
  INCOME: TEXT.received,
  TRANSFER: TEXT.done,
};

export interface SettleTarget {
  /** Un pendiente. Si hay `rule`, lo que saldría de ella: aún no existe en el servidor. */
  transaction: Transaction;
  rule?: RecurringRule;
}

/** Lo que invita a tocar la fila. Un fijo aún no llega: solo se toca si se adelantó. */
export function settleHint({ transaction, rule }: SettleTarget): string {
  if (!rule) {
    return TEXT.tapToConfirm;
  }
  return transaction.type === 'INCOME' ? TEXT.tapIfReceived : TEXT.tapIfPaid;
}

/** Confirmar que algo ya se pagó o se recibió, con el día y el monto de verdad. */
@Injectable({ providedIn: 'root' })
export class Settle {
  private readonly api = inject(Api);
  private readonly active = inject(ActiveWorkspace);
  private readonly dialog = inject(Dialog);
  private readonly toaster = inject(Toaster);
  /** Pidiendo los saldos: un segundo toque no abre otro. */
  private readonly version = inject(NewVersion);
  readonly opening = signal(false);

  async open(target: SettleTarget): Promise<void> {
    if (this.opening()) {
      return;
    }
    this.opening.set(true);
    try {
      const [loaded, catalog] = await Promise.all([
        this.version.load(() => import('./settle-dialog')),
        loadCatalog(this.api, this.active),
      ]);
      if (loaded) {
        openForm(this.dialog, loaded.SettleDialog, { ...target, catalog });
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.toaster.show(error.message);
    } finally {
      this.opening.set(false);
    }
  }
}
