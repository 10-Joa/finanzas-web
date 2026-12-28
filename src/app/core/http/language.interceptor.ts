import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { LANGUAGE } from '../../shared/i18n/language';
import { API_URL, apiPath } from './api-url';

/** Los errores del servidor llegan en el idioma en que está la app, que puede no ser el primero del navegador. */
export const languageInterceptor: HttpInterceptorFn = (req, next) =>
  next(
    apiPath(req, inject(API_URL)) === null
      ? req
      : req.clone({ setHeaders: { 'Accept-Language': LANGUAGE } }),
  );
