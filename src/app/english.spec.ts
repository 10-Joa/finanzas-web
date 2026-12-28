/** El idioma se lee al cargar: cada módulo se carga de nuevo con el inglés puesto. */
async function inEnglish() {
  document.documentElement.dataset['language'] = 'en';
  vi.resetModules();
  const [history, goal, timeline, project, report, file, csv, dates, language] = await Promise.all([
    import('./core/history/history'),
    import('./features/goals/goal'),
    import('./features/projects/timeline'),
    import('./features/projects/project'),
    import('./features/reports/report'),
    import('./features/imports/import-file'),
    import('./shared/format/csv'),
    import('./shared/format/dates'),
    import('./shared/i18n/language'),
  ]);
  return { history, goal, timeline, project, report, file, csv, dates, language };
}

describe('Las frases que se arman por partes, en inglés', () => {
  let app: Awaited<ReturnType<typeof inEnglish>>;
  beforeAll(async () => (app = await inEnglish()));
  afterAll(() => {
    delete document.documentElement.dataset['language'];
    vi.resetModules();
  });

  it('el historial', () => {
    const names = {
      ...{ base: 'PEN', people: new Map(), currencies: new Map() },
      things: new Map([['food', 'Food']]),
    };
    const what = (entity: string, action: string, changes: Record<string, unknown> = {}) =>
      app.history.whatOf({ id: 1, at: '2026-12-24T15:00:00Z', entity, action, changes }, names);
    const after = (values: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { after: value }]));

    expect(what('transaction', 'CREATE', after({ type: 'EXPENSE', categoryId: 'food' }))).toBe(
      'added an expense: “Food”',
    );
    expect(what('transaction', 'CREATE', after({ type: 'INCOME' }))).toBe('added income');
    expect(what('budget', 'CREATE', after({ categoryId: 'food' }))).toBe(
      'set the limit for “Food”',
    );
    expect(what('exchange_rate', 'UPDATE', after({ from: 'USD', to: 'PEN' }))).toBe(
      'changed the exchange rate from USD to PEN',
    );
    expect(what('installment_plan', 'PAY', after({ installment: 2, description: 'Phone' }))).toBe(
      'paid installment 2 of “Phone”',
    );
    expect(what('account', 'CREATE', after({ name: 'BCP' }))).toBe('created the account “BCP”');
  });

  it('cuánto falta para una meta', () => {
    const { duration } = app.goal;
    expect([0, 1, 12, 14, 25].map(duration)).toEqual([
      'less than a month',
      '1 month',
      '1 year',
      '1 year and 2 months',
      '2 years and 1 month',
    ]);
  });

  it('el plazo de un proyecto', () => {
    const range = { start: '2026-12-01', end: '2026-12-31' };
    const says = (today: string) => {
      const { progress, outlook } = app.timeline.timeline(range, today);
      return [progress, outlook].filter(Boolean).join(' ');
    };
    expect(says('2026-12-01')).toBe('1 of 31 days. On track: 30 days left.');
    expect(says('2026-12-30')).toBe('30 of 31 days. Not much time left: 1 day left.');
    expect(says('2026-11-30')).toMatch(/1 day\b/);
  });

  it('de qué se compone el costo', () => {
    const cost = { paid: 10, planned: 20, missing: 0, total: 30 };
    expect(app.project.costParts(cost, String)).toBe('That’s 10 paid and 20 scheduled.');
  });

  it('los meses van con mayúscula también dentro de una frase', () => {
    expect(app.report.rangeName({ from: '2026-07-01', to: '2026-12-31' })).toBe(
      'July – December 2026',
    );
    expect(app.dates.inSentence(app.dates.monthName('2026-12'))).toBe('December');
    expect(app.dates.formatDays('2026-12-21', '2026-12-27')).toBe('Dec 21 – 27');
    expect(app.dates.formatDays('2026-12-21', '2026-12-21')).toBe('Dec 21');
  });

  it('el ejemplo para importar lleva las columnas que entiende el servidor', () => {
    const [head, expense, income] = app.file.templateCsv([], [], '2026-12-24').split('\r\n');
    expect(head).toBe('date,type,amount,account,category,note');
    expect(expense).toMatch(/^2026-12-24,Expense,35\.50,Cash,Food,/);
    expect(income).toMatch(/^2026-12-24,Income,1500\.00,Cash,Salary,/);
    expect(app.file.TEMPLATE_NAME).toBe('transactions-example.csv');
  });

  it('las listas, las cuentas y los nombres de archivo', () => {
    const { listed, counted } = app.language;
    expect(listed(['USD', 'EUR'])).toBe('USD and EUR');
    expect(listed(['USD', 'EUR', 'CLP'])).toBe('USD, EUR, and CLP');
    expect([0, 1, 2].map((count) => counted(count, ['goal', 'goals']))).toEqual([
      '0 goals',
      '1 goal',
      '2 goals',
    ]);
    expect(app.csv.csvName({ from: '2026-07-01', to: '2026-12-31' })).toBe(
      'transactions-2026-07-to-2026-12.csv',
    );
  });
});
