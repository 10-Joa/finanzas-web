/** El idioma lo deja `theme.js` y se lee al cargar: cada caso carga los módulos de nuevo, como al abrir la página. */
async function open(stored: string | null) {
  if (stored) document.documentElement.dataset['language'] = stored;
  else delete document.documentElement.dataset['language'];
  vi.resetModules();
  const [language, dates, money, regional, devices] = await Promise.all([
    import('./language'),
    import('../format/dates'),
    import('../format/money'),
    import('../format/regional'),
    import('../format/devices'),
  ]);
  return { ...language, ...dates, ...money, ...regional, ...devices };
}
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('Idioma', () => {
  afterAll(() => {
    delete document.documentElement.dataset['language'];
    vi.resetModules();
  });

  it.each([
    [null, 'es'],
    ['es', 'es'],
    ['en', 'en'],
    ['fr', 'es'],
  ])('con «%s» puesto se abre en %s', async (stored, language) => {
    const app = await open(stored);
    expect(app.LANGUAGE).toBe(language);
    expect(app.texts({ es: { word: 'es' }, en: { word: 'en' } }).word).toBe(language);
  });

  it('las fechas en inglés llevan el orden del inglés', async () => {
    const { formatDate, formatWeek } = await open('en');
    expect(formatDate('2026-12-15')).toBe('Dec 15');
    expect(formatDate('2026-12-13', 'weekday')).toBe('Sun 13');
    expect(formatDate('2026-12-15', 'full')).toBe('December 15, 2026');
    expect(formatDate('2026-12', 'month')).toBe('December 2026');
    expect(formatDate('2026-12-15', 'short')).toBe('Dec 15, 2026');
    expect(formatWeek('2026-12-07')).toBe('Dec 7 – 13');
    expect(formatWeek('2026-12-28')).toBe('Dec 28 – Jan 3');
  });

  it('los vencimientos en inglés, solos y dentro de una frase', async () => {
    const { formatExpiry } = await open('en');
    const now = new Date(2026, 11, 23, 12).getTime();
    const later = (date: Date) => date.toISOString();
    expect(formatExpiry(later(new Date(2026, 11, 30, 12)), now)).toBe(
      'Expires in 7 days, on Dec 30',
    );
    expect(formatExpiry(later(new Date(2026, 11, 30, 12)), now, { inside: true })).toBe(
      'expires in 7 days, on Dec 30',
    );
    expect(formatExpiry(later(new Date(2026, 11, 23, 13)), now)).toBe('Expires in 1 hour');
    expect(formatExpiry(later(new Date(2026, 11, 23, 11)), now)).toBe('Expired');
  });

  it('los montos se escriben igual en los dos idiomas', async () => {
    for (const language of ['es', 'en']) {
      const { formatMoney } = await open(language);
      expect(plain(formatMoney(-4200.5, 'PEN'))).toBe('−S/ 4,200.50');
    }
  });

  it('las monedas y los dispositivos', async () => {
    const app = await open('en');
    expect(app.currencyChoices('PEN')[0].label).toBe('PEN (Peruvian Sol)');
    expect(app.timezoneChoices('', 'UTC').find(({ value }) => value === 'UTC')?.label).toBe(
      'UTC (detected)',
    );
    expect(app.deviceName('Windows Chrome/143.0')).toBe('Chrome on Windows');
  });
});
