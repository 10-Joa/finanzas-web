// Escribe la configuración de nginx a partir de `vercel.json`: las cabeceras, la caché y las rutas son las mismas en los dos sitios.
import { readFileSync } from 'node:fs';

const { headers, rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
const [everywhere, ...others] = headers;
const isCache = ({ key }) => key === 'Cache-Control';
// Aquí solo cambia la caché de un archivo a otro. Lo que esto no sepa traducir debe detener la compilación
if (everywhere.source !== '/(.*)' || others.some((rule) => !rule.headers.every(isCache))) {
  throw new Error('vercel.json tiene cabeceras que tools/nginx.mjs no sabe pasar a nginx');
}
if (rewrites.some(({ destination }) => destination !== '/index.html')) {
  throw new Error('vercel.json tiene rutas que tools/nginx.mjs no sabe pasar a nginx');
}
const cacheOf = (rule) => rule.headers.find(isCache).value;

process.stdout.write(`# Lo escribe tools/nginx.mjs a partir de vercel.json
map "$status $uri" $cache {
    default "${cacheOf(everywhere)}";
${others.map((rule) => `    "~^(200|206|304) ${rule.source}$" "${cacheOf(rule)}";`).join('\n')}
}

server {
    listen 8080;
    root /usr/share/nginx/html;
    server_tokens off;
    absolute_redirect off;
    client_max_body_size 101m; # la copia de seguridad más grande que admite el API
    gzip on;
    gzip_types text/css text/javascript application/javascript application/json image/svg+xml;

${everywhere.headers
  .filter((header) => !isCache(header))
  // Aquí el API está en el mismo dominio: no hace falta permitir el de la web publicada
  .map(({ key, value }) => [key, value.replace(/connect-src [^;]*/, "connect-src 'self'")])
  .map(([key, value]) => `    add_header ${key} "${value}" always;`)
  .join('\n')}
    add_header Cache-Control $cache always;

    # El API pone sus propias cabeceras. Con una aquí, nginx no añade las de la web
    location ^~ /api/ {
        add_header X-Robots-Tag "noindex" always;
        # Se busca en cada petición: al actualizarlo cambia de dirección
        resolver 127.0.0.11 valid=10s;
        set $api http://api:8080;
        proxy_pass $api;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 300s;
    }
${rewrites.map(({ source }) => `    location ~ "^${source}$" {\n        try_files $uri /index.html;\n    }`).join('\n')}
    # Un archivo que no existe responde 404, y no la app
    location / {
        try_files $uri =404;
    }
}
`);
