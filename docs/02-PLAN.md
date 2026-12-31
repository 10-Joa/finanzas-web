# Plan del frontend

> Estado y detalle de cada paso. Las reglas de cada módulo están en `finanzas-backend/docs/04-FRONT.md` («Notas del paso …») y no se repiten aquí. Qué endpoints usa cada pantalla: sección «Mapa de pantallas a endpoints» de `openapi/openapi.yaml`.

## 1. Estado

| Paso | Contenido | Estado |
|---|---|---|
| F0 | Fundación | **Hecho** (`03-ARQUITECTURA.md`, ADR 0001 a 0003) |
| F1 | Acceso | **Hecho** (`03-ARQUITECTURA.md`, secciones 6 y 7, ADR 0004) |
| F2 | Espacios y ajustes | **Hecho** (`03-ARQUITECTURA.md`, sección 8, ADR 0005) |
| F3 | Cuentas y categorías | **Hecho** (`03-ARQUITECTURA.md`, sección 9, ADR 0006 y 0007) |
| F4A | Registrar y editar movimientos | **Hecho** (`03-ARQUITECTURA.md`, sección 10, ADR 0008 y 0009) |
| F4B | Semana y Resumen | **Hecho** (`03-ARQUITECTURA.md`, sección 11, ADR 0010) |
| F5 | Recurrentes y cuotas | **Hecho** (`03-ARQUITECTURA.md`, sección 12, ADR 0011) |
| F6 | Proyectos | **Hecho** (`03-ARQUITECTURA.md`, sección 13, ADR 0012) |
| F7 | Metas de ahorro | **Hecho** (`03-ARQUITECTURA.md`, sección 14, ADR 0013 y 0014) |
| F8 | Reportes | **Hecho** (`03-ARQUITECTURA.md`, sección 15, ADR 0015) |
| F9 | Presupuestos, importación e historial | **Hecho** (`03-ARQUITECTURA.md`, sección 16, ADR 0016) |
| F10A | Eliminar mi cuenta o un espacio, y crear el primero | **Hecho** (`03-ARQUITECTURA.md`, sección 17, ADR 0017 a 0019) |
| F10B | Iconos en el menú y botón para ocultarlo | **Hecho** (ADR 0020) |
| F10C | Copia de seguridad de cada espacio | **Hecho** (ADR 0021 y 0022; backend, paso 28) |
| F10D | Novedades de cada espacio, color de la app y modo oscuro | **Hecho** |
| F10E1 | Idioma: base, fechas, entrar, menú, Ajustes y espacios | **Hecho** (`03-ARQUITECTURA.md`, sección 21, ADR 0025) |
| F10E2 | Idioma: el resto de las páginas | **Hecho** (`03-ARQUITECTURA.md`, sección 21) |
| F10E3 | Idioma: el backend y el selector | **Hecho** (`03-ARQUITECTURA.md`, sección 21; paso 30 del backend) |
| F10F0 | Correcciones antes de publicar | **Hecho** (ADR 0026) |
| F10F1 | Prueba piloto en Docker | **Hecho** |
| F10F2 | Instalable en el celular (PWA) | **Hecho** (ADR 0027) |
| F10F3 | Anotar sin conexión | Más adelante |
| F11 | Antes del pase: botones a la vista, fijos semanales y tarjeta en soles y dólares | **Hecho** (ADR 0029) |
| F10G | Publicación | Código listo; faltan los servicios |

F1 a F4 van en orden. Después, F5 a F9 son independientes y se pueden reordenar. F10 cierra.

## 2. Pasos

### F0 · Fundación (hecho)

Cliente generado desde el contrato, interceptores (sesión, espacio, trazabilidad, errores, reintentos, barra de carga), dinero y fechas, tokens de diseño, menú en tres tamaños, pruebas y CI. Las secciones son páginas provisionales y no había sesión todavía.

### F1 · Acceso (hecho)

