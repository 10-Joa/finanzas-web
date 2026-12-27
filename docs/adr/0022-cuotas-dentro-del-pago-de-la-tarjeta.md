# ADR 0022: Las cuotas van dentro del pago de la tarjeta

- Estado: aceptada (ampliación de F10C). La pidió la persona. Cambia las decisiones 3 y 4 del ADR 0011.
- Contexto: se podía pagar la cuota en Cuotas y la tarjeta en Cuentas. La misma compra salía varias veces en los movimientos.
- Decisión 1: Cuotas no paga. Enseña el estado de cada cuota (Pendiente, Vencida o Pagada) y deja marcarlo a mano.
- Decisión 2: al pagar la tarjeta se elige qué cuotas entran. Vienen marcadas las que vencen hasta fin de ese mes. Se guarda un solo movimiento, por el total, y las cuotas quedan como pagadas.
- Decisión 3: el monto propuesto es lo que se debe fuera de cuotas más las cuotas elegidas, no toda la deuda: el banco no cobra de golpe las cuotas que faltan. Si la persona escribe otro monto, se respeta.
- Decisión 4: el pago se guarda primero. Si después no se puede marcar alguna cuota, se avisa y no se repite el pago.
- Decisión 5: con «al pagar», una compra con tarjeta no sale en Semana ni en «Últimos movimientos», porque todavía no es un egreso. Se ve dentro de la tarjeta, en Cuentas, y Semana dice cuántas hay y lleva a ellas. Vale para todas, no solo las de cuotas: es el mismo caso. Lo pendiente sí sale, porque hay que confirmarlo. Con «al comprar», la compra sale en su día y es el egreso.
- Decisión 6: el pago de una tarjeta se presenta como un egreso: en rojo, con signo menos y con su propio título al editarlo, sin elegir el tipo. Por dentro sigue siendo una transferencia, porque baja el saldo de una cuenta y la deuda de otra; el servidor ya lo suma en los egresos.
- Decisión 7: las cuotas que ya se pagaron por separado conservan su movimiento. Al volverlas a pendiente, ese pago se borra y el dinero vuelve.
- Límite conocido: el pago y las cuotas son varias peticiones. Si se cierra la página en medio, el pago queda y las cuotas se marcan en Cuotas.
