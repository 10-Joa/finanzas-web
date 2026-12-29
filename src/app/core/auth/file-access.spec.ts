import { TestBed } from '@angular/core/testing';
import { beforeEach, expect, it, vi } from 'vitest';
import { aUser, someTokens } from '../../../testing/samples';
import { Toaster } from '../../shared/ui/toast';
import { EmailConfirmation } from './email-confirmation';
import { FileAccess } from './file-access';
import { Session } from './session';

const confirmation = { check: vi.fn(() => Promise.resolve()), resend: vi.fn() };

function access(user: Parameters<typeof aUser>[0]): FileAccess {
  TestBed.inject(Session).open(someTokens({ user: aUser(user) }));
  return TestBed.inject(FileAccess);
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  TestBed.configureTestingModule({
    providers: [{ provide: EmailConfirmation, useValue: confirmation }],
  });
});

it('con el correo confirmado no dice nada', () => {
  const files = access({ emailVerified: true });
  expect([files.canUpload(), files.canDownload()]).toEqual([true, true]);
  expect(TestBed.inject(Toaster).message()).toBe('');
});

it('sin confirmar lo explica y ofrece otro correo', async () => {
  confirmation.resend.mockResolvedValue(true);
  const files = access({ emailVerified: false });
  const toaster = TestBed.inject(Toaster);
  expect([files.canUpload(), files.canDownload()]).toEqual([false, false]);
  expect(toaster.message()).toContain('Confirma tu correo');
  expect(confirmation.check).toHaveBeenCalled();
  toaster.act();
  await vi.waitFor(() => {
    expect(toaster.message()).toContain('Te enviamos otro enlace');
  });
});

it('quien se va puede descargar, pero no subir', () => {
  const files = access({ emailVerified: false, deletionAt: '2027-01-20T10:00:00Z' });
  expect([files.canDownload(), files.canUpload()]).toEqual([true, false]);
});
