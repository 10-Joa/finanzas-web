# Arquitectura y convenciones

## 1. Carpetas

```
src/app
├── core/       Una sola vez en la app: sesión, HTTP, espacio activo, marco y menú
├── shared/     Reutilizable y sin estado: ui/, format/ y api/ (cliente generado)
└── features/   Una carpeta por sección, con carga diferida
```

**`features` → `core` → `shared`**, y una funcionalidad no importa de otra. Lo comprueba ESLint (`eslint.config.mjs`). Si dos funcionalidades necesitan lo mismo, sube a `shared` o a `core`.

## 2. Convenciones

| Tema | Convención |
|---|---|
| Componentes | Standalone, signals, `input()`/`output()`, sin `zone.js`. OnPush ya es el valor por defecto en Angular 22: no se escribe |
| Páginas | `features/<sección>/<sección>-page.ts`: pide datos y maneja estado. Lo que solo muestra va aparte, sin servicios |
| Peticiones | `api.invoke(operación, parámetros)` con las funciones de `shared/api/functions`. Devuelve un Observable |
| Errores | Las pantallas solo reciben `ApiError`. Se decide por `code`, nunca por el mensaje. Se muestra con `<app-error-message>`; los de un campo, con `messageFor(campo)` |
| Dinero | `{{ monto \| money: moneda }}`. La moneda siempre es explícita: la de la cuenta o la base del espacio |
| Fechas | `{{ fecha \| businessDate }}` y `todayIn(zona)`. Nunca `new Date('YYYY-MM-DD')` |
| Dato que el API omite | «—», nunca 0 |
| Colores y medidas | Solo variables de `styles/_tokens.scss` |
| Botones y tarjetas | Clases `.btn`, `.btn-primary` y `.card` sobre elementos nativos |
| Accesibilidad | Un `h1` por página, controles de 44 px o más, y nada que se distinga solo por el color |
| Pruebas | `*.spec.ts` junto al código; `*.integration.spec.ts` contra el backend real; `e2e/` en el navegador |

## 3. Peticiones al API

Los interceptores solo actúan sobre `API_URL`: **el token nunca sale hacia otro servidor**. De fuera hacia dentro:

| Orden | Interceptor | Qué hace |
|---|---|---|
| 1 | `loading` | Barra de carga. `SILENT` la evita |
| 2 | `auth` | Pone el token. Ante `AUTH_TOKEN_INVALID` renueva una vez y repite la petición |
| 3 | `retry` | Repite solo lecturas, hasta dos veces, ante un fallo de red o 502, 503 y 504 |
| 4 | `requestId` | Un UUID por intento |
| 5 | `workspace` | `X-Workspace-Id`, solo en las operaciones que lo piden |
| 6 | `error` | Traduce la respuesta a `ApiError` |

Qué rutas son públicas y cuáles piden espacio **sale del contrato** (`contract-routes.ts`, generado): no se mantiene a mano.

**Renovación (`TokenRefresher`).** El backend toma un refresh token usado dos veces por un robo y cierra todas las sesiones. Por eso:

- Todas las peticiones en espera comparten una sola renovación, que termina aunque la pantalla que la pidió se cierre.
- Una petición que llega tarde usa el token ya renovado.
- Nunca se repite sola si falla. Sin red, la sesión se conserva; si el servidor la rechaza, se cierra.
- Si la persona cierra sesión mientras tanto, la respuesta se descarta.

## 4. Cliente generado

`openapi/openapi.yaml` es una **copia** del contrato del backend. `npm run api:update` la actualiza y regenera `src/app/shared/api`, que se sube al repositorio pero **no se edita**. La CI falla si no corresponde.

## 5. Menú

`core/layout/navigation.ts` define las secciones y su módulo. La barra lateral y el riel son el mismo elemento con otro CSS. En el celular van Resumen, Semana, Metas y «Más»; si el espacio no usa Metas, Cuentas toma su lugar.

Mientras no hay espacio activo se muestra todo. Desde F2 siempre lo habrá dentro del marco.
