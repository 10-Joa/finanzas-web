import { TestBed } from '@angular/core/testing';
import { DisplayableError, ErrorMessage } from './error-message';

describe('Mensaje de error', () => {
  const render = async (error: DisplayableError | null) => {
    const fixture = TestBed.createComponent(ErrorMessage);
    fixture.componentRef.setInput('error', error);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('muestra el mensaje y el código de soporte', async () => {
    const element = await render({ message: 'Algo falló', supportCode: 'r-1' });
    expect(element.getAttribute('role')).toBe('alert');
    expect(element.textContent).toContain('Algo falló');
    expect(element.querySelector('code')?.textContent).toBe('r-1');
  });

  it('sin error queda vacío, y sin código no lo menciona', async () => {
    expect((await render(null)).textContent.trim()).toBe('');
    expect((await render({ message: 'Sin conexión' })).textContent).not.toContain('soporte');
  });
});
