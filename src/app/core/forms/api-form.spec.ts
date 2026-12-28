import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { ErrorMessage } from '../../shared/ui/error-message';
import { Control, Field } from '../../shared/ui/field';
import { SubmitButton } from '../../shared/ui/submit-button';
import { ApiError } from '../http/api-error';
import { apiForm } from './api-form';
import { newPassword, repeatedPassword } from './password-rules';

const send = vi.fn<(value: unknown) => Promise<unknown>>();

@Component({
  imports: [Control, ErrorMessage, Field, FormField, FormRoot, SubmitButton],
  template: `
    <form [formRoot]="form.fields">
      <app-field label="Correo"><input appControl [formField]="form.fields.email" /></app-field>
      <app-field label="Clave"><input appControl [formField]="form.fields.password" /></app-field>
      <app-field label="Repetir"><input appControl [formField]="form.fields.repeated" /></app-field>
      <app-error-message [error]="form.error()" />
      <app-submit-button label="Enviar" [busy]="form.busy()" [wait]="form.wait()" />
    </form>
  `,
})
class Host {
  readonly form = apiForm({
    initial: { email: '', password: '', repeated: '' },
    rules: (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      newPassword(path.password);
      repeatedPassword(path.repeated, path.password);
    },
    fieldOfCode: { AUTH_EMAIL_TAKEN: 'email' },
    send,
  });
}

describe('Formularios', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  let root: HTMLElement;

  beforeEach(async () => {
    send.mockReset().mockResolvedValue(undefined);
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    await fixture.whenStable();
  });
  afterEach(() => {
    vi.useRealTimers();
    root.remove();
  });

  const inputs = () => [...root.querySelectorAll('input')];
  const errors = () => [...root.querySelectorAll('app-field p')].map((p) => p.textContent);
  const write = async (...values: string[]) => {
    inputs().forEach((input, i) => {
      input.value = values[i];
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('blur'));
    });
    await fixture.whenStable();
  };
  const submit = async () => {
    root.querySelector('button')?.click();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const fail = (code: string, extra: Partial<ApiError> = {}) =>
    send.mockRejectedValue(
      new ApiError(
        'Mensaje',
        extra.status ?? 409,
        code,
        'r-1',
        extra.fieldErrors ?? [],
        extra.retryAfter ?? null,
      ),
    );

  it('salir de un campo vacío no regaña; intentar enviar sí, y lleva el foco al primero', async () => {
    inputs()[0].dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(errors()).toEqual(['', '', '']);
    await submit();
    expect(send).not.toHaveBeenCalled();
    expect(errors()).toEqual([
      'Escribe tu correo.',
      'Escribe la contraseña nueva.',
      'Repite la contraseña.',
    ]);
    expect(document.activeElement).toBe(inputs()[0]);
    expect(inputs()[0].getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(inputs()[0].getAttribute('aria-describedby') ?? '')).toBe(
      root.querySelector('app-field p'),
    );
    expect(root.querySelector('label')?.htmlFor).toBe(inputs()[0].id);
  });

  it.each([
    ['1234567', '1234567', 'Usa al menos 8 caracteres.', ''],
    ['12345678', '1234567x', '', 'Las contraseñas no coinciden.'],
    // 37 «ñ» son 74 bytes: el servidor la rechazaría
    ['ñ'.repeat(37), 'ñ'.repeat(37), 'Es demasiado larga. Usa una más corta.', ''],
    ['ñ'.repeat(36), 'ñ'.repeat(36), '', ''],
  ])('contraseña %s / %s', async (password, repeated, first, second) => {
    await write('a@b.co', password, repeated);
    expect(errors()).toEqual(['', first, second]);
  });

  it('pone en su campo el error del servidor y lo quita al corregirlo', async () => {
    fail('AUTH_EMAIL_TAKEN');
    await write('a@b.co', '12345678', '12345678');
    await submit();
    expect(errors()).toEqual(['Mensaje', '', '']);
    expect(root.querySelector('app-error-message')?.textContent.trim()).toBe('');
    await write('c@d.co', '12345678', '12345678');
    expect(errors()).toEqual(['', '', '']);
  });

  it('muestra aparte lo que no es de un campo, y se puede reenviar sin cambiar nada', async () => {
    fail('VALIDATION_ERROR', {
      status: 400,
      fieldErrors: [{ field: 'otro', message: 'No es de aquí' }],
    });
    await write('a@b.co', '12345678', '12345678');
    await submit();
    const message = root.querySelector('app-error-message')?.textContent;
    expect(message).toContain('Mensaje');
    expect(message).not.toContain('r-1');
    send.mockResolvedValue(undefined);
    await submit();
    expect(send).toHaveBeenCalledTimes(2);
    expect(root.querySelector('app-error-message')?.textContent.trim()).toBe('');
  });

  it('si falla el servidor, da el código de soporte', async () => {
    fail('INTERNAL_ERROR', { status: 500 });
    await write('a@b.co', '12345678', '12345678');
    await submit();
    expect(root.querySelector('app-error-message code')?.textContent).toBe('r-1');
  });

  it('ante un 429 cuenta lo que falta y no envía hasta entonces', async () => {
    fail('AUTH_TOO_MANY_ATTEMPTS', { status: 429, retryAfter: 65 });
    await write('a@b.co', '12345678', '12345678');
    vi.useFakeTimers();
    const press = async () => {
      root.querySelector('button')?.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    const label = () => root.querySelector('button')?.textContent.trim();
    await press();
    expect(label()).toBe('Espera 1:05');
    await vi.advanceTimersByTimeAsync(6000);
    await press();
    expect(label()).toBe('Espera 0:59');
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59_000);
    await press();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('si hay un error de un campo y otro que no está en el formulario, se ven los dos', async () => {
    send.mockRejectedValue(
      new ApiError('Revisa los datos', 400, 'VALIDATION_ERROR', null, [
        { field: 'email', message: 'Correo inválido.' },
        { field: 'timezone', message: 'Esa zona horaria no existe.' },
      ]),
    );
    await write('ana@correo.com', 'MiClave2026', 'MiClave2026');
    root.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(errors()).toContain('Correo inválido.');
    expect(root.querySelector('app-error-message')?.textContent).toContain(
      'Esa zona horaria no existe.',
    );
  });
});
