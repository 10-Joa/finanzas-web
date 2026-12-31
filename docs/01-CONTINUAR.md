# Cómo retomar el proyecto (léelo primero)

> Para que cualquier sesión —tuya o de una IA con la conversación vacía— continúe sin perder contexto. Se actualiza **al cerrar cada paso**. Última actualización: paso F11 (botones a la vista, fijos semanales y tarjeta en soles y dólares). Falta crear los servicios (F10G).

## 1. Qué es y en qué punto está

Frontend de **Finanzas Personales**: Angular 22, pensado primero para el celular, sobre el contrato `openapi.yaml` del backend.

| Repositorio | Qué es |
|---|---|
| `https://github.com/10-Joa/finanzas-web` | Este |
| `https://github.com/10-Joa/finanzas-backend` | API, completo (paso 35). En el equipo de la persona está al lado: `../finanzas-backend` |

La carpeta `../finanzas-api` es una copia antigua del backend: **no se usa ni se sube nada desde ella**.

| Paso | Contenido | Estado |
|---|---|---|
| F0 | Fundación: cliente del API, interceptores, diseño, menú, pruebas y CI | **Hecho** |
| F1 | Acceso: entrar, crear cuenta, contraseñas, sesión entre pestañas | **Hecho** |
| F2 | Espacios y ajustes: miembros, invitaciones, confirmar correo y sesiones | **Hecho** |
| F3 | Cuentas, tarjetas, tipos de cuenta propios, estado de cuenta y categorías | **Hecho** |
| F4A | Registrar y editar movimientos; «Pagar» y «+ Compra» en las tarjetas | **Hecho** |
| F4B | Semana y Resumen | **Hecho** |
| F5 | Recurrentes («Fijos») y cuotas | **Hecho** |
| F6 | Proyectos | **Hecho** |
| F7 | Metas de ahorro | **Hecho** |
| F8 | Reportes | **Hecho** |
| F9 | Presupuestos, importación e historial | **Hecho** |
| F10A | Eliminar mi cuenta o un espacio, y crear el primero | **Hecho** |
| F10B | Iconos en el menú y botón para ocultarlo | **Hecho** |
| F10C | Copia de seguridad, y cuotas dentro del pago de la tarjeta | **Hecho** (necesita el paso 28 del backend) |
| F10D | Novedades de cada espacio, color de la app y modo oscuro | **Hecho** (necesita el paso 29 del backend) |
| F10E1 | Inglés: base, fechas, entrar, menú, Ajustes y espacios | **Hecho** |
| F10E2 | Inglés: el resto de las páginas | **Hecho** |
| F10E3 | Inglés: mensajes y correos del backend, y el selector en Ajustes | **Hecho** (necesita el paso 30 del backend) |
| F10F0 | Correcciones antes de publicar: seguridad, versiones nuevas, edición simultánea, accesibilidad | **Hecho** (necesita el paso 31 del backend) |
| F10F1 | Prueba piloto en el equipo: web, API y base en Docker, con sus datos y sus puertos | **Hecho** (se maneja desde el backend, paso 32) |
| F10F2 | Instalarla en el celular (PWA) y avisar de versiones nuevas | **Hecho** |
| F10F3 | Anotar sin conexión | Más adelante (decisión de la persona) |
| F11 | Antes del pase: «Editar» y «Eliminar» a la vista, fijos semanales y tarjeta en soles y dólares | **Hecho** (necesita el paso 35 del backend) |
| F10G | Publicación: web en Vercel, API en Render y base en Neon | Código listo y corregido tras la revisión final (necesita el paso 33 del backend); **siguiente**, crear los servicios. La guía es `../subida/PROCESO-DE-SUBIDA.md`, solo en el equipo de la persona |

**Al retomar:**

