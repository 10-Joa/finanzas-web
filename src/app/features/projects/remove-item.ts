import { Dialog } from '@angular/cdk/dialog';
import { askToConfirm } from '../../shared/ui/confirm-dialog';

/** Se elimina desde su fila o al editarlo: la pregunta es la misma. */
export function askToRemoveItem(dialog: Dialog, name: string, run: () => Promise<unknown>): void {
  askToConfirm(dialog, {
    heading: '¿Eliminar este trabajo?',
    message: `«${name}» y su presupuesto salen del proyecto. Si tiene pagos no se puede: elimínalos antes.`,
    action: 'Eliminar',
    run,
  });
}
