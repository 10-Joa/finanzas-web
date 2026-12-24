# Plan del frontend

> Estado y detalle de cada paso. Las reglas de cada módulo están en `finanzas-backend/docs/04-FRONT.md` («Notas del paso …») y no se repiten aquí. Qué endpoints usa cada pantalla: sección «Mapa de pantallas a endpoints» de `openapi/openapi.yaml`.

## 1. Estado

| Paso | Contenido | Estado |
|---|---|---|
| F0 | Fundación | **Hecho** (`03-ARQUITECTURA.md`, ADR 0001 a 0003) |
| F1 | Acceso | **Siguiente** |
| F2 | Espacios y ajustes | Pendiente |
| F3 | Cuentas y categorías | Pendiente |
| F4 | Movimientos, Semana y Resumen | Pendiente |
| F5 | Recurrentes y cuotas | Pendiente |
| F6 | Proyectos | Pendiente |
| F7 | Metas de ahorro | Pendiente |
| F8 | Reportes | Pendiente |
| F9 | Presupuestos, importación e historial | Pendiente |
| F10 | Pulido y publicación | Pendiente |

F1 a F4 van en orden. Después, F5 a F9 son independientes y se pueden reordenar. F10 cierra.

## 2. Pasos

### F0 · Fundación (hecho)

Cliente generado desde el contrato, interceptores (sesión, espacio, trazabilidad, errores, reintentos, barra de carga), dinero y fechas, tokens de diseño, menú en tres tamaños, pruebas y CI. Las secciones son páginas provisionales y **no hay sesión todavía**: el menú se ve entero.

### F1 · Acceso

- **Pantallas:** Login, Crear cuenta, Recuperar contraseña, Revisa tu correo, Nueva contraseña (`/reset-password#token=`), Cambiar contraseña (diálogo).
- **Piezas:** marco sin menú; guardas (con sesión y sin sesión, recordando a dónde se iba); campo de formulario con etiqueta, ayuda y error (`ApiError.messageFor`); primer diálogo, con `@angular/cdk` (instalarlo aquí); aviso breve de «guardado».
- **Al abrir la app** con un token guardado: `GET /me` y `GET /workspaces`, y elegir el espacio.
- **Decisión: dónde guardar el refresh token.** Propuesta: `localStorage`, con un bloqueo entre pestañas (`navigator.locks`) al renovar y releyendo el token después de obtenerlo.
  - `sessionStorage` no sirve: duplicar una pestaña copia el token y dos usos cierran todas las sesiones.
  - `IndexedDB` está igual de expuesto a un script malicioso y complica el código.
  - La cookie `HttpOnly` es lo más seguro, pero cambia el contrato y exige mismo dominio y protección CSRF.
- **Cuidado:**
  - `POST /auth/logout` no se renueva solo (ver `auth.interceptor.ts`): si el access token venció, renovar **antes** y enviar el refresh token nuevo.
  - Si entra alguien con otra sesión abierta, cerrar primero la anterior.
  - Cerrar sesión en una pestaña debe cerrar las demás (evento `storage`), y limpiar el espacio activo y lo que haya en memoria.
  - Leer `#token=` y limpiar la URL con `history.replaceState` antes de cualquier petición.
  - 429: mostrar cuánto falta (`ApiError.retryAfter`).
- **Pruebas extra:** dos pestañas renovando a la vez, contra el backend real.

### F2 · Espacios y ajustes

- **Pantallas:** Configuración inicial, Cambiar de espacio, Ajustes, Invitar miembro, Aceptar invitación, Invitación sin cuenta. **Por diseñar:** Confirmar correo (`/verify-email#token=`) y su aviso, Sesiones, Salir de un espacio.
- **Piezas:** `ActiveWorkspace` con datos reales y recordado entre visitas; guarda por módulo apagado y por rol.
- **Antes:** proponer el `required` del contrato (`01-CONTINUAR.md`, sección 5).
- **Cuidado:** al cambiar de espacio, descartar los datos del anterior; guardar el token de la invitación mientras se crea y confirma la cuenta; si `emailSent` es `false`, mostrar el enlace.

### F3 · Cuentas y categorías

- **Pantallas:** Cuentas (web y móvil), Nueva cuenta, Estado de cuenta de tarjeta. **Por diseñar:** Categorías.
- **Piezas:** campo de dinero (teclado numérico, dos decimales), tabla que en el celular pasa a tarjetas, confirmación antes de borrar.
- **Cuidado:** «eliminar» puede archivar; el total usa `balanceBase`, que puede faltar.

### F4 · Movimientos, Semana y Resumen

- **Pantallas:** Nuevo movimiento (web), Registro rápido (móvil), Editar movimiento, Semana (web y agenda), Resumen (web y móvil).
- Es el paso más grande. Se puede partir en **4A** (registrar y editar) y **4B** (Semana y Resumen).
- **Cuidado:** una `Idempotency-Key` por intento de guardado; tipo de cambio editable; aviso de posible duplicado; deshacer al borrar (`restore`). La cola sin conexión se diseña aquí y se completa con la PWA en F10.
- **Sustituye** la página provisional `/transactions/new`.

### F5 · Recurrentes y cuotas

- **Pantallas:** Cuotas (web y móvil), Nueva compra en cuotas, pendientes del Resumen. **Por diseñar:** Reglas recurrentes.

### F6 · Proyectos

- **Pantallas:** Proyectos (lista y detalle), Nuevo pago, Crear proyecto. Maestro y detalle en escritorio; dos rutas en el celular.

### F7 · Metas de ahorro

- **Pantallas:** Metas, Ficha de meta, Agregar aporte, Editar ficha, Crear meta, simulador y opciones por plazo.
- **Cuidado:** la foto se pide con el cliente HTTP y se reduce antes de subirla; el simulador espera 300 ms y usa `SILENT` para no mostrar la barra de carga.

### F8 · Reportes

- **Pantallas:** Reportes (web y móvil) y exportación CSV. Gráficos con `@defer`.
- **Decisión:** SVG propio o una librería. Se decide con los gráficos delante.

### F9 · Presupuestos, importación e historial

- **Por diseñar:** las tres.

### F10 · Pulido y publicación

- Modo oscuro (**por diseñar**; basta con redefinir `src/styles/_tokens.scss`), PWA instalable, cola sin conexión, revisión de accesibilidad con lector de pantalla, rendimiento, cabeceras de seguridad (CSP) y despliegue.

## 3. Vocabulario de la interfaz

Espacio (no «workspace»), Proyectos (no «obras»), Dueño, Editor y Visualizador, Responsable, «+ Nuevo movimiento» en todas partes.

## 4. Pantallas por diseñar

| Pantalla | Paso |
|---|---|
| Confirmar correo, Sesiones, Salir de un espacio | F2 |
| Categorías | F3 |
| Reglas recurrentes | F5 |
| Presupuestos, Importación, Historial | F9 |
| Modo oscuro | F10 |
