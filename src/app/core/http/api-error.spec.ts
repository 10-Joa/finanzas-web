import { HttpErrorResponse } from '@angular/common/http';
import { expect, it } from 'vitest';
import { mayHaveArrived, toApiError } from './api-error';

it('un 504 sin explicación es un corte de red: lo inventa la app guardada en el equipo', async () => {
  const cut = await toApiError(new HttpErrorResponse({ status: 504, error: null }), 'r-1');
  expect(cut).toMatchObject({ status: 0, code: 'NETWORK_ERROR', supportCode: null });
  expect(mayHaveArrived(cut)).toBe(true);
});

it('si el 504 lo explica el servidor, se respeta', async () => {
  const error = { code: 'TIMEOUT', detail: 'Tardó demasiado.', requestId: 'r-2' };
  const slow = await toApiError(new HttpErrorResponse({ status: 504, error }), 'r-1');
  expect(slow).toMatchObject({ status: 504, code: 'TIMEOUT', supportCode: 'r-2' });
});
