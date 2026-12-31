# ADR 0029: Botones a la vista, fijos semanales y tarjeta en dos monedas

- Estado: aceptada (paso F11). Pedido por la persona antes de publicar. El modelo está en el ADR 0046 del backend.
- Decisión 1: cada movimiento de una lista lleva «Editar» y «Eliminar» a la derecha, junto al monto, como en Metas. En el celular, debajo.
- Decisión 2: en Semana, las compras con tarjeta salen con su nombre y su monto, en un apartado propio y sin sumar en el día, y se abren al tocarlas.
- Decisión 3: un fijo se repite cada mes o cada semana. El total es el de un mes concreto, que se ve arriba y se puede cambiar, y cuenta las semanas que trae: 400 los lunes son 1,600 o 2,000. Al abrir es el mes en curso, o el siguiente si en este ya no queda nada por anotar.
- Decisión 4: toda tarjeta se ve como **una sola**, con tres cifras, aunque aún no tenga dólares: deuda en soles, deuda en dólares y total aproximado, con el último tipo de cambio. Sin tipo de cambio no hay total, y se dice por qué.
- Decisión 5: al comprar se elige «Soles» o «Dólares» encima del monto, también al editar una compra ya guardada. Los dólares se activan solos con la primera compra. Se probó con una casilla en la ficha de la tarjeta y la persona no la encontró.
- Decisión 6: al pagar se propone lo que cobra el banco, si se anotó en el estado de cuenta; si no, el total aproximado. Lo que se paga de más se ofrece como intereses, con la casilla marcada, y se puede quitar.
- Decisión 7: «Mes a mes» enseña en cada periodo lo gastado en soles, lo gastado en dólares y lo que se pagó. Lo calcula el servidor.
- Decisión 8: al editar un fijo, lo que está por confirmar cambia con él (ADR 0047 del backend), y el formulario lo dice. El tipo se pinta igual que en un movimiento: egreso en rojo, ingreso en verde. El color vive en `styles.scss` (`.segmented.expense`, `.control.expense`).
- Decisión 9: si al editar un fijo cambia la cuenta, el monto, el tipo o la categoría, y el último confirmado se quedó con el dato anterior, se dice cuál es y se ofrece editarlo. Lo confirmado no se cambia solo: ese dinero ya se movió. El API no dice de qué fijo salió un movimiento, así que se reconoce por nombre, tipo y categoría dentro del último mes, o la última semana.
- Consecuencia: un aviso sin botón deja pasar el clic, porque podía tapar los botones de una fila.
- Consecuencia: la web no calcula intereses. El monto real lo escribe la persona cuando sale el corte.