1. `git status` y `git pull`: comprobar que el paso anterior ya está en `main`.
2. `npm ci`, `npm run lint`, `npm test` y `npm run e2e`: todo en verde antes de tocar nada.
3. Si la persona encontró un fallo al probar, corregirlo primero.
4. Leer el paso siguiente en `02-PLAN.md`, las convenciones de `03-ARQUITECTURA.md` y las notas de ese módulo en `../finanzas-backend/docs/04-FRONT.md`.
5. Mirar las pantallas del paso en `../documentacion/pantallas/Finanzas diseño de pantallas-png` (solo en el equipo de la persona).
6. Si el contrato cambió, `npm run api:update`.
7. Enseñar el plan del paso y preguntar **solo** lo que la persona tenga que decidir.

**Qué manda si hay contradicción:** el contrato, después `finanzas-backend/docs`, después estos documentos y al final `documentacion`.

## 2. Acuerdos con la persona dueña del proyecto

- **Todo en español:** textos, comentarios, documentación y commits. Los identificadores del código y las rutas, en inglés, como en el backend.
- **Entrega:** los cambios quedan hechos en una rama `feat/paso-FN-…`, **sin commit ni push**. La persona los hace.
- **`PASO-FN-LEEME.md`** en la raíz (solo local, en `.gitignore`): qué trae, cómo probarlo, qué requiere su revisión, qué se verificó y qué no, y los commits listos para pegar. Bloques cortos, y cada `git add` nombra **cada archivo con su ruta**, nunca carpetas (excepción: `src/app/shared/api`, que es generado).
- **El paso se entrega ya marcado «Hecho»** aquí, en `02-PLAN.md` y en `finanzas-backend/docs/05-PLAN.md`. Por eso cada paso lleva también una rama y un commit pequeños en el backend.
- **Criterio:** la persona delega las decisiones de diseño. Se decide, se explica en pocas líneas y se documenta. Lo que cambia el contrato, borra algo o cuesta dinero se pregunta.
- **El contrato no se cambia sin avisar.** Si hace falta, es un cambio aditivo en `finanzas-backend`.
- **Pantallas sin diseño:** se proponen al llegar a su paso, con el mismo estilo (`02-PLAN.md`, sección 4).
- **Commits:** mensajes normales en español, sin `Co-Authored-By` ni otra atribución.
- **Repositorio público:** nada de claves, correos ni datos reales. Los commits usan el correo privado de GitHub (`git config user.email` ya está puesto en este repositorio).

## 3. Definición de terminado

- Fiel al diseño en 360, 820 y 1280 px, y a los estados: cargando, vacío, error y sin permiso (`VIEWER`).
- `npm run lint`, `npm test`, `npm run e2e` y `npm run build` en verde. Si el paso toca la sesión o el HTTP, también `npm run test:integration`.
- Cada regla de negocio de la pantalla tiene su prueba, y se comprueba **rompiéndola a propósito** que la prueba falla.
- Cada página nueva entra en la lista `PAGES` de `e2e/layout.spec.ts` (accesibilidad, desplazamiento lateral y tamaño táctil).
- Se prueba también a mano contra el backend real, no solo con respuestas simuladas.
- Documentación al día: este archivo, `02-PLAN.md`, `03-ARQUITECTURA.md` y un ADR si hubo decisiones.

## 4. Entorno

- Windows 11, Node 24.15 o superior, Docker y JDK 25.
- Desarrollo: backend en `http://localhost:8080` y web en `http://localhost:4200`. El API **solo acepta ese origen** (CORS).
- **No usar la base de desarrollo** (`finanzas-postgres`, puerto 5432) para verificar: `npm run test:integration` levanta una temporal y la elimina.

| Comando | Para qué |
|---|---|
| `npm start` | Desarrollo |
| `npm test` · `npm run test:watch` | Pruebas unitarias |
| `npm run e2e` | Navegador, en tres tamaños (compila para producción) |
| `npm run test:integration` | Contra el backend real, con base temporal: el cliente (Vitest) y la app con varias pestañas (Playwright). Usa los puertos 3000 y 18080. Se lanza desde **Git Bash** (en PowerShell, `bash` puede ser el de WSL). `SKIP_BUILD=1` usa el `.jar` ya compilado |
| `npm run test:published` | La versión que se publica, con el servidor en otro dominio y dormido |
| `bash piloto/piloto.sh`, en `../finanzas-backend` | La app entera en Docker, como publicada: http://localhost:8081. Guía en su `piloto/README.md` |
| `npm run lint` · `npm run format` | Revisar · dar formato |
| `npm run api:update` | Copiar el contrato del backend y regenerar el cliente |

