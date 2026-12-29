# Finanzas Personales · Web

Ingresos, gastos, cuentas, cuotas, proyectos y metas de ahorro, en el celular y en el escritorio. Angular 22 sobre el API de [finanzas-backend](https://github.com/10-Joa/finanzas-backend).

**Estado:** en construcción. Están todas las pantallas, en español e inglés, las correcciones previas a publicar, la prueba piloto y la instalación en el celular (pasos F0 a F10F2). Faltan anotar sin conexión y la publicación.

## Empezar

Necesitas Node 24.15 o superior.

```bash
npm ci
npm start
```

Abre http://localhost:4200. El API se espera en `http://localhost:8080` (ver el README del backend).

## Comandos

| Comando | Para qué |
|---|---|
| `npm start` | Desarrollo |
| `npm test` | Pruebas unitarias |
| `npm run e2e` | Pruebas en el navegador (la primera vez: `npx playwright install chromium webkit`) |
| `npm run test:integration` | Contra el backend real, con una base temporal (Docker y JDK 25; en Windows, desde Git Bash) |
| `npm run lint` | ESLint, textos sin traducir y formato |
| `npm run build` | Compilar para producción |
| `npm run api:update` | Traer el contrato del backend y regenerar el cliente |

## Documentación

- [Cómo retomar el proyecto](docs/01-CONTINUAR.md): empieza por aquí
- [Plan por pasos](docs/02-PLAN.md)
- [Arquitectura y convenciones](docs/03-ARQUITECTURA.md)
- [Decisiones](docs/adr)