Entrar, Crear cuenta, Recuperar contraseña, Revisa tu correo y Nueva contraseña, sin menú. Cambiar contraseña (diálogo), desde Ajustes, y Cerrar sesión, desde el menú. Guardas que recuerdan a dónde se iba, sesión compartida entre pestañas, y las piezas que usarán todos los formularios. Dos diferencias con las pantallas: el enlace caduca a los 15 minutos (el diseño decía 1 hora) y, tras cambiar la contraseña, la app vuelve a entrar sola porque el servidor cierra también esa sesión.

### F2 · Espacios y ajustes (hecho)

Configura tu espacio, Tus espacios, Ajustes (espacio, miembros, módulos, cuenta y sesiones), Invitar, Aceptar invitación con cuenta y sin ella. Sin diseño previo: Confirmar correo y su franja, Sesiones abiertas y Salir de un espacio. Diferencias con las pantallas: la primera cuenta pide su tipo y es opcional; los datos del espacio tienen botón Guardar, y los módulos y roles se guardan al tocarlos; «Crear cuenta y unirme» pasa por confirmar el correo, porque el servidor lo exige; el botón para cambiar de espacio está en el menú y, en el celular, en «Más» y en Ajustes.

### F3 · Cuentas y categorías (hecho)

Cuentas, Nueva cuenta y Estado de cuenta de tarjeta. Sin diseño previo: editar, archivar, reactivar o borrar una cuenta con sus movimientos, y Categorías (dentro de Ajustes). Diferencias con las pantallas: «Pagar» y «+ Compra» llegan en F4; en una tarjeta el saldo inicial se llama «Deuda actual» y se escribe en positivo; cada tarjeta tiene su botón «Estado de cuenta».

**F3B (hecho):** los tipos son Efectivo, Cuenta de ahorro y Tarjeta de crédito, sin «Banco»; cada quien crea los suyos desde el formulario de la cuenta. El mismo nombre vale con otro tipo u otra moneda.

### F4A · Registrar y editar movimientos (hecho)

Sin diseño previo: Elige tus categorías, tras configurar la cuenta o crear otro espacio (ADR 0009).

Nuevo movimiento (web), Registro rápido (móvil), Editar movimiento, y «Pagar» y «+ Compra» en cada tarjeta. El Resumen ya muestra los últimos movimientos y los pendientes, para poder verlos y editarlos. Diferencias con las pantallas: al editar también se cambian la fecha, el tipo y el tipo de cambio; la categoría se puede crear ahí mismo («+ Crear categoría…»), y eliminar pide confirmación. Del proyecto solo se elige cuál: el trabajo y «Pago 3 de 4» llegan en F6, desde la página del proyecto. La cola sin conexión queda diseñada en el ADR 0008 y se hace en F10.

### F4B · Semana y Resumen (hecho)

Resumen de un mes (totales, gastos por categoría, saldos, últimos movimientos y pendientes, con «Marcar como pagado») y Semana día por día o por mes. Diferencias con las pantallas: la cuarta cifra del Resumen es «Te queda en total», y «Ahorrado» se añadirá con las metas (F7); y las barras no llevan fondo gris, que parecía lo que queda; los montos llevan céntimos; la web también cambia de mes; hay un botón «Hoy»; en la tablet la Semana es una agenda, porque no caben siete columnas.

### F5 · Recurrentes y cuotas (hecho)

Cuotas, Nueva compra en cuotas, Pagar cuota (retirada en F10C, ADR 0022), y «Cuotas por pagar» en el Resumen. Sin diseño previo: Gastos e ingresos fijos (las reglas recurrentes). Diferencias con las pantallas: el estimado y el real van en la misma fila, y cada cuota tiene su botón; «Consumo del ciclo» se llama «Fuera de cuotas»; con interés se puede escribir la cuota que dijo el banco; y «Cómo se registra» depende del ajuste de tarjetas del espacio. «Marcar como pagado» pasa a ser un cuadro que se abre al tocar la fila, con el día y el monto, también en Semana y para adelantar un fijo.

