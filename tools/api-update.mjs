// Trae el contrato del backend y regenera el cliente.
// Uso: npm run api:update  (o  npm run api:update -- ruta/al/openapi.yaml)
import { copyFileSync, existsSync } from 'node:fs';

const source = process.argv[2] ?? '../finanzas-backend/src/main/resources/static/openapi.yaml';
if (!existsSync(source)) {
  console.error(
    `No encuentro el contrato en ${source}. Indica su ruta: npm run api:update -- <ruta>`,
  );
  process.exit(1);
}
copyFileSync(source, 'openapi/openapi.yaml');
await import('./api-generate.mjs');
