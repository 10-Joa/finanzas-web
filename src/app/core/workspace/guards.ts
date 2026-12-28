import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ModuleName } from '../../shared/api/models';
import { MODULE_LABELS } from '../../shared/format/labels';
import { Toaster } from '../../shared/ui/toast';
import { ActiveWorkspace } from './active-workspace';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    thisSpaceDoesntUseTurn: (module: Value) =>
      `Este espacio no usa ${module}. Se activa en Ajustes.`,
  },
  en: {
    thisSpaceDoesntUseTurn: (module: Value) =>
      `This space doesn’t use ${module}. Turn it on in Settings.`,
  },
});

// Van en rutas HIJAS de la que lleva `sessionGuard`: las guardas de una misma ruta corren a la vez y aún no habría espacio

/** Sección que el espacio puede tener apagada. */
export function moduleGuard(module: ModuleName): CanActivateFn {
  return () => {
    if (inject(ActiveWorkspace).hasModule(module)) {
      return true;
    }
    inject(Toaster).show(TEXT.thisSpaceDoesntUseTurn(MODULE_LABELS[module]));
    return inject(Router).parseUrl('/summary');
  };
}

/** Páginas para registrar o editar: un visualizador solo consulta. */
export const editorGuard: CanActivateFn = () =>
  inject(ActiveWorkspace).canEdit() || inject(Router).parseUrl('/summary');

export const ownerGuard: CanActivateFn = () =>
  inject(ActiveWorkspace).isOwner() || inject(Router).parseUrl('/summary');

/** El marco con menú necesita un espacio. Quien no tiene ninguno crea el primero y sigue hacia donde iba. */
export const spaceGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  if (inject(ActiveWorkspace).all().length > 0) {
    return true;
  }
  const queryParams = ['/', '/summary', '/welcome/categories'].includes(state.url)
    ? {}
    : { returnUrl: state.url };
  return router.createUrlTree(['/welcome'], { queryParams });
};

/** Crear el primero es solo para quien no tiene ninguno. */
export const noSpaceGuard: CanActivateFn = () =>
  inject(ActiveWorkspace).all().length === 0 || inject(Router).parseUrl('/');
