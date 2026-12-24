import { parseAmount } from './amounts';
import { formatExpiry, formatInstant } from './dates';
import { deviceName } from './devices';
import { currencyChoices, sameClock, timezoneChoices } from './regional';
import { currencyOfZone } from './zone-currency';

describe('Montos escritos a mano', () => {
  it.each([
    ['1500', 1500],
    [' 1,500.50 ', 1500.5],
    ['1,234,567.8', 1234567.8],
    ['10,50', 10.5],
    ['10,5', 10.5],
    ['1,500', 1500],
    ['0', 0],
  ])('«%s» es %d', (text, amount) => expect(parseAmount(text)).toBe(amount));

  it.each(['', 'mil', '-5', '1.500', '1,50,000', '10.505', '1e3', '1234567890123'])(
    '«%s» no se adivina',
    (text) => expect(parseAmount(text)).toBeNull(),
  );
});

describe('Dispositivos', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/143.0 Safari/537.36 Edg/143.0', 'Edge en Windows'],
    ['Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile Safari/537.36', 'Chrome en Android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1', 'Safari en iPhone'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15) Firefox/145.0', 'Firefox en Mac'],
    ['PostmanRuntime/7', 'Otro dispositivo'],
    [undefined, 'Otro dispositivo'],
  ])('%s', (agent, name) => expect(deviceName(agent)).toBe(name));
});

describe('Vencimientos', () => {
  const now = new Date(2026, 11, 23, 12, 0);
  it.each([
    [new Date(2026, 11, 30, 12, 0), 'Vence en 7 días, el 30 dic'],
    [new Date(2026, 11, 30, 11, 59), 'Vence en 6 días, el 30 dic'],
    [new Date(2026, 11, 24, 12, 0), 'Vence en 1 día, el 24 dic'],
    [new Date(2026, 11, 24, 11, 0), 'Vence en 23 horas'],
    [new Date(2026, 11, 23, 13, 30), 'Vence en 1 hora'],
    [new Date(2026, 11, 23, 12, 59, 59), 'Vence en 59 minutos'],
    [new Date(2026, 11, 23, 12, 1, 59), 'Vence en 1 minuto'],
    [new Date(2026, 11, 23, 12, 0, 59), 'Vence en 59 segundos'],
    [new Date(2026, 11, 23, 12, 0, 0, 400), 'Vence en 1 segundo'],
    [now, 'Ya venció'],
    [new Date(2026, 11, 23, 11, 0), 'Ya venció'],
  ])('%s', (date, text) => expect(formatExpiry(date.toISOString(), now.getTime())).toBe(text));
});

describe('Listas regionales', () => {
  it('marca la zona detectada', () => {
    const zones = timezoneChoices('America/Lima', 'Europe/Madrid');
    expect(zones.find((zone) => zone.value === 'Europe/Madrid')?.label).toContain('(detectada)');
    expect(zones.find((zone) => zone.value === 'America/Lima')?.label).toBe('America/Lima');
  });

  it.each([
    ['America/Lima', 'PEN'],
    ['America/New_York', 'USD'],
    ['America/Guayaquil', 'USD'],
    ['America/Bogota', 'COP'],
    ['America/Mexico_City', 'MXN'],
    ['America/Buenos_Aires', 'ARS'],
    ['America/Argentina/Buenos_Aires', 'ARS'],
    ['Europe/Madrid', 'EUR'],
    ['Europe/London', 'GBP'],
    ['Asia/Kolkata', 'INR'],
    ['UTC', 'USD'],
  ])('en %s propone %s', (zone, currency) => expect(currencyOfZone(zone)).toBe(currency));

  it('toda moneda propuesta está en la lista', () => {
    const listed = currencyChoices('').map((choice) => choice.value);
    for (const zone of Intl.supportedValuesOf('timeZone')) {
      expect(listed).toContain(currencyOfZone(zone));
    }
  });

  it('distingue las zonas por su hora, no por su nombre', () => {
    expect(sameClock('America/Lima', 'America/Panama')).toBe(true);
    expect(sameClock('America/Lima', 'America/New_York')).toBe(false); // En enero coinciden
    expect(sameClock('America/Lima', 'Europe/Madrid')).toBe(false);
  });

  it('incluye siempre el valor actual, aunque no sea habitual', () => {
    expect(currencyChoices('THB').at(0)?.value).toBe('THB');
    expect(timezoneChoices('Etc/GMT+5', '').at(0)?.value).toBe('Etc/GMT+5');
    expect(currencyChoices('PEN').filter((choice) => choice.value === 'PEN')).toHaveLength(1);
  });

  it('un instante se ve en la hora del dispositivo', () => {
    const local = new Date(2026, 11, 22, 14, 5).toISOString();
    expect(formatInstant(local)).toBe('22 dic, 14:05');
    expect(formatInstant(local, { time: false })).toBe('22 dic');
  });
});
