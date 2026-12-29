// La dirección del API para la web publicada. Va en dos sitios: donde la usa la app y en la política de seguridad.
//   node tools/published.mjs https://mi-api.onrender.com   la escribe en los dos
//   node tools/published.mjs                               comprueba que esté y que coincida (lo hace `npm run build:published`)
import { readFileSync, writeFileSync } from 'node:fs';

const APP = 'src/environments/environment.published.ts';
const HOSTING = 'vercel.json';
const IN_APP = /const API = '([^']*)'/;
const IN_POLICY = /connect-src 'self'([^;]*);/;
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

let app = readFileSync(APP, 'utf8');
let hosting = readFileSync(HOSTING, 'utf8');
const wanted = process.argv[2]?.replace(/\/+$/, '');
if (wanted !== undefined) {
  if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(wanted)) {
    fail('Escribe solo la dirección, sin nada detrás. Por ejemplo: https://mi-api.onrender.com');
  }
  app = app.replace(IN_APP, `const API = '${wanted}'`);
  hosting = hosting.replace(IN_POLICY, `connect-src 'self' ${wanted};`);
  writeFileSync(APP, app);
  writeFileSync(HOSTING, hosting);
}
const used = IN_APP.exec(app)?.[1];
if (!used || used.endsWith('.invalid')) {
  fail('Falta la dirección del API: node tools/published.mjs https://mi-api.onrender.com');
}
if (IN_POLICY.exec(hosting)?.[1].trim() !== used) {
  fail(`${HOSTING} no permite llamar a ${used}. Repite: node tools/published.mjs ${used}`);
}
console.log(`La web publicada llamará a ${used}`);
