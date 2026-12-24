import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ModuleName } from '../../shared/api/models';
import { MODULE_LABELS } from '../../shared/format/labels';
import { Toaster } from '../../shared/ui/toast';
import { ActiveWorkspace } from './active-workspace';

// Van en rutas HIJAS de la que lleva `sessionGuard`: las guardas de una misma ruta corren a la vez y aún no habría espacio

/** Sección que el espacio puede tener apagada. */
export function moduleGuard(module: ModuleName): CanActivateFn {
  return () => {
    if (inject(ActiveWorkspace).hasModule(module)) {
      return true;
    }
    inject(Toaster).show(`Este espacio no usa ${MODULE_LABELS[module]}. Se activa en Ajustes.`);
    return inject(Router).parseUrl('/summary');
  };
}

/** Páginas para registrar o editar: un visualizador solo consulta. */
export const editorGuard: CanActivateFn = () =>
  inject(ActiveWorkspace).canEdit() || inject(Router).parseUrl('/summary');

export const ownerGuard: CanActivateFn = () =>
  inject(ActiveWorkspace).isOwner() || inject(Router).parseUrl('/summary');
