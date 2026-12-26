# ADR 0008: Registrar movimientos

- Estado: aceptada (paso F4A).
- Contexto: anotar un gasto es lo que más se hace, muchas veces con mala conexión, y un error cambia saldos y reportes.
- Decisión 1: un solo formulario (`TransactionForm`) para registrar, editar, pagar una tarjeta y comprar con ella. En el celular es una página, con las categorías a la vista; en lo demás, un diálogo.
- Decisión 2: la `Idempotency-Key` va con el cuerpo. El mismo cuerpo repite clave; si algo cambió, es otro movimiento y lleva otra. Un reintento no pregunta por repetidos, porque encontraría el suyo propio.
- Decisión 3: el aviso de repetido (mismo tipo, monto, fecha y cuenta) lo busca la web antes de guardar. Es una ayuda: si no se puede comprobar, se guarda igual.
- Decisión 4: se envía siempre el tipo de cambio que se ve. Al editar sin él, el servidor pondría el último guardado y cambiaría un mes pasado.
- Decisión 5: el servidor no guarda aparte el tipo de cambio de un movimiento. Si es distinto del propuesto, la web lo guarda con `PUT /exchange-rates` (paso 22 del backend) para proponerlo la próxima vez. Uno escrito el mismo día reemplaza al anterior; los movimientos ya guardados conservan el suyo. También sirve para sumar esa cuenta en el total.
- Decisión 6: de otra moneda a la del espacio no se pregunta el tipo de cambio: sale de los dos montos.
- Decisión 7: eliminar pide confirmación (lo pidió la persona) y además se puede deshacer durante 10 segundos.
- Decisión 8: la categoría se puede crear al registrar, porque las iniciales son solo ejemplos. Se crea al guardar, después del aviso de repetido. Si ya existe con ese nombre se usa esa; si estaba archivada, se reactiva.
- Decisión 9: con una tarjeta en otra moneda, el tipo de cambio se avisa como aproximado, porque el banco aplica el suyo al cobrar.
- Decisión 10: un egreso o una transferencia no pueden dejar una cuenta en negativo (lo pidió la persona). No se aplica a las tarjetas, que gastan a crédito, ni a los pendientes, que aún no se pagan. Una cuenta que ya estaba en negativo se puede corregir mientras no empeore.
- Decisión 11: al pagar una tarjeta, «Desde» no ofrece tarjetas, ni ella misma ni otra (lo pidió la persona). Vale en «Pagar» y al transferir hacia una tarjeta. Sacar efectivo desde una tarjeta sigue permitido. Si no hay otra cuenta, no se propone ninguna y se dice.
- Consecuencia: la regla está en la web, no en el servidor. Los movimientos que el servidor crea solo (recurrentes, cuotas, importación) no se bloquean: ya ocurrieron fuera de la app.
- Pendiente: la cola sin conexión (F10). Cada elemento será el cuerpo con su clave y su espacio, y se enviará en orden. Hasta entonces, si falla la red el formulario conserva lo escrito.