## 5. Pendientes y decisiones abiertas

1. **Tarjetas en «Configura tu espacio»:** la primera cuenta solo puede ser efectivo, banco o ahorro. Las tarjetas piden más datos y se crean en Cuentas.
2. **Publicación:** la web llama directo al API en Render, sin proxy (ADR 0028). La sesión sigue en `localStorage`. La base y el API ya están publicados (2026-12-31); falta Vercel. Las visitas se cuentan con Web Analytics (ADR 0030).
3. **El nombre «Espacio»:** decidido, se queda por ahora («Space» en inglés). No volver a preguntarlo.
4. **El Resumen** lleva «Te queda en total», la suma de las cuentas, porque «Te queda del ingreso» no se entendía. «Ahorrado este mes» es una cifra más, no la sustituye.
5. **Novedades:** decidido, solo las ve el dueño, las de cada uno de sus espacios (ADR 0019 y 0023).
6. **El filtro por cuenta de Reportes** solo cambia las cifras y los gráficos (ADR 0015). La persona verá con el uso si vale la pena que filtre también las categorías y el CSV: necesita un cambio aditivo en el contrato.
7. **Idioma:** completo. El inglés no lo ha leído una persona nativa. En Entrar no hay selector: se usa el idioma del navegador.
8. **Anotar sin conexión (F10F3):** se deja para más adelante, si al usar la app hace falta. No empezarlo sin que la persona lo pida. Habría que guardar en el equipo, sin cifrar, cuentas, categorías y lo que falte por enviar.

9. **Intereses de la tarjeta:** se anota lo que cobra el banco. Calcularlos solos queda para más adelante.

## 6. Errores que ya se cometieron (para no repetirlos)

