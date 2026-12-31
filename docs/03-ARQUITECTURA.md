# Arquitectura y convenciones

## 1. Carpetas

```
src/app
├── core/       Una sola vez en la app: sesión, HTTP, espacio activo, marco y menú
├── shared/     Reutilizable y sin estado: ui/, format/, i18n/ y api/ (cliente generado)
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
| Textos | `texts({ es, en })` al principio del archivo (sección 21). Nunca escritos en la plantilla |
| Fechas | `{{ fecha \| businessDate }}` y `todayIn(zona)`. Nunca `new Date('YYYY-MM-DD')` |
| Dato que el API omite | «—», nunca 0 |
| Formularios | `apiForm()` y `<app-field>` (sección 7). Nunca un `<input>` suelto |
| Diálogos | `Dialog` del CDK con `FORM_DIALOG` y `<app-dialog-frame>` |
| Datos de una página | `resource()` y `<app-load-state>`: cargando, error y reintentar |
| Confirmar | `askToConfirm()`, para lo que no se puede deshacer y para eliminar un movimiento |
| Avisos | `Toaster` si salió bien, con un botón si se puede deshacer. Un fallo se queda junto a lo que falló |
| Colores y medidas | Solo variables de `styles/_tokens.scss`: un color escrito a mano no cambia en oscuro |
| Botones y tarjetas | Clases `.btn`, `.btn-primary` y `.card` sobre elementos nativos |
| Accesibilidad | Un `h1` por página, controles de 44 px o más, y nada que se distinga solo por el color |
| Pruebas | `*.spec.ts` junto al código; `*.integration.spec.ts` contra el backend real; `e2e/` en el navegador |

## 3. Peticiones al API

Los interceptores solo actúan sobre `API_URL`: **el token nunca sale hacia otro servidor**. De fuera hacia dentro:

| Orden | Interceptor | Qué hace |
|---|---|---|
| 1 | `loading` | Barra de carga. `SILENT` la evita |
| 2 | `wake` | Publicada, espera a que el servidor despierte antes de enviar nada (ADR 0028) |
| 3 | `auth` | Pone el token. Ante `AUTH_TOKEN_INVALID` renueva una vez y repite la petición. `NO_RENEWAL` lo evita |
| 4 | `retry` | Repite solo lecturas, hasta dos veces, ante un fallo de red o 502, 503 y 504 |
| 5 | `requestId` | Un UUID por intento |
| 6 | `language` | El idioma de los mensajes del servidor |
| 7 | `workspace` | `X-Workspace-Id`, solo en las operaciones que lo piden. Ante `NOT_A_MEMBER` o `ROLE_INSUFFICIENT` vuelve a pedir los espacios |
| 8 | `timeout` | Límite de tiempo de cada intento |
| 9 | `error` | Traduce la respuesta a `ApiError` |

Qué rutas son públicas y cuáles piden espacio **sale del contrato** (`contract-routes.ts`, generado): no se mantiene a mano.

**Renovación (`TokenRefresher`).** El backend toma un refresh token usado dos veces por un robo y cierra todas las sesiones. Por eso:

- Las pestañas renuevan por turnos y la que renueva pasa el token a las demás (sección 6).
- Todas las peticiones en espera comparten una sola renovación, que termina aunque la pantalla que la pidió se cierre.
- Una petición que llega tarde usa el token ya renovado.
- Si no hay respuesta se repite dos veces, siempre dentro de los 60 s que acepta el backend. Sin red, la sesión se conserva; si el servidor la rechaza, se cierra.
- Si la persona cierra sesión mientras tanto, la respuesta se descarta.

## 4. Cliente generado

`openapi/openapi.yaml` es una **copia** del contrato del backend. `npm run api:update` la actualiza y regenera `src/app/shared/api`, que se sube al repositorio pero **no se edita**. La CI falla si no corresponde.

## 5. Menú

`core/layout/navigation.ts` define las secciones y su módulo. La barra lateral y el riel son el mismo elemento con otro CSS. En el celular van Resumen, Semana, Metas y «Más»; si el espacio no usa Metas, Cuentas toma su lugar.

«Ocultar menú» lo quita a partir de 768 px: `Shell.showMenu()` pone la clase `menu-hidden` y lo recuerda en `finanzas.menu` (ADR 0020).

Sin espacio activo (quien salió de todos) se muestra todo.

## 6. Sesión

| Pieza (`core/auth`) | Qué hace |
|---|---|
| `Session` | Quién está y su access token. Avisa a las demás pestañas |
| `RefreshTokenStore` | `localStorage`; en memoria si el navegador lo bloquea |
| `SessionLock` | Turno entre pestañas para lo que cambia el refresh token |
| `SessionStarter` | Al abrir la app: renueva, pide los espacios y elige uno |
| `Account` | Entrar, crear cuenta, cambiar la contraseña y cerrar sesión |
| `guards.ts` | `sessionGuard`, `guestGuard`, `anyoneGuard` y `linkGuard` |
| `LinkTokens` | El token de un enlace del correo, mientras la persona entra o confirma |
| `EmailConfirmation` | Confirmar el correo y pedir otro enlace |

- **Páginas con menú:** dentro de `Shell`, que lleva a Entrar en cuanto la sesión termina. **Páginas sin menú:** dentro de `AccessLayout`.
- Si no se puede comprobar la sesión (sin red), se muestra «No pudimos conectar» sin cambiar la dirección ni cerrar la sesión.
- Al cerrarse la sesión se vacían la persona y el espacio. **Un servicio que guarde datos en memoria debe vaciarse también.**

## 7. Formularios

`apiForm({ initial, rules, send, fieldOfCode })` (`core/forms`) usa los formularios con signals de Angular y añade lo común:

- Los errores del servidor vuelven a su campo (`errors[].field`, o `fieldOfCode` para un código del catálogo). Lo demás va a `form.error()`.
- El error de un campo aparece al salir de él si se escribió algo, o al intentar enviar; entonces el foco va al primero.
- Un 429 bloquea el envío y el botón cuenta lo que falta.

Ejemplo completo: `features/access/login-page.ts`.

## 8. Espacios

| Pieza (`core/workspace`) | Qué hace |
|---|---|
| `ActiveWorkspace` | La lista de espacios y con cuál se trabaja. Recuerda el último |
| `Workspaces` | Cambiar, crear, guardar, salir y volver a pedir la lista |
| `guards.ts` | `moduleGuard`, `editorGuard` y `ownerGuard`. Van en rutas **hijas** de la que lleva `sessionGuard` |
| `SpaceFields` | Campos comunes a configurar, crear y cambiar un espacio |

- **Al cambiar de espacio la página se crea de nuevo** (`Shell.pageKey`). Los datos viven en la página, así que no queda nada del anterior. **Un servicio que guarde datos entre páginas debe separarlos por espacio.**
- **Rol:** la pantalla esconde lo que no se puede hacer con `isOwner()` y `canEdit()`. Quien decide es el servidor.
- **Enlaces de los correos** (`/verify-email`, `/invitations`): `linkGuard` guarda el token y lo quita de la dirección. La página lo lee de `LinkTokens`.
- **Vencimientos:** `formatExpiry(instante, now())` con `liveNow()`, para que el plazo baje solo. Al llegar a cero, `/invitations` pregunta al servidor: el reloj del equipo puede estar mal.
- **Invitación:** `accept: true` significa que la persona ya dijo que sí. Al volver a `/invitations` con todo listo, se une sin preguntar otra vez.

## 9. Cuentas y categorías

- **Saldos:** la ficha (`/accounts`) y el saldo (`/accounts/balances`) vienen por separado y se juntan en `overview()`. El total suma `balanceBase` en céntimos; si a una cuenta le falta el tipo de cambio, no entra y se dice cuál es.
- **Una cuenta** (`/accounts/:accountId`, `AccountPage`): su saldo, lo pendiente y sus movimientos por mes, de 50 en 50. Al recargar vuelve a pedir las mismas páginas que ya se veían. `TransactionList` recibe `of` y da el signo de una transferencia visto desde esa cuenta, con lo que llegó en su moneda. Al final sale «Saldo inicial y correcciones»: sumado a los movimientos da el saldo.
- **Mover dinero:** `Transactions.moveMoney()` abre el formulario de siempre fijado en Transferencia, con su explicación (`explains`).
- **«Pagar» se apaga sin deuda:** en la ficha de la tarjeta y en su página, también con saldo a favor.
- **Deuda en positivo:** en una tarjeta la persona escribe 850 y se envía `-850`. Solo `account-dialog.ts` cambia el signo.
- **Corregir el saldo:** al editar se enseña el saldo de hoy, no el inicial. `openingFor()` calcula el saldo inicial con el que la cuenta queda en lo escrito, con los datos del momento de guardar. Si no se toca, no se envía y el servidor conserva el suyo.
- **Montos en formularios:** `optionalAmount` y `positiveAmount` validan según la moneda (en pesos chilenos no hay céntimos), y `amountText` vuelve a mostrar el monto guardado.
- **Eliminar:** `delete-account-dialog.ts` ofrece archivar o borrar con los movimientos, y vuelve a contarlos justo antes (ADR 0006).
- **Tarjeta en dos monedas** (ADR 0029): son dos cuentas unidas por `mainCardId`. `overview()` esconde la segunda y la deja en `extra` de la principal: quien recorra las cuentas sin pasar por ahí verá dos. `cardDebts()` da las tres cifras, también si la tarjeta aún no usó la otra moneda.
- **Moneda de una compra:** `TransactionForm` enseña la tarjeta una sola vez y pregunta la moneda. Si la otra aún no existe, la imagina con el id `new:…` y la activa al guardar (`joinCurrency()`).
- **Pagar la tarjeta en dos monedas:** `PayCardDialog`. `proposal()` reparte lo que se propone y `overDebt()` es lo que se ofrece como intereses. Una sola petición, `POST /accounts/{id}/card-payments`. Las tarjetas de una moneda siguen con el formulario de siempre.
- **«Mes a mes»** (`CardHistory`): solo pinta `GET /accounts/{id}/card-months`. Si falla, el resto de la página se ve igual.
- **Tipos de cuenta:** en la lista del formulario, los de la app van por su código y los propios por su id. «+ Crear tipo…» lo crea al guardar y lo deja elegido: si la cuenta falla, no se crea dos veces.
- **Mismo nombre:** dos cuentas pueden llamarse igual. Donde solo se ve el nombre se usa `accountLabels()`, que añade tipo y moneda a las repetidas (ADR 0007).
- **Categorías:** un solo nivel. `categoryTree()` pone en el primero a la que perdió a su categoría, para que no desaparezca de la lista. Cada tarjeta muestra sus acciones (Editar, Mover, Eliminar y «+ Subcategoría») y la rejilla usa todo el ancho.
- **Primer espacio:** el registro no crea ninguno. `spaceGuard` lleva a `/welcome` a quien no tiene (ADR 0018).
- **Primeras categorías:** `/welcome/categories` ofrece ejemplos y crea solo los elegidos. Es opcional: sin ninguna, el formulario de movimientos pide el nombre de la primera (ADR 0009).

## 10. Movimientos

Están en `core/transactions` porque los usan Resumen, Semana, Cuentas y el registro rápido.

| Pieza | Qué hace |
|---|---|
| `Transactions` | `open()` abre el formulario, `remove()` elimina con «Deshacer» y `onChange()` avisa a las páginas para que vuelvan a pedir sus datos |
| `TransactionEditor` | Pide cuentas, categorías, proyectos y tipos de cambio, y muestra el formulario |
| `TransactionForm` | Registrar y editar. Un campo se llama como en el contrato, para que los errores del servidor vuelvan a él |
| `entry.ts` | Las reglas, sin pantalla: qué se pregunta según las monedas, si alcanza el dinero, qué se envía y la clave de cada intento |
| `TransactionList` | Una fila por movimiento, con «Editar» y «Eliminar» a la vista. Si está pendiente, se confirma |
| `SettleTitle`, `Settle`, `SettleDialog` | Confirmar un pendiente o adelantar un fijo, con su día y su monto. Lo usan Semana, Resumen y Fijos |
| `describe()` | Un movimiento en palabras: título, día, cuenta y monto. Igual en todas las pantallas |

- **Editar reemplaza el movimiento entero:** lo que no se ve (el trabajo de un proyecto, un módulo apagado) se vuelve a enviar.
- **`origins()`** son las cuentas de «Desde»: sin tarjetas si el destino es una tarjeta (ADR 0008, decisión 11).
- **Lo archivado** solo aparece si el movimiento que se edita ya lo tenía.
- **Una página que muestra dinero** llama a `Transactions.onChange()` en su constructor.

## 11. Semana y Resumen

- **El periodo va en la dirección:** `/summary?month=2026-11`, `/week?date=2026-12-07` y `/week?view=month`. Sin nada, o con una fecha que no existe, es hoy. `PeriodNav` son enlaces, así «atrás» vuelve al periodo anterior.
- **Los totales los calcula el servidor** (`/reports/monthly`, `/reports/weekly`, `/reports/by-category`). La web solo divide entre 7 para el gasto diario y suma las categorías que no caben.
- **El reporte semanal se pide por mes** y trae semanas completas: pasar a otra semana del mismo mes no pide nada.
- **`markOf()`** marca lo que se ve en su día pero no suma como parece: pendientes, compras con tarjeta y pagos de tarjeta. Repite el criterio de `R2dbcReportQuery` del backend; si cambia allí, cambia aquí.
- **`overview()`** (`core/accounts`) junta cuentas y saldos para Cuentas y Resumen.
- **`Figures`** son las cifras grandes; las usan también Metas, Proyectos y Reportes.

## 12. Cuotas y fijos

| Pieza | Qué hace |
|---|---|
| `estimate()` | La cuota aproximada antes de crear el plan. Repite `ScheduleGenerator` del backend |
| `dueUntil()` | Cuotas sin pagar hasta un día. La usan Cuotas y el Resumen |
| `payable()`, `PaidInstallments` | Qué cuotas pueden ir en un pago de la tarjeta, y elegirlas en el formulario |
| `cardRole()` (`core/transactions/cards.ts`) | Si un movimiento es una compra con tarjeta o el pago de una. Lo usan las listas, Semana y el formulario. `staysOnCard()`: las compras que solo se ven en la tarjeta |
| `upcoming()`, `reloadWhileArriving()` | Los fijos que aún no son movimientos, para verlos en su día, y esperar a que el servidor anote el de hoy |
| `totals()` | Suma por moneda: la del espacio y, aparte, las demás |
| `Once` | Crear sin `Idempotency-Key`: tras un fallo de red mira si ya llegó |
| `CategoryField`, `categories.ts` | Elegir una categoría o crearla. Lo usan los planes y los fijos |
| `rememberRate()` | Guarda el tipo de cambio escrito, para proponerlo después |
| `openForm()` | Abre un formulario que ya tiene sus datos |

- **El plan elegido va en la dirección:** `/installments?plan=…`.
- **Pagar la tarjeta:** primero se guarda el pago y luego se marcan sus cuotas, con el id de ese pago (ADR 0022).
- **Cada semana:** `dayOfWeek` en vez de `dayOfMonth`. `timesIn()` cuenta cuántas veces cae un fijo en un mes, entre su comienzo y su fin; repite `Schedule` del backend. La página enseña un mes (`?month=`): este o, si ya no queda nada por anotar en él, el del próximo fijo (`monthToShow()`).
- **Editar un fijo lo reemplaza entero:** pausar también envía lo demás, o perdería su fecha de fin.
- **Adelantar un fijo:** se envía la fecha que se ve (`dueDate`). Repetirlo no anota el mes siguiente: da 409 `OCCURRENCE_NOT_PENDING`.
- **Un fijo que toca hoy** lo anota el servidor en menos de un minuto, no al guardar. En las pruebas de integración, cada 3 segundos (`RECURRING_JOB_INTERVAL`).

## 13. Proyectos

| Pieza | Qué hace |
|---|---|
| `project.ts` | Las cuentas, sin pantalla: porcentaje, estado tras un pago, reparto en pagos y «Pago 3 de 4» |
| `timeline.ts`, `TimelineDialog` | El plazo: días que van, días que faltan, color y calendario |
| `ProjectsPage`, `ProjectDetail` | La lista y el detalle |
| `PaymentDialog`, `ScheduleDialog` | Anotar un pago hecho y programar los que vienen |
| `payingMoney()` | La moneda de la cuenta elegida y su tipo de cambio. Lo usan los dos anteriores |

- **El proyecto elegido va en la dirección:** `/projects?project=…`.
- **Las cifras son las de `GET /projects/{id}/summary`.** Van en la moneda del espacio; cada pago, en la de su cuenta.
- **`statusAfter()`** repite la regla de estados del servidor para decir cómo quedará un trabajo antes de guardar; si cambia allí, cambia aquí.
- **`rangeOf()`** repite la regla del servidor para la duración: la fecha que falte en el proyecto sale de sus trabajos.
- **`statusOf()`** da el estado que se enseña; `project.status` es solo el guardado. En pantalla se usa siempre el primero.
- **`pending()`** parte lo que falta pagar en programado y sin programar. Sus dos partes suman siempre la cifra de «Falta pagar».
- **La vista elegida** (trabajos, por pagar, pagados) no va en la dirección: al cambiar de proyecto se vuelve a los trabajos.
- **Una cifra que se toca** lleva `action` en `Figures`; responde toda la tarjeta.
- **`itemsBudget()`** suma solo los presupuestos de los trabajos, como el servidor cuando el proyecto no tiene total. El presupuesto que vale lo da el servidor.
- **`costOf()`** dice cuánto cuesta el proyecto con lo que se sabe hoy: pagado + programado + lo que falta de sus trabajos. De ahí salen lo que queda libre y los avisos, con las mismas cifras de las tarjetas.
- **Lo pagado sin trabajo** es la resta entre lo pagado del proyecto y lo de sus trabajos.
- **Sin presupuesto** no es 0: no hay porcentaje, barra ni «Falta pagar».

## 14. Metas de ahorro

| Pieza | Qué hace |
|---|---|
| `goal.ts` | Las cuentas, sin pantalla: estado, orden, meses, plazos y cómo queda la meta tras un aporte |
| `GoalsPage`, `GoalDetail` | La lista y el detalle, con `?goal=…` en la dirección |
| `GoalContributions`, `ContributionDialog` | Aportes y retiros: por mes, uno por uno, y anotarlos o corregirlos |
| `GoalSimulator` | «Si aporto tanto, ¿cuándo llego?» y cuánto haría falta en cada plazo |
| `GoalProfile` | Foto, frase, gastos y lugares |
| `shrinkPhoto()` | Reduce la foto a 1600 px y la pasa a JPEG antes de subirla |
| `core/savings/saved.ts` | Lo ahorrado en un mes. Lo usan Metas y el Resumen |

- **`statusOf()`** da el estado que se enseña; `goal.status` es solo el guardado.
- **`toInput()`** arma el `PUT`, que reemplaza la meta entera. Si el monto sale de los gastos (`targetFromItems`) no lo envía: quedaría fijo.
- **Un aporte con `transactionId`** es una transferencia: se edita con el formulario de movimientos y se elimina con `deleteTransaction`. No ofrece «Deshacer», porque el servidor no restaura un movimiento que es de una meta.
- **Un apunte no se puede editar en el servidor:** se crea el nuevo y después se elimina el anterior. La misma `Idempotency-Key` evita duplicarlo si se corta a la mitad.
- **`hasRhythm()`** dice si ya se puede hablar de «tu promedio»: aportes en 3 meses distintos de los últimos 6. Lo usan el detalle, los aportes y el simulador.
- **El simulador** espera 300 ms, no muestra la barra de carga (`SILENT`) y conserva el último resultado mientras llega el siguiente.
- **La foto exige sesión:** `GoalPhoto` la pide con el cliente HTTP y suelta la memoria al cambiarla o salir.
- **Compartido con Proyectos:** `shared/ui/master-detail.scss` (lista y detalle), `ProgressBar` y `hasWords()` (buscar sin tildes).
- **`exchanging()`** (`core/transactions`) lleva el tipo de cambio cuando el monto y la cuenta están en monedas distintas. Lo usan los aportes.

## 15. Reportes

| Pieza | Qué hace |
|---|---|
| `report.ts` | Las cuentas, sin pantalla: periodos, sumas, promedio, variación y qué tipo de cambio falta |
| `bars.ts`, `BarChart` | Dónde va cada barra, y el gráfico. Las negativas bajan desde la línea del cero |
| `CategoryTable` | Las categorías contra su promedio, y las compras dentro de «Pago de tarjetas» |
| `RateForm` | Guardar el tipo de cambio que falta para sumar lo que viene |
| `shared/format/csv.ts` | El archivo, su nombre y la descarga |

- **El periodo y la cuenta van en la dirección:** `/reports?period=3m&account=…`. Una cuenta que no existe es como ninguna.
- **Cada bloque pide lo suyo:** cambiar el periodo o la cuenta solo vuelve a pedir `/reports/monthly` (con «Mes», también `/reports/weekly`), y si un bloque falla los demás se ven.
- **`shown`** conserva el periodo anterior, atenuado, mientras llega el nuevo. Los títulos salen de esos mismos datos, no de la dirección.
- **`weekSteps()`** reparte el mes en semanas y repite el criterio de `R2dbcReportQuery`, como `markOf()` en Semana; si cambia allí, cambia aquí.
- **`averageOf()`** calcula el promedio con los meses terminados; no usa el del servidor (ADR 0015, decisión 5).
- **Un gráfico nuevo** lleva cerca una tabla con sus montos: el dibujo no lo lee el lector de pantalla.

## 16. Presupuestos, importación e historial

| Pieza | Qué hace |
|---|---|
| `budgets/budget.ts` | Las cuentas, sin pantalla: gasto por categoría, cuánto queda, total, gastos sin límite y qué falta copiar |
| `BudgetsPage`, `BudgetDialog` | `/budgets?month=…`, y poner o cambiar un límite, también creando su categoría |
| `imports/import-file.ts` | Las filas para la pantalla y el archivo de ejemplo |
| `ImportPage` | `/settings/import?batch=…`: una página que cambia según el estado del lote |
| `history/history.ts` | Convierte una entrada en una frase y su detalle |
| `HistoryPage` | `/settings/history?entity=…`, solo para el dueño |

- **`spentBy()`** suma varios reportes: con «al pagar», las compras con tarjeta vienen aparte (ADR 0016, decisión 2).
- **Una entidad o un campo nuevos en el historial** se añaden en `ENTITIES` y `FIELDS`. Mientras no estén, la página funciona y los omite.
- **Los estados de proyectos y metas** (`PROJECT_STATUS`, `GOAL_STATUS`) están en `shared/format/labels.ts`, porque el historial también los nombra.
- **Al corregir**, una entrada trae campos con `before` y `after` iguales: dicen de cuál se trata. `whatOf()` y `aboutOf()` los usan, y `changesOf()` los omite.
- **`Session.rename()`** cambia el nombre en todas las pestañas, como `confirmEmail()`.
- **Tras importar o deshacer** se llama a `Transactions.notify()`, como al guardar un movimiento.

## 17. Eliminar la cuenta o un espacio

| Pieza | Qué hace |
|---|---|
| `DeleteAccountPage`, `RecoverAccountPage` | `/settings/delete-account` y `/recover-account`: pedirlo, y lo único que se ve después. Comparten `DeleteAccountForm` |
| `DeleteSpacePage` | `/settings/delete-space/:workspaceId`: borrar un espacio propio en 14 días, pasarlo en el momento o invitar a alguien de fuera a quedárselo |
| `SpaceChoiceCard`, `SaveSpacesCard` | Lo que comparten las dos páginas: elegir qué hacer con un espacio y descargar su copia (sección 19) |
| `LeaveSpaceDialog` | Salir de un espacio, con la contraseña |
| `DeletionNotice` | En el marco de la app: la franja de un espacio que se borrará |
| `Account.requestDeletion()`, `Account.recover()` | La primera vez cierra la sesión. Recuperar llega a todas las pestañas |
| `FOR_WORKSPACE` | Contexto HTTP para pedir algo de un espacio que no es el activo, sin cambiar de espacio |

- **`ActiveWorkspace.canDelete()`** solo oculta el botón del único espacio: quien lo impide es el servidor.
- **Si alguien entra o sale mientras se decide**, el servidor lo dice y la página vuelve a pedir los miembros: una elección que ya no vale se desmarca.
- **`displayable()` vive en `core/http`**, no junto a `apiForm`: el marco de la app lo usa, y desde allí metía la librería de formularios (67 kB) en la primera carga.
- **La prueba contra el servidor real** adelanta la fecha en la base temporal (`DB_CONTAINER`), porque no se pueden esperar 14 días.

## 18. Novedades del espacio

| Pieza | Qué hace |
|---|---|
| `News` | Los últimos cambios y cuántos hay sin ver (ADR 0019). `elsewhere()`: los otros espacios propios con algo sin ver (ADR 0023) |
| `NewsButton`, `NewsDialog` | La campana, en el menú y en «Más», y la lista |
| `history.ts`, `historyNames()` | En `core/history`: cuentan un cambio con palabras. Los usa también la página del historial |

## 19. Copia de seguridad

| Pieza | Qué hace |
|---|---|
| `core/backup/backup-file.ts` | Leer qué trae un archivo por su primera línea y proponer un nombre libre |
| `SaveSpacesCard` | Descargar la copia de cada espacio propio |
| `RestoreCard` | Elegir el archivo, ver qué trae, decidir y cargarlo |
| `BackupPage`, `FirstBackupPage` | `/settings/backup`, y `/welcome/backup` para quien no tiene espacios |
| `Workspaces.restore()` | Carga la copia y abre el espacio nuevo |

- **El navegador no comprueba la copia:** solo reconoce que lo es. Que esté completa y sea válida lo decide el servidor (`BACKUP_INVALID`).
- **Una tabla nueva en el backend** no cambia nada aquí. Para contarla en el resumen, se añade en `THINGS` y en sus textos.

## 20. Apariencia

| Pieza | Qué hace |
|---|---|
| `Appearance` (`core/layout`) | Pone `data-theme` y `data-color` en la página. El tema es de cada equipo; el color, de la cuenta |
| `public/theme.js` | Lo mismo, antes de que la app arranque. **Usa las mismas claves:** si cambian, cambian en los dos |
| `styles/_palette.scss` | Los cuatro tonos de cada color, en claro y en oscuro |
| `AppearanceCard` | Elegirlos, en Ajustes |

- **Un par nuevo de texto y fondo** se añade a `PAIRS` en `e2e/appearance.spec.ts`, que mide el contraste de los 16 juegos.
- **Una página nueva** en `PAGES` (`e2e/layout.spec.ts`) se revisa sola en claro y en oscuro.

## 21. Idioma

Español e inglés (ADR 0025). Se elige en Ajustes → Apariencia y se guarda en la cuenta.

| Pieza | Qué hace |
|---|---|
| `public/theme.js` | Decide el idioma antes de que la app arranque: el guardado en este navegador o, la primera vez, el del navegador |
| `LANGUAGE` (`shared/i18n`) | Lo lee una sola vez. No cambia con la página abierta |
| `AppLanguage` (`core/auth`) | Lo guarda en la cuenta. Al entrar o abrir la app, si la cuenta usa otro, recarga y no deja seguir nada más |
| `languageInterceptor` | Manda `Accept-Language` al API: los errores llegan en el idioma de la app |

- **Los textos de un archivo** van arriba, en `const TEXT = texts({ es: {…}, en: {…} })`. En el código, `TEXT.clave`; en la plantilla, `t.clave`, con `protected readonly t = TEXT`. La clave es el texto en inglés abreviado. Si después se mejora el texto, la clave puede quedarse.
- **Con huecos:** una función que recibe `Value`, como `deleteSpace(name)`. No se juntan trozos.
- **Una y varias:** la pareja `['cuenta', 'cuentas']` y `counted(3, TEXT.accounts)`. Una lista, con `listed(names)`: «PEN y USD», «PEN and USD».
- **El inglés se escribe, no se traduce:** el de Estados Unidos, como lo diría una app hecha allí. Anotar = add (no «record»), fijo = recurring transaction, compra en cuotas = installment plan, archivar y reactivar = archive y unarchive, ceder un espacio = transfer, novedades = activity. `30%` junto, con `PERCENT`; los ejemplos, `e.g., Gym`.
- **Comillas:** «» en español, “” en inglés.
- **Fechas:** siempre con `shared/format/dates.ts`. Dentro de una frase, `formatExpiry(…, { inside: true })`: pasar a minúsculas estropearía «Dec». Un mes, con `inSentence(…)`: «diciembre», pero «December». Unos días seguidos, con `formatDays(…)`.
- **`npm run lint`** ejecuta `tools/check-texts.mjs`: textos sueltos, claves sin usar y español en la parte inglesa, en toda la web.
- **`e2e/language.spec.ts` y `e2e/language-pages.spec.ts`** abren las páginas en inglés, con datos y sin ellos, y buscan palabras en español. Una página o un cuadro nuevo entra en su lista. Las frases que se arman por partes se prueban en `src/app/english.spec.ts`.
- **Siguen en español:** lo que escribe la persona y las categorías que ya creó el servidor: «Proyectos» e «Intereses y comisiones» nacen en el idioma de quien las estrena (“Projects”, “Interest and fees”).

## 22. Publicación y versiones nuevas

Decisiones en el ADR 0026.

- **Imagen de Docker:** la usa el piloto. `tools/nginx.mjs` escribe la configuración de nginx a partir de `vercel.json`, y no compila si encuentra una regla que no sabe traducir.
- **La web publicada** se compila con `npm run build:published` y llama directo al API (ADR 0028). La dirección se cambia con `node tools/published.mjs https://…`, nunca a mano: va en la app y en la política de seguridad.
- **Servidor dormido:** `ServerWake` espera a que despierte antes de enviar nada, y `WakeNotice` lo dice en pantalla. Solo actúa si `environment.wakeUrl` tiene dirección.
- **Visitas:** `Visits` las cuenta en Vercel si `environment.countVisits` está activo, solo en la publicada (ADR 0030). Envía la ruta de `app.routes.ts`, nunca la dirección real.
- **Cabeceras y caché:** solo en `vercel.json`. No cambiar su `framework` ni alargar la caché sin leer el ADR 0028 (decisiones 11 y 12). `npm run e2e` compila y sirve `dist` con ellas (`tools/serve-dist.mjs`). `expectSound()` falla si la política de seguridad bloqueó algo.
- **Descargar un trozo al usarlo:** siempre con `NewVersion.load(() => import('…'))`. Si ya no existe, recarga o avisa. Las rutas ya lo tienen.
- **Hoy:** en una página, `inject(Today).date`, que cambia sola a medianoche. En un diálogo vale `todayIn()` al abrirlo.
- **Crear algo que mueve dinero:** dentro de `Transactions.creating()`. Tras un corte de red, la página de atrás se pone al día.
- **`mayHaveArrived(error)`** dice si pudo haberse guardado aunque diera error.
- **Un aviso que hay que atender** lleva `stays: true` en `Toaster.show()`. Los avisos viven fuera de `app-root`: dentro, un diálogo abierto los ocultaría al lector de pantalla.
- **Pruebas en Safari:** el proyecto `movil-safari` de Playwright. La primera vez, `npx playwright install webkit`.

## 23. App instalada

Decisiones en el ADR 0027.

| Pieza | Qué hace |
|---|---|
| `public/manifest.json` | Nombre, colores e iconos con los que se instala |
| `tools/icons.mjs` | Dibuja `public/icons` a partir de `favicon.svg`. Solo si cambia el dibujo |
| `ngsw-config.json` | Qué archivos se guardan en el equipo. **Nunca `/api`** |
| `Install` (`core/layout`) | De qué forma se puede instalar en este navegador. Se crea con la app, porque el navegador avisa una sola vez |
| `InstallCard` | La tarjeta de Ajustes |
| `AppUpdates`, `UpdateNotice` | Buscan otra versión y muestran la franja «Actualizar» |

- **Solo existe en la compilación de producción:** con `npm start` no hay service worker.
- **Un archivo nuevo en `public/`** que haga falta al arrancar se añade a `ngsw-config.json`.
- **Probarla en un Android, por cable:** depuración USB activada, `chrome://inspect/#devices` → Port forwarding, `8081` → `localhost:8081`, y abrir `http://localhost:8081` en el Chrome del celular, con el piloto encendido.
- **Desactivarla:** quitar `"serviceWorker"` de `angular.json` y publicar.
