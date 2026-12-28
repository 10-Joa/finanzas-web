import { DestroyRef, Signal, WritableSignal, computed, inject, signal } from '@angular/core';
import { FieldTree, SchemaFn, ValidationError, form } from '@angular/forms/signals';
import { DisplayableError } from '../../shared/ui/error-message';
import { ApiError, displayable } from '../http/api-error';

type FieldName<T> = Extract<keyof T, string>;

export interface ApiFormOptions<T> {
  initial: T;
  rules: SchemaFn<T>;
  send: (value: T) => Promise<unknown>;
  /** Errores del catálogo que son culpa de un campo: `{ AUTH_EMAIL_TAKEN: 'email' }`. */
  fieldOfCode?: Record<string, FieldName<T>>;
}

export interface ApiForm<T> {
  readonly model: WritableSignal<T>;
  readonly fields: FieldTree<T>;
  /** Fallo que no es de un campo. Va en `<app-error-message>`. */
  readonly error: Signal<DisplayableError | null>;
  readonly busy: Signal<boolean>;
  /** Segundos que el servidor pide esperar (429). */
  readonly wait: Signal<number>;
}

/**
 * Formulario que se envía al API. Los errores del servidor vuelven a su campo; los demás, a `error`. Un campo muestra su
 * error al salir de él si se escribió algo, o al intentar enviar. Se usa con `<form [formRoot]="form.fields">`.
 */
export function apiForm<T extends object>(options: ApiFormOptions<T>): ApiForm<T> {
  const model = signal(options.initial);
  const error = signal<DisplayableError | null>(null);
  const wait = countdown();

  const fieldErrors = (
    fields: FieldTree<T>,
    failure: ApiError,
  ): ValidationError.WithFieldTree[] => {
    const field = options.fieldOfCode?.[failure.code];
    const found = field
      ? [{ field: field as string, message: failure.message }]
      : failure.fieldErrors;
    return found.flatMap(({ field: name, message }) =>
      name in options.initial ? [{ kind: 'server', message, fieldTree: child(fields, name) }] : [],
    );
  };

  const fields = form(model, options.rules, {
    submission: {
      action: async (tree) => {
        if (wait.seconds() > 0) {
          return undefined;
        }
        error.set(null);
        try {
          await options.send(model());
          return undefined;
        } catch (failure) {
          if (!(failure instanceof ApiError)) {
            throw failure;
          }
          wait.start(failure.retryAfter ?? 0);
          const errors = fieldErrors(tree, failure);
          // Los de algo que no está en el formulario: junto a los campos no se verían
          const others = failure.fieldErrors.filter(({ field }) => !(field in options.initial));
          if (errors.length === 0) {
            error.set(displayable(failure));
          } else if (others.length > 0) {
            error.set({ message: others.map(({ message }) => message).join(' ') });
          }
          reveal(errors);
          return errors;
        }
      },
      onInvalid: (tree) => reveal(tree().errorSummary()),
    },
  });
  return {
    model,
    fields,
    error: error.asReadonly(),
    busy: computed(() => fields().submitting()),
    wait: wait.seconds,
  };
}

/** Lleva el foco al primer campo con error. `dirty` hace que se muestre aunque no se haya escrito nada. */
function reveal(errors: readonly ValidationError.WithFieldTree[]): void {
  for (const { fieldTree } of errors) {
    // `errorSummary` los da como solo lectura, pero son los campos de este mismo formulario
    (fieldTree as FieldTree<unknown>)().markAsDirty();
  }
  errors.at(0)?.fieldTree().focusBoundControl();
}

function child(fields: unknown, name: string): FieldTree<unknown> {
  return (fields as Record<string, FieldTree<unknown>>)[name];
}

/** Cuenta atrás con la hora real: un temporizador se atrasa cuando la pestaña queda en segundo plano. */
function countdown(): { seconds: Signal<number>; start: (seconds: number) => void } {
  const seconds = signal(0);
  let timer: ReturnType<typeof setInterval> | undefined;
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return {
    seconds: seconds.asReadonly(),
    start: (total) => {
      clearInterval(timer);
      const end = Date.now() + total * 1000;
      seconds.set(total);
      if (total > 0) {
        timer = setInterval(() => {
          seconds.set(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
          if (seconds() === 0) clearInterval(timer);
        }, 1000);
      }
    },
  };
}