### F6 · Proyectos (hecho)

Proyectos (lista y detalle), Registrar pago y Crear proyecto. Sin diseño previo: editar la ficha, agregar y editar trabajos y áreas, y Programar pagos. Diferencias con las pantallas: una sola ruta en vez de dos; los trabajos son filas y no una tabla, y cada uno tiene «Pagar», «Editar» y «Eliminar»; los trabajos reparten el presupuesto del proyecto, no lo reemplazan; el detalle se divide en Trabajos, Por pagar y Pagados; «Duración» dice cómo va el plazo y abre un calendario; «Tipo de pago» (Pago 3, Saldo, Otro) se sustituye por «Poner lo que falta» y por confirmar el pago programado; y «+ Editar ficha» se llama «Editar».

### F7 · Metas de ahorro (hecho)

Metas (lista y detalle), Crear y editar meta, Agregar aporte, simulador, opciones por plazo, ficha con foto, gastos y lugares, y «Ahorrado este mes» en el Resumen. Sin diseño previo: Retirar, y editar un aporte, un gasto o un lugar. Diferencias con las pantallas: una sola ruta en vez de dos; el detalle se divide en Aportes, Simulador y «Ficha y gastos»; el presupuesto del viaje se llama «¿En qué se irá el dinero?» y reparte el monto de la meta, no lo reemplaza; «Avance» va como barra en «Ahorrado» y en su lugar está el monto de la meta; y «Mover dinero» viene elegido en vez de «Solo seguimiento», que se llama «Solo apuntarlo».

En este paso también se amplió Cuentas (ADR 0014): los movimientos de cada una y «Mover dinero».

### F8 · Reportes (hecho)

Cifras, ingresos y egresos por mes, ahorro neto por mes, categorías contra su promedio, lo que viene y exportar a CSV, por periodo y por cuenta. Diferencias con las pantallas: en el celular el gráfico lleva también los egresos y están los cuatro periodos; el subtítulo dice qué suma según el ajuste de tarjetas, porque con «al pagar» sus pagos sí cuentan; «Mes» se ve por semanas; al señalar una barra salen sus montos, y hay una tabla con todos; el promedio solo usa meses terminados; «Pago de tarjetas» se abre y dice en qué se gastó; «Compromisos próximos» se llama «Lo que viene»; y el filtro por cuenta solo cambia las cifras y los gráficos.

### F9 · Presupuestos, importación e historial (hecho)

Sin diseño previo las tres. **Presupuestos** (en el menú): límite por categoría y mes, cuánto queda, gastos sin límite, copiar los del mes anterior y crear la categoría al poner su límite. **Importar movimientos** (desde Ajustes): elegir un CSV o Excel, revisar cada fila, confirmar y deshacer. **Historial de cambios** (desde Ajustes, solo el dueño): quién hizo qué, por día, con su detalle y un filtro. También se puede cambiar el nombre propio, en Ajustes.

### F10A · Eliminar mi cuenta o un espacio, y crear el primero (hecho)

Desde Ajustes, «Tu cuenta». Dice qué pasa con cada espacio, ofrece guardar una copia, pide decidir sobre los compartidos (pasarlos o borrarlos para todos) y la contraseña. Al pedirlo se cierra la sesión; durante 14 días se puede volver a entrar solo para recuperarla. Un espacio se elimina igual, o se pasa a otro miembro en el momento. El registro ya no crea un espacio: cada quien crea el suyo eligiendo nombre y módulos, y quien llega invitado no necesita ninguno. «Cerrar sesión» está en el menú, junto con «Novedades»: lo último que cambió en el espacio.

### F10B · Menú (hecho)

Iconos en el menú de la computadora, y un botón que lo oculta y lo vuelve a mostrar, también en la tablet. Diferencia con las pantallas: el diseño lo dejaba solo con texto.

