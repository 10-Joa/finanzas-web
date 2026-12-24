import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { ActiveWorkspace } from '../workspace/active-workspace';
import { API_URL, apiPath } from './api-url';
import { needsWorkspace } from './contract-routes';

/** Añade el espacio activo solo a las operaciones que lo piden en el contrato. */
export const workspaceInterceptor: HttpInterceptorFn = (req, next) => {
  const path = apiPath(req, inject(API_URL));
  const workspaceId = inject(ActiveWorkspace).id();
  if (path === null || !workspaceId || !needsWorkspace(req.method, path)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { 'X-Workspace-Id': workspaceId } }));
};
