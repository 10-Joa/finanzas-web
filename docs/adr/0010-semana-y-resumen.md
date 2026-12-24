# ADR 0010: Semana y Resumen

- Estado: aceptada (paso F4B).
- Contexto: el servidor ya da los totales por mes, por semana y por categoría. Faltaba decidir qué periodo se ve y cómo explicar lo que no suma.
- Decisión 1: el periodo va en la dirección, no en la memoria de la página. Se puede recargar, compartir y volver atrás.
- Decisión 2: en el mes en curso salen todos los pendientes, también los atrasados y los que vencen después, para que ninguno se pierda. En otro mes, solo los suyos.
- Decisión 3: los saldos son siempre los de hoy, porque el servidor no guarda el de cada fin de mes. En otro mes se avisa.
- Decisión 4: «Marcar como pagado» pide los saldos en ese momento y aplica la regla del formulario: sin dinero en la cuenta no se marca (ADR 0008, decisión 10). Si su fecha aún no llegaba, el servidor pone la de hoy y la web lo dice.
- Decisión 5: con el criterio «al pagar», las compras con tarjeta llevan la marca «Con tarjeta» y los pagos, «Pago de tarjeta». Debajo se explica qué suma y qué no.
- Decisión 6: la vista «Mes» de la Semana lista las semanas con sus totales. Un calendario del mes entero no cabe en el celular.
- Decisión 7: «Te queda en total» compara lo que hay hoy en las cuentas con lo gastado este mes: queda = hoy ÷ (hoy + egresos del mes). Ese 100 % se escribe debajo de la barra, porque no se entendía de dónde salía. La barra se llena con lo gastado y cambia de color: verde claro, ámbar desde el 50 % y rojo desde el 80 % (lo pidió la persona). En otro mes solo sale el monto. Con el criterio «al comprar» es aproximado: los egresos incluyen compras con tarjeta que aún no salieron de las cuentas.
- Decisión 8: al elegir Egreso, Ingreso o Transferir sale debajo para qué es, porque en el celular no hay puntero (lo pidió la persona).