### F10C · Copia de seguridad (hecho)

Desde Ajustes se descarga un archivo por cada espacio propio y se vuelve a cargar. Antes de cargarlo se ve qué trae. Si ya hay un espacio con ese nombre, pregunta si se reemplaza (pide la contraseña y el de antes queda 14 días) o se crea otro. No lleva miembros, invitaciones ni historial. Sustituye al CSV en las pantallas de eliminar.

Incluye un arreglo de las cuotas (ADR 0022): ya no se pagan en Cuotas. Se elige cuáles entran al pagar la tarjeta en Cuentas, o se marcan a mano, sin otro movimiento.

### F10D · Novedades de cada espacio, color y modo oscuro (hecho)

Un punto en los espacios propios que tienen cambios de otra persona sin ver (ADR 0023). En Ajustes, «Apariencia»: ocho colores, que se guardan en la cuenta, y claro, oscuro o como el equipo, que se guarda en cada equipo (ADR 0024). Sin diseño previo.

### F10E · Idioma: español e inglés

Pedido por la persona. Lo que escribe la persona no se traduce, ni las categorías «Proyectos» e «Intereses y comisiones», que se buscan por su nombre. El nombre «Espacio» se queda.

- **F10E1 (hecho):** la base (`shared/i18n`), las fechas, entrar, el menú, Ajustes, los espacios, las invitaciones y la copia de seguridad. En español no cambia nada.
- **F10E2 (hecho):** Resumen, Semana, cuentas, movimientos, cuotas, fijos, metas, proyectos, reportes, presupuestos, categorías, importación e historial. El ejemplo para importar va en el idioma de la app: el servidor entiende los dos.
- **F10E3 (hecho):** mensajes de error y correos del backend en inglés, el idioma en la cuenta (`users.locale`, `PUT /me/language`), el selector en Ajustes → Apariencia y, la primera vez, el idioma del navegador. La importación entiende también en inglés el nombre de dos cuentas que se llaman igual (`Interbank (Savings account PEN)`). El CSV exportado sale en el idioma de la app y se puede volver a cargar en cualquiera de los dos.

### F10F · Publicación

- **F10F0 (hecho):** correcciones de la revisión: cabeceras de seguridad, versiones nuevas con la app abierta, edición simultánea, tipo de cambio dentro del pago, Resumen por partes, límites de tiempo, contraste de los campos y pruebas en Safari (ADR 0026).
- **F10F1 (hecho):** prueba piloto en el equipo, igual que en producción. Un comando levanta la web, el API y la base, cada uno en su contenedor. Los datos se conservan, y los puertos no chocan con los de desarrollo. Está en `finanzas-backend/piloto`.
- **F10F2 (hecho):** instalable en el celular (PWA), con su icono, la tarjeta «Instalar la app» en Ajustes y aviso de versión nueva. Sin red se abre y lo dice. Nunca guarda respuestas del API.
- **F10F3 (más adelante, decisión de la persona):** anotar movimientos sin conexión. Se guardan en el equipo y se envían al volver la red, sin duplicarse.
- **F10G, publicación:** cada parte por su lado: Vercel, Render y Neon. Vercel y Render siguen la rama `produccion`; subir a `main` no publica.

### F11 · Antes del pase (hecho)

Pedido por la persona. «Editar» y «Eliminar» en cada movimiento, y las compras con tarjeta de la semana una por una. Fijos cada semana, que suman 4 o 5 veces según el mes. Tarjeta con deuda en soles, deuda en dólares y total aproximado, el pago de las dos a la vez con lo que cobra el banco, y su historial mes a mes. Sin diseño previo.

## 3. Vocabulario de la interfaz

Espacio (no «workspace»), Proyectos (no «obras»), Dueño, Editor y Visualizador, Responsable, «+ Nuevo movimiento» en todas partes.

## 4. Pantallas por diseñar

| Pantalla | Paso |
|---|---|
