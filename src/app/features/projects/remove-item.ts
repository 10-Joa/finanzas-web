import { Dialog } from '@angular/cdk/dialog';
import { askToConfirm } from '../../shared/ui/confirm-dialog';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    deleteThisTask: '¿Eliminar este trabajo?',
    andItsBudgetAreRemoved: (name: Value) =>
      `«${name}» y su presupuesto salen del proyecto. Si tiene pagos no se puede: elimínalos antes.`,
    deleteIt: 'Eliminar',
  },
  en: {
    deleteThisTask: 'Delete this task?',
    andItsBudgetAreRemoved: (name: Value) =>
      `“${name}” and its budget will be removed from the project. If it has payments, delete those first.`,
    deleteIt: 'Delete',
  },
});

/** Se elimina desde su fila o al editarlo: la pregunta es la misma. */
export function askToRemoveItem(dialog: Dialog, name: string, run: () => Promise<unknown>): void {
  askToConfirm(dialog, {
    heading: TEXT.deleteThisTask,
    message: TEXT.andItsBudgetAreRemoved(name),
    action: TEXT.deleteIt,
    run,
  });
}
