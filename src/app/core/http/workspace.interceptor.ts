import { HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { Workspaces } from '../workspace/workspaces';
import { ApiError } from './api-error';
import { API_URL, apiPath } from './api-url';
import { needsWorkspace } from './contract-routes';

/** Alguien quitó a la persona del espacio, o le cambió el rol, mientras lo tenía abierto. */
const OUTDATED = ['NOT_A_MEMBER', 'ROLE_INSUFFICIENT'];

/** Para pedir algo de un espacio que no es el activo. */
export const FOR_WORKSPACE = new HttpContextToken<string | null>(() => null);

/** Añade el espacio activo solo a las operaciones que lo piden en el contrato. */
export const workspaceInterceptor: HttpInterceptorFn = (req, next) => {
  const path = apiPath(req, inject(API_URL));
  const active = inject(ActiveWorkspace);
  const injector = inject(Injector);
  const workspaceId = req.context.get(FOR_WORKSPACE) ?? active.id();
  if (path === null || !workspaceId) {
    return next(req);
  }
  const needed = needsWorkspace(req.method, path);
  if (!needed && !path.startsWith(`/workspaces/${workspaceId}`)) {
    return next(req);
  }
  return next(needed ? req.clone({ setHeaders: { 'X-Workspace-Id': workspaceId } }) : req).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof ApiError &&
        OUTDATED.includes(error.code) &&
        active.id() === workspaceId
      ) {
        void injector.get(Workspaces).refresh();
      }
      return throwError(() => error);
    }),
  );
};
