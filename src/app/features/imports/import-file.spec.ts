import { Account, Category } from '../../shared/api/models';
import { previewRows, templateCsv } from './import-file';

const batch = {
  ...{ id: 'i', fileName: 'a.csv', status: 'PREVIEWED' as const },
  ...{ totalRows: 1, okRows: 1, duplicateRows: 0, errorRows: 0 },
};

describe('filas de un archivo', () => {
  const row = (data: Record<string, unknown>) =>
    previewRows({ batch, rows: [{ index: 1, status: 'OK', data }] })[0];

  it('enseña los textos tal como vienen', () => {
    expect(
      row({
        date: '24/12/2026',
        amount: '-1.234',
        account: 'BCP',
        category: 'Comida',
        note: 'Pan',
      }),
    ).toMatchObject({ title: 'Pan', detail: '24/12/2026 · BCP · Comida', amount: '-1.234' });
  });

  it('sin nota usa la categoría, y no la repite', () => {
    expect(row({ account: 'BCP', category: 'Comida', amount: '5' })).toMatchObject({
      title: 'Comida',
      detail: 'BCP',
    });
  });

  it('una transferencia dice las dos cuentas, y una fila vacía también se ve', () => {
    expect(row({ type: 'Transferencia', account: 'BCP', toAccount: 'Efectivo' })).toMatchObject({
      title: 'Transferencia',
      detail: 'Transferencia · BCP → Efectivo',
    });
    expect(row({})).toMatchObject({ title: 'Sin nota', amount: '—' });
  });
});

describe('ejemplo para llenar', () => {
  const account = (name: string, archived = false) => ({ name, archived }) as Account;
  const category = (name: string, kind: Category['kind']) =>
    ({ id: name, name, kind, archived: false }) as Category;

  it('usa una cuenta y categorías que existen, con comillas si hacen falta', () => {
    const csv = templateCsv(
      [account('Vieja', true), account('Banco, sueldo')],
      [category('Mercado', 'EXPENSE'), category('Planilla', 'INCOME')],
      '2026-12-24',
    );
    expect(csv.split('\r\n')).toEqual([
      'fecha,tipo,monto,cuenta,categoría,nota',
      '2026-12-24,Egreso,35.50,"Banco, sueldo",Mercado,Ejemplo de gasto',
      '2026-12-24,Ingreso,1500.00,"Banco, sueldo",Planilla,Ejemplo de ingreso',
      '',
    ]);
  });

  it('un nombre que una hoja de cálculo tomaría por fórmula va con apóstrofo', () => {
    const csv = templateCsv(
      [account('=HYPERLINK("https://malo")')],
      [category('+Extra', 'EXPENSE')],
      '2026-12-24',
    );
    expect(csv).toContain(`"'=HYPERLINK(""https://malo"")",'+Extra,`);
  });
});
