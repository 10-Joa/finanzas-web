import { AuditEntry } from '../../shared/api/models';
import { Names, aboutOf, amountOf, changesOf, kindOf, whatOf, whoOf } from './history';

const NAMES: Names = {
  base: 'PEN',
  people: new Map([
    ['p-1', 'Ana'],
    ['p-2', 'Luis'],
  ]),
  things: new Map([
    ['bank', 'Interbank'],
    ['usd', 'Dólares (USD)'],
    ['food', 'Comida'],
    ['trip', 'Viaje'],
  ]),
  currencies: new Map([
    ['bank', 'PEN'],
    ['usd', 'USD'],
  ]),
};
const entry = (
  entity: string,
  action: string,
  changes: Record<string, unknown> = {},
  more: Partial<AuditEntry> = {},
): AuditEntry => ({
  id: 1,
  at: '2026-12-24T15:00:00Z',
  userId: 'p-1',
  entity,
  action,
  changes,
  ...more,
});
const what = (...args: Parameters<typeof entry>) => whatOf(entry(...args), NAMES);
/** El importe lleva un espacio especial. */
const plain = (text?: string) => text?.replace(/\u00a0/g, ' ');

describe('historial en una frase', () => {
  it('un movimiento dice de qué tipo es y cómo se reconoce', () => {
    const expense = { type: { after: 'EXPENSE' }, categoryId: { after: 'food' } };
    expect(what('transaction', 'CREATE', expense)).toBe('anotó un egreso: «Comida»');
    expect(
      what('transaction', 'DELETE', { type: { before: 'TRANSFER' }, note: { before: 'Cajero' } }),
    ).toBe('eliminó una transferencia: «Cajero»');
    const same = (value: unknown) => ({ before: value, after: value });
    expect(
      what('transaction', 'UPDATE', {
        ...{ amount: { before: 30, after: 35 }, type: same('EXPENSE'), note: same('Pan') },
      }),
    ).toBe('cambió un egreso: «Pan»');
    // Lo que se corrigió antes del paso 26 solo trae el campo que cambió
    expect(what('transaction', 'UPDATE', { amount: { before: 30, after: 35 } })).toBe(
      'cambió un movimiento',
    );
  });

  it('una cuenta se crea, se archiva o vuelve, y toma su nombre de hoy', () => {
    expect(what('account', 'CREATE', { name: { after: 'BCP' } })).toBe('creó la cuenta «BCP»');
    const archived = (after: boolean) =>
      what('account', 'UPDATE', { archived: { before: !after, after } }, { entityId: 'bank' });
    expect([archived(true), archived(false)]).toEqual([
      'archivó la cuenta «Interbank»',
      'reactivó la cuenta «Interbank»',
    ]);
  });

  it('miembros e invitaciones', () => {
    const role = { role: { before: 'VIEWER', after: 'EDITOR' } };
    expect(what('member', 'UPDATE', role, { entityId: 'p-2' })).toBe(
      'cambió el rol de Luis a editor',
    );
    const gone = { name: { before: 'Eva' }, role: { before: 'EDITOR' } };
    expect(what('member', 'DELETE', gone, { entityId: 'p-9' })).toBe('quitó a Eva');
    expect(what('member', 'DELETE', gone, { entityId: 'p-1' })).toBe('salió del espacio');
    const invitation = { email: { before: 'l***@correo.com' } };
    expect(what('invitation', 'DELETE', invitation)).toBe('anuló la invitación a l***@correo.com');
    expect(what('invitation', 'DELETE', invitation, { userId: undefined })).toBe(
      'rechazó la invitación enviada a l***@correo.com',
    );
  });

  it('una importación, un límite y una cuota', () => {
    const file = { fileName: { after: 'banco.csv' }, transactions: { after: 12 } };
    expect(what('import', 'CONFIRM', file)).toBe('importó 12 movimientos de «banco.csv»');
    expect(what('import', 'UNDO', file)).toBe('deshizo la importación de «banco.csv»');
    expect(what('workspace', 'RESTORE', { name: { after: 'Casa' } })).toBe(
      'creó este espacio desde una copia de seguridad',
    );
    expect(what('budget', 'CREATE', { categoryId: { after: 'food' } })).toBe(
      'puso el límite de «Comida»',
    );
    expect(what('installment_plan', 'PAY', { installment: { after: 2 } })).toBe(
      'pagó la cuota 2 de una compra',
    );
    const paid = { installment: { after: 2 }, description: { after: 'Celular' } };
    expect(what('installment_plan', 'PAY', paid)).toBe('pagó la cuota 2 de «Celular»');
    expect(what('installment_plan', 'REOPEN', paid)).toBe(
      'volvió a pendiente la cuota 2 de «Celular»',
    );
    expect(what('contribution', 'CREATE', { goalId: { after: 'trip' } })).toBe(
      'anotó un aporte a «Viaje»',
    );
  });

  it('algo que la web aún no conoce no la rompe', () => {
    expect(what('robot', 'EXPLODE', { raro: null, otro: 'x' })).toBe('cambió algo');
    expect(changesOf(entry('robot', 'EXPLODE', { raro: null, otro: { after: 1 } }), NAMES)).toEqual(
      [],
    );
  });

  it('quién fue, aunque ya no esté o no tuviera sesión', () => {
    const who = (userId?: string, userName?: string) =>
      whoOf(entry('account', 'CREATE', {}, { userId, userName }), NAMES.people);
    expect([who('p-2'), who('p-9', 'Usuario eliminado 13325466'), who('p-9'), who()]).toEqual([
      'Luis',
      'Usuario eliminado 13325466',
      'Alguien que ya no está',
      'Alguien sin sesión',
    ]);
  });
});