- Lo que pide el service worker no pasa por las respuestas simuladas de Playwright: por eso las pruebas lo bloquean, y `e2e/installed.spec.ts` usa un servidor de verdad.
- El service worker no avisa de versiones nuevas a la pestaña de la **primera** visita hasta que esta pide algo más: en las pruebas, recargar antes.
- Safari puede tardar un instante en pasar a una pestaña lo que otra borró de `localStorage`. La sesión que cerró la persona se daba por cerrada por el servidor, y solo fallaba a veces en la CI.
- `goBack()` justo después de tocar un enlace puede salir de la app: esperar antes a la dirección nueva.
- Las pruebas de navegador usaban el servidor de Angular, no lo que se publica: no podían ver que la política de seguridad dejaría la app sin estilos. Ahora usan `dist` con las cabeceras de `vercel.json`.
- `timeout({ first })` no sirve en un interceptor: el primer aviso de `HttpClient` es que la petición salió. Ver `timeout.interceptor.ts`.
- Safari no pone el foco en un botón al tocarlo con el ratón, y pierde un clic si la página se mueve al salir del campo anterior. En las pruebas: `press('Enter')` y `tap()`.
- Un componente puede llamar como quiera a sus textos (`transferHint`): al buscar lo que falta por traducir no vale una lista de atributos conocidos. Lo vio la prueba que recorre las páginas en inglés, no el control.
- Los textos de `texts()` se rellenan un instante después de dibujar la página, porque ya no están fijos en la plantilla: una prueba que mira nada más abrir puede ver botones vacíos. `expectSound()` espera al título.
- Tras tocar un control, un estilo calculado aún puede ser el de antes: en las pruebas, `expect.poll()` y no una lectura suelta.
- Un diálogo con un campo de fecha y los datos ya listos se abre con `openForm()`: si no, a veces deja un error `NG0950` en la consola.
- Un cuadro pone el cursor en su primer campo al abrirse. Una prueba que escribe antes en otro campo mete el texto en el primero, y solo falla a veces: esperar con `toBeFocused()`. Pasó también en la integración de las cuotas.
- Con un cuadro abierto, `getByRole` no encuentra lo que hay detrás: `toHaveCount(0)` pasa antes de tiempo. Esperar primero a que se cierre.
- Un botón que necesita los datos de la página va apagado hasta que llegan (`[disabled]="!data.hasValue()"`): si no, con la red lenta se toca y no pasa nada.
- Antes de escribir qué cuenta como gasto, mirar `cardAccountingMode`: con «al pagar», el pago de la tarjeta sí suma.
- `getByText('0 %')` también encuentra «30 %»: para comprobar que un porcentaje no está, mirar que no haya un dígito delante.
- Los importes llevan un espacio especial: en las pruebas, buscarlos con texto, no con una expresión regular.
- La renovación estaba **dentro** de los reintentos: con un fallo de red repetía sola el mismo refresh token y podía cerrar todas las sesiones. Va fuera; lo cubre una prueba.
- `new Date('2026-12-15')` es medianoche en UTC: en Lima muestra el día 14. Usar siempre `shared/format/dates.ts`.
- Al probar rompiendo una regla, comprobar que se cambió el código y no un comentario con el mismo texto.
- Con varias rutas `path: ''` hermanas, «/» entra en la primera **aunque ningún hijo coincida**. La guarda de acceso devolvía a «/» y la app se quedaba en un bucle. Por eso la redirección al Resumen es la primera ruta.
- Una prueba que se queda colgada puede ser un bucle de la app: ejecutar cada archivo con `npx ng test --watch=false --include=…` y un tope de tiempo.
- Quien tiene el turno de `SessionLock` no puede volver a pedirlo: dentro se usa `TokenRefresher.renew()`, nunca `refresh()`.
- Las guardas de una misma ruta corren **a la vez**: las que miran el espacio (`moduleGuard`, `ownerGuard`…) van en rutas hijas de la que lleva `sessionGuard`, o aún no hay espacio.
- Dos pestañas se enteran a la vez de que el correo está confirmado y las dos querían aceptar la invitación. Se une la que lo confirmó, y además por turnos.
- Un error del servidor en un campo bloquea el envío hasta que ese campo cambia. Es lo normal en los formularios con signals.
- En una prueba en inglés, la cuenta simulada también tiene que usar el inglés (`IN_ENGLISH`): si no, la app vuelve al español al abrir.
- La zona es la que dice el sistema, sin corregirla (decisión de la persona). En Windows el nombre depende del **país** configurado: con «Panamá», un equipo en Lima dice `America/Panama`. De la zona sale la moneda (`currencyOfZone`). Para comparar horas, `sameClock()`.
- En las pruebas, un interruptor de `.segmented` se marca con `getByRole('radio')`: el texto queda debajo del control.
- En las pruebas de navegador, una respuesta simulada llega al instante: tras un fallo simulado usar `click()`, no `check()` ni `uncheck()`, que exigen ver el estado intermedio.
- Los diálogos comparten el `id` del título: uno encima de otro se anuncia con el título del de abajo. El de encima lleva `ariaLabel`, como en `askToConfirm()`.
- Una prueba unitaria que abre una página con datos llama al backend de desarrollo si está encendido. Usar un `HttpBackend` simulado (`shell.spec.ts`).
- Un `effect` que escribe en el mismo modelo que lee se repite sin fin si no comprueba antes que el valor cambia. La página se congela y las pruebas solo dicen «no encontrado».
- Al romper reglas en una copia, ejecutar antes la copia **sin tocar** y contar solo pruebas falladas: si no compila, todo parece «detectado». En una copia con `node_modules` enlazado la fuente Inter no se resuelve: quitar su línea de `styles.scss`.
- En `es-PE` el mes 9 se escribe «Setiembre»: en las pruebas, `/Sep?tiembre/`.
- Leer un CSV como texto le quita la marca del principio (BOM): hay que volver a ponerla.
- El servidor de pruebas recarga la página si se guarda un archivo de `src/` mientras corren: «Execution context was destroyed». No tocar nada hasta que terminen.
