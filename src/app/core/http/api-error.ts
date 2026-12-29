import { DisplayableError } from '../../shared/ui/error-message';
import { HttpErrorResponse } from '@angular/common/http';
import { Problem } from '../../shared/api/models';
import { texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    weCouldntReachTheServer:
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    somethingWentWrongOnThe: 'Algo falló en el servidor. Inténtalo de nuevo en un momento.',
  },
  en: {
    weCouldntReachTheServer: 'We couldn’t connect. Check your internet connection and try again.',
    somethingWentWrongOnThe: 'Something went wrong on our end. Try again in a moment.',
  },
});

export interface FieldError {
  field: string;
  message: string;
}

/** Código propio del frontend: no hubo respuesta del servidor. */
export const NETWORK_ERROR = 'NETWORK_ERROR';
/** Código propio del frontend: respondió algo que no es el API (por ejemplo, el proxy). */
export const UNKNOWN_ERROR = 'UNKNOWN_ERROR';

/** 503 del servidor: está ocupado y dice cuándo volver a intentar. */
const SERVICE_BUSY = 'SERVICE_BUSY';

/** Único error que ven las pantallas. `message` ya se puede mostrar a la persona. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    message: string,
    /** 0 si no hubo respuesta. */
    readonly status: number,
    /** Código estable del catálogo: es lo que se compara, nunca el mensaje. */
    readonly code: string,
    readonly requestId: string | null = null,
    readonly fieldErrors: readonly FieldError[] = [],
    /** Segundos que pide esperar un 429. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
  }

  /** Lo que la persona puede dictar al soporte. Sin respuesta no hay nada que buscar en los logs. */
  get supportCode(): string | null {
    return this.status === 0 ? null : this.requestId;
  }

  messageFor(field: string): string | null {
    return this.fieldErrors.find((error) => error.field === field)?.message ?? null;
  }
}

export function networkError(): ApiError {
  return new ApiError(TEXT.weCouldntReachTheServer, 0, NETWORK_ERROR);
}

/** Traduce la respuesta fallida. Es asíncrona porque una descarga (`blob`) trae el error dentro del archivo. */
export async function toApiError(
  response: HttpErrorResponse,
  sentRequestId: string | null,
): Promise<ApiError> {
  if (response.status === 0) {
    return networkError();
  }
  const problem = await readProblem(response.error);
  if (response.status === 504 && !problem) {
    // No contestó el servidor: es la app guardada en el equipo, o un intermediario, diciendo que no se llega a él
    return networkError();
  }
  const requestId =
    problem?.requestId ?? response.headers.get('X-Request-Id') ?? sentRequestId ?? null;
  // En un 500 el detalle del servidor ya repite el código de soporte: aquí se muestra aparte
  const explained = response.status < 500 || problem?.code === SERVICE_BUSY;
  const message = explained && problem?.detail ? problem.detail : TEXT.somethingWentWrongOnThe;
  return new ApiError(
    message,
    response.status,
    problem?.code ?? UNKNOWN_ERROR,
    requestId,
    fieldErrors(problem),
    seconds(response.headers.get('Retry-After')),
  );
}

async function readProblem(body: unknown): Promise<Problem | null> {
  const content = body instanceof Blob ? await body.text() : body;
  if (typeof content !== 'string') {
    return isProblem(content) ? content : null;
  }
  try {
    const parsed: unknown = JSON.parse(content);
    return isProblem(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isProblem(value: unknown): value is Problem {
  return typeof value === 'object' && value !== null && 'code' in value;
}

function fieldErrors(problem: Problem | null): FieldError[] {
  return (problem?.errors ?? []).flatMap((error) => {
    const { field, message } = error as Partial<FieldError>;
    return typeof field === 'string' && typeof message === 'string' ? [{ field, message }] : [];
  });
}

function seconds(value: string | null): number | null {
  return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}

/** No se sabe si el servidor llegó a hacerlo: se cortó la red, o respondió el proxy y no el API. */
export function mayHaveArrived(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 0 || (error.status >= 502 && error.code !== SERVICE_BUSY))
  );
}

/** El código de soporte solo ayuda si falló el servidor; en «contraseña incorrecta» sería ruido. */
export function displayable(error: ApiError): DisplayableError {
  return error.status >= 500 ? error : { message: error.message };
}