describe('lo que resume una novedad', () => {
  const amount = (...args: Parameters<typeof entry>) => plain(amountOf(entry(...args), NAMES));

  it('el monto lleva la moneda de su cuenta, y solo en movimientos y aportes', () => {
    const changes = { amount: { before: 10, after: 20 }, accountId: { after: 'usd' } };
    expect(amount('transaction', 'UPDATE', changes)).toBe('$ 20.00');
    expect(amount('transaction', 'CREATE', { amount: { after: 20 } })).toBe('20.00');
    expect(amount('transaction', 'CREATE')).toBeUndefined();
    expect(amount('recurring_rule', 'CREATE', changes)).toBeUndefined();
  });

  it('un movimiento se reconoce por su tipo; lo demás, por lo que es', () => {
    const type = { type: { before: 'EXPENSE' } };
    expect(kindOf(entry('transaction', 'DELETE', type))).toBe('EXPENSE');
    expect(kindOf(entry('transaction', 'DELETE'))).toBe('transaction');
    expect(kindOf(entry('account', 'DELETE', type))).toBe('account');
  });
});

describe('detalle de un cambio', () => {
  const read = (...args: Parameters<typeof entry>) =>
    changesOf(entry(...args), NAMES).map(({ label, before, after }) => [
      label,
      plain(before),
      plain(after),
    ]);

  it('traduce nombres, fechas y montos, y calla lo interno', () => {
    expect(
      read('transaction', 'CREATE', {
        accountId: { after: 'usd' },
        amount: { after: 20 },
        date: { after: '2026-12-24' },
        status: { after: 'PLANNED' },
        categoryId: { after: 'borrada' },
        idempotencia: { after: 'x' },
      }),
    ).toEqual([
      ['Cuenta', undefined, 'Dólares (USD)'],
      ['Monto', undefined, '$ 20.00'],
      ['Fecha', undefined, '24 dic 2026'],
      ['Estado', undefined, 'Pendiente'],
      ['Categoría', undefined, 'Uno que ya no existe'],
    ]);
  });

  it('al corregir, lo que sigue igual dice cuál es y no sale como cambio', () => {
    const same = (value: unknown) => ({ before: value, after: value });
    const changes = {
      amount: { before: 30, after: 35 },
      ...{ note: same('Pan'), date: same('2026-12-24'), accountId: same('usd') },
    };
    expect(read('transaction', 'UPDATE', changes)).toEqual([['Monto', '$ 30.00', '$ 35.00']]);
    const about = (...args: Parameters<typeof entry>) => plain(aboutOf(entry(...args), NAMES));
    expect(about('transaction', 'UPDATE', changes)).toBe('24 dic 2026 · Dólares (USD)');
    expect(about('transaction', 'UPDATE', { ...changes, amount: same(30), note: {} })).toBe(
      '24 dic 2026 · $ 30.00 · Dólares (USD)',
    );
    expect(about('transaction', 'CREATE', changes)).toBe('');
    expect(about('account', 'UPDATE', changes)).toBe('');
  });

  it('sin saber la cuenta, el monto va sin moneda', () => {
    expect(read('transaction', 'UPDATE', { amount: { before: 10, after: 1200 } })).toEqual([
      ['Monto', '10.00', '1,200.00'],
    ]);
  });

  it('lo que entra va en la moneda de la cuenta destino', () => {
    const [, , change] = read('transaction', 'CREATE', {
      accountId: { after: 'bank' },
      toAccountId: { after: 'usd' },
      toAmount: { after: 5 },
    });
    expect(change).toEqual(['Monto que entra', undefined, '$ 5.00']);
  });

  it('el mismo código se lee según de qué se hable', () => {
    expect(read('project', 'UPDATE', { status: { before: 'IDEA', after: 'PLANNED' } })).toEqual([
      ['Estado', 'Idea', 'Planificado'],
    ]);
    expect(read('account', 'CREATE', { type: { after: 'SAVINGS' } })).toEqual([
      ['Tipo', undefined, 'Cuenta de ahorro'],
    ]);
    expect(
      read('workspace', 'UPDATE', { enabledModules: { before: ['SAVINGS'], after: [] } }),
    ).toEqual([['Módulos', 'Metas de ahorro', 'Ninguno']]);
    // Una nota que parece un código es una nota
    expect(read('transaction', 'UPDATE', { note: { after: 'NONE' } })).toEqual([
      ['Nota', undefined, 'NONE'],
    ]);
  });
});
