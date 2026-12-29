// Dibuja los iconos de la app instalada a partir de `public/favicon.svg`. Solo si cambia el dibujo: `node tools/icons.mjs`
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/favicon.svg', 'utf8');
// Android y el iPhone recortan el icono con su propia forma: ahí el fondo llega a los bordes y el dibujo va más pequeño y centrado
const whole = svg
  .replace(' rx="7"', '')
  .replace('<path ', '<path transform="translate(4.1 5.15) scale(0.7)" ');
const ICONS = [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['icon-maskable-512', 512, whole],
  ['apple-touch-icon', 180, whole],
];

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
for (const [name, size, drawing] of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${drawing}`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
