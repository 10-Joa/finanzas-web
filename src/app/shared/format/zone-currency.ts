import { deviceTimezone } from './regional';

/** Monedas por zona horaria. Las de América van sin `America/`. */
const AMERICA: Record<string, string> = {
  PEN: 'Lima',
  BOB: 'La_Paz',
  BRL:
    'Araguaina Bahia Belem Boa_Vista Campo_Grande Cuiaba Eirunepe Fortaleza Maceio Manaus Noronha Porto_Velho ' +
    'Recife Rio_Branco Santarem Sao_Paulo',
  CAD:
    'Atikokan Blanc-Sablon Cambridge_Bay Coral_Harbour Creston Dawson Dawson_Creek Edmonton Fort_Nelson Glace_Bay ' +
    'Goose_Bay Halifax Inuvik Iqaluit Moncton Rankin_Inlet Regina Resolute St_Johns Swift_Current Toronto ' +
    'Vancouver Whitehorse Winnipeg',
  CLP: 'Coyhaique Punta_Arenas Santiago',
  COP: 'Bogota',
  CRC: 'Costa_Rica',
  CUP: 'Havana',
  DOP: 'Santo_Domingo',
  GTQ: 'Guatemala',
  HNL: 'Tegucigalpa',
  MXN:
    'Bahia_Banderas Cancun Chihuahua Ciudad_Juarez Hermosillo Matamoros Mazatlan Merida Mexico_City Monterrey ' +
    'Ojinaga Tijuana',
  NIO: 'Managua',
  PYG: 'Asuncion',
  UYU: 'Montevideo',
  VES: 'Caracas',
  ARS: 'Buenos_Aires Catamarca Cordoba Jujuy Mendoza',
  EUR: 'Cayenne Guadeloupe Martinique',
};
const ELSEWHERE: Record<string, string> = {
  CLP: 'Pacific/Easter',
  EUR: 'Asia/Famagusta Asia/Nicosia Atlantic/Azores Atlantic/Madeira Atlantic/Canary Africa/Ceuta',
  CHF: 'Europe/Zurich Europe/Vaduz',
  GBP: 'Europe/London',
  SEK: 'Europe/Stockholm',
  CNY: 'Asia/Shanghai Asia/Urumqi',
  INR: 'Asia/Calcutta Asia/Kolkata',
  JPY: 'Asia/Tokyo',
  KRW: 'Asia/Seoul',
  NZD: 'Pacific/Auckland Pacific/Chatham',
};
const BY_ZONE = new Map(
  [[AMERICA, 'America/'] as const, [ELSEWHERE, ''] as const].flatMap(([table, prefix]) =>
    Object.entries(table).flatMap(([currency, zones]) =>
      zones.split(' ').map((zone) => [prefix + zone, currency] as const),
    ),
  ),
);

/** La moneda que se propone. Estados Unidos, Ecuador, Panamá, El Salvador y lo que no está en la tabla, dólar. */
export function currencyOfZone(zone: string): string {
  const known = BY_ZONE.get(zone);
  if (known) {
    return known;
  }
  if (zone.startsWith('America/Argentina/')) {
    return 'ARS';
  }
  return zone.startsWith('Europe/') ? 'EUR' : zone.startsWith('Australia/') ? 'AUD' : 'USD';
}

/** Con lo que nace el primer espacio. Se confirma en `/welcome`. */
export function deviceRegion(): { timezone: string; baseCurrency: string } {
  const timezone = deviceTimezone();
  return { timezone, baseCurrency: currencyOfZone(timezone) };
}
