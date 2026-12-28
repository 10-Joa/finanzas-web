import { TestBed } from '@angular/core/testing';
import { Toaster } from './toast';

describe('Avisos', () => {
  let toaster: Toaster;
  beforeEach(() => {
    vi.useFakeTimers();
    toaster = TestBed.inject(Toaster);
  });
  afterEach(() => vi.useRealTimers());

  it('no se va mientras se tiene encima el puntero o el foco', () => {
    toaster.show('Eliminado.', { label: 'Deshacer', run: () => undefined });
    vi.advanceTimersByTime(9_000);
    toaster.pause();
    vi.advanceTimersByTime(60_000);
    expect(toaster.message()).toBe('Eliminado.');
    toaster.resume();
    vi.advanceTimersByTime(9_000);
    expect(toaster.message()).toBe('Eliminado.');
    vi.advanceTimersByTime(2_000);
    expect(toaster.message()).toBe('');
  });

  it('el que hace falta para seguir no se va solo', () => {
    const run = vi.fn();
    toaster.show('Recarga.', { label: 'Recargar', run, stays: true });
    vi.advanceTimersByTime(600_000);
    expect(toaster.message()).toBe('Recarga.');
    toaster.act();
    expect(run).toHaveBeenCalledOnce();
    expect(toaster.message()).toBe('');
  });
});
