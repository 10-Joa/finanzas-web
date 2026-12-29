// Sirve `dist` como se publicará: con las cabeceras, la caché y las rutas de `vercel.json`. Lo usan las pruebas de navegador.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { URL } from 'node:url';

const port = Number(process.argv[2] ?? 4300);
const { headers, rewrites, ...hosting } = JSON.parse(readFileSync('vercel.json', 'utf8'));
const outputDirectory = process.argv[3] ?? hosting.outputDirectory;
const whole = (rule) => ({ ...rule, test: new RegExp(`^${rule.source}$`) });
const rules = headers.map(whole);
const pages = rewrites.map(whole);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

// En memoria: con seis navegadores a la vez, leerlos del disco cada vez es lo más lento
const contents = new Map();
const read = (file) => {
  if (!contents.has(file)) contents.set(file, readFileSync(file));
  return contents.get(file);
};
const fileOf = (path) => {
  const file = join(outputDirectory, normalize(path));
  return existsSync(file) && statSync(file).isFile() ? file : null;
};

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://local').pathname);
  for (const rule of rules.filter(({ test }) => test.test(path))) {
    for (const { key, value } of rule.headers) response.setHeader(key, value);
  }
  // Primero los archivos. Un nombre que no existe responde 404, y no la app
  const page = pages.find(({ test }) => test.test(path));
  const file = fileOf(path) ?? (page ? fileOf(page.destination) : null);
  if (!file) {
    response.setHeader('Cache-Control', 'no-cache');
    response.writeHead(404).end('No existe');
    return;
  }
  response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  response.end(request.method === 'HEAD' ? undefined : read(file));
}).listen(port);
