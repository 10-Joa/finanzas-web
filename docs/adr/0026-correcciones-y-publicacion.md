# ADR 0026: Correcciones antes de publicar

- Estado: aceptada (paso F10F0). Sale de la revisión del código antes de publicar.
- Decisión 1: las cabeceras de seguridad y la caché se escriben en `vercel.json`. `tools/serve-dist.mjs` lee ese mismo archivo, y las pruebas de navegador usan los archivos compilados con esas cabeceras. Así, lo que la política (CSP) bloquee se ve en las pruebas y no después de publicar.
- Decisión 2: la CSP no admite scripts en línea. Por eso `angular.json` apaga `inlineCritical`. Sí admite estilos en línea: Angular pone así los de cada componente.
- Decisión 3: la sesión sigue en `localStorage` (ADR 0004). Una cookie exige que la web y el API compartan dominio, y eso se decide al publicar. Se vuelve a mirar entonces.
- Decisión 4: si falta un trozo de la app porque se publicó otra versión, se recarga una vez hacia donde se iba. Si vuelve a fallar antes de cinco minutos, se avisa y la persona decide. Sin red no se recarga: la pantalla quedaría en blanco.
- Decisión 5: el tipo de cambio va dentro de lo que se guarda (pago de proyecto, programación y compra en cuotas). Después se guarda aparte, solo para proponerlo la próxima vez: si eso falla no importa.
- Decisión 6: al editar un movimiento se envía la `version` que se abrió. Si otra persona lo cambió, no se guarda y se ofrece ver cómo quedó. Si lo que falló fue la red y el cambio propio ya había llegado, se da por guardado.
- Decisión 7: el Resumen pide por separado las cifras y saldos, los gastos por categoría, los últimos movimientos, lo que viene y lo ahorrado. Si uno falla, los demás se ven.
- Decisión 8: toda petición tiene un tope: 90 segundos, y 5 minutos con archivos. Es amplio porque un servidor gratuito dormido puede tardar cerca de un minuto en despertar.
- Decisión 9: crear un espacio o cargar una copia no llevan `Idempotency-Key`. Tras un corte se mira antes si ya está (`Once`).
- Decisión 10: el enlace al banco debe ser `https` y el botón dice a qué sitio lleva: lo puede cambiar cualquier editor del espacio.
- Decisión 11: una invitación pendiente se recuerda un día en el navegador. Las marcas de novedades se quedan: solo llevan identificadores, y sin ellas se perdería qué es nuevo al volver a entrar.
- Decisión 12: además de Chromium, la sesión, los movimientos, las copias y las versiones nuevas se prueban en WebKit, el motor del iPhone.
- Consecuencia: `vercel.json` aún no dice dónde está el API. Se añade al publicar.
- Consecuencia: lo inicial pasa de 419 a 423 kB, por debajo del aviso (450).
