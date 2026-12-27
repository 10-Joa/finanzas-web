import { Workspace } from '../../shared/api/models';
import { freeName, readBackup } from './backup-file';

const HEADER = {
  format: 'finanzas-backup',
  version: 1,
  createdAt: '2026-12-27T15:00:00Z',
  workspace: { name: 'Casa' },
  counts: { accounts: 5, transactions: 1, goals: 0, projects: 2 },
};
const file = (header: unknown, rest = '\n{"table":"accounts"}\n') =>
  new Blob([JSON.stringify(header) + rest]);

describe('la copia de seguridad', () => {
  it('dice qué trae leyendo solo el principio', async () => {
    expect(await readBackup(file(HEADER, `\n${'x'.repeat(50_000)}`))).toEqual({
      name: 'Casa',
      createdAt: '2026-12-27T15:00:00Z',
      contents: '5 cuentas, 1 movimiento y 2 proyectos',
    });
    expect((await readBackup(file({ ...HEADER, counts: {} })))?.contents).toBe(
      'nada anotado todavía',
    );
  });

  it('lo que no es una copia se reconoce antes de enviarlo', async () => {
    const wrong = [
      new Blob(['']),
      new Blob(['fecha,monto\n1,2']),
      file(null),
      file([1]),
      file({ ...HEADER, format: 'otro' }),
      file({ ...HEADER, workspace: {} }),
      file({ ...HEADER, createdAt: 'ayer' }),
    ];
    expect(await Promise.all(wrong.map(readBackup))).toEqual(wrong.map(() => null));
  });

  it('propone un nombre que no esté en uso', () => {
    const spaces = (...names: string[]) => names.map((name) => ({ name }) as Workspace);
    expect(freeName('Casa', spaces('Trabajo'))).toBe('Casa');
    expect(freeName('Casa', spaces('casa '))).toBe('Casa (copia)');
    expect(freeName('Casa', spaces('Casa', 'Casa (copia)'))).toBe('Casa (copia 2)');
    const long = 'x'.repeat(120);
    expect(freeName(long, spaces(long)).length).toBeLessThanOrEqual(120);
  });
});
