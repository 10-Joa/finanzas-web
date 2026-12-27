# ADR 0011: Cuotas y gastos fijos

- Estado: aceptada (paso F5). El ADR 0022 cambia las decisiones 3 y 4.
- Contexto: el servidor ya calcula el cronograma, anota los pagos y genera los fijos. Faltaba decidir cómo se enseña y qué se pregunta.
- Decisión 1: la cuota se enseña antes de guardar. `estimate()` repite el cálculo de `ScheduleGenerator` del backend; si cambia allí, cambia aquí. El cronograma que se ve después es siempre el del servidor.
- Decisión 2: con interés se pide la cuota que dijo el banco o la tasa anual, una de las dos. Casi nadie sabe su tasa.
- Decisión 3: pagar una cuota sigue la regla de los demás movimientos: no sale dinero que la cuenta no tiene (ADR 0008, decisión 10). Deshacer pregunta antes y no ofrece recuperar el pago, porque el servidor no lo permite: se vuelve a pagar.
- Decisión 4: «Cómo se registra» cambia con el ajuste de tarjetas del espacio. Con «al pagar», en los egresos cuenta cada cuota; con «al comprar», la compra entera. Decir siempre «no es un gasto nuevo», como el diseño, sería falso en el primer caso, que es el normal.
- Decisión 5: las cifras no mezclan monedas. Lo que está en otra moneda va debajo, en la suya.
- Decisión 6: las reglas recurrentes se llaman «Fijos» y tienen su página y su sitio en el menú. No dependen de ningún módulo.
- Decisión 7: un fijo nuevo queda pendiente al llegar su día, y la persona lo confirma. «Anotarlo solo» es la otra opción, y avisa de que no comprueba si la cuenta tiene ese dinero.
- Decisión 8: crear un plan o un fijo no admite `Idempotency-Key`. Si se corta la red, `Once` mira si ya llegó antes de repetirlo.
- Decisión 9: el contrato no pide el tipo de cambio al crear un plan. Se guarda antes con `PUT /exchange-rates`, y el servidor usa ese.
- Decisión 10: un fijo se ve en Semana y en el Resumen antes de su día, con la marca «Fijo». La web lo calcula de la regla (`upcoming()`); no es un movimiento y no suma. Sin esto, la persona lo creaba y no veía nada.
- Decisión 11: el de hoy tarda hasta un minuto en anotarse. Mientras tanto se ve «Se anota en un minuto», y la página vuelve a pedir los datos cada 10 segundos, durante 2 minutos como mucho.
- Decisión 12: un pendiente dice «Toca para confirmar», y la próxima vez de un fijo, «Toca si ya lo recibiste». Al tocar la fila se confirma dentro, con el día, el monto y la cuenta; desde ahí también se edita o se elimina. Descartado: un botón «Marcar como recibido» en cada fila, demasiado grande.
- Decisión 13: un fijo que se adelanta se registra con `POST /recurring-rules/{ruleId}/register` (ADR 0030 del backend), y ese mes no vuelve a salir. En la página Fijos solo se ofrece el de este mes: si no, tras marcarlo aparecería el siguiente.
- Decisión 14: un movimiento confirmado se puede seguir editando o eliminando. Cambia solo ese; ni la regla ni los demás meses.
- Límite conocido: si un fijo está en otra moneda y nunca se guardó su tipo de cambio, el servidor no puede anotarlo y no avisa. El formulario lo advierte.
