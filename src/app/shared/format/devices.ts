import { Value, texts } from '../i18n/language';

const TEXT = texts({
  es: {
    browserOn: (browser: Value, system: Value) => `${browser} en ${system}`,
    anotherDevice: 'Otro dispositivo',
  },
  en: {
    browserOn: (browser: Value, system: Value) => `${browser} on ${system}`,
    anotherDevice: 'Another device',
  },
});

// El orden importa: Edge y Opera también dicen «Chrome», y Chrome también dice «Safari»
const BROWSERS: readonly [RegExp, string][] = [
  [/Edg(A|iOS)?\//, 'Edge'],
  [/OPR\//, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/(Firefox|FxiOS)\//, 'Firefox'],
  [/(Chrome|CriOS)\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS: readonly [RegExp, string][] = [
  [/Android/, 'Android'],
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X/, 'Mac'],
  [/Linux/, 'Linux'],
];

/** `Chrome en Windows`, a partir del `User-Agent`. */
export function deviceName(userAgent: string | undefined): string {
  const find = (known: readonly [RegExp, string][]) =>
    known.find(([pattern]) => pattern.test(userAgent ?? ''))?.[1];
  const [browser, system] = [find(BROWSERS), find(SYSTEMS)];
  return browser && system
    ? TEXT.browserOn(browser, system)
    : (browser ?? system ?? TEXT.anotherDevice);
}
