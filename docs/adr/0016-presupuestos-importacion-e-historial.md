# ADR 0016: Presupuestos, importación e historial

- Estado: aceptada (paso F9).
- Contexto: el servidor ya tenía los límites por categoría, la importación de archivos y el historial. Las tres pantallas no tenían diseño.
- Decisión 1: Presupuestos tiene su entrada en el menú (`/budgets`), pedido por la persona al probarlo: se mira a menudo, como Cuotas o Proyectos. Se apaga con el módulo Reportes, que ahora se llama «Reportes y presupuestos». Importar e Historial se abren desde Ajustes, porque se usan de vez en cuando.
- Decisión 1b: Categorías sigue en Ajustes. Se usan en muchos sitios, pero en todos se pueden crear ahí mismo; a su pantalla solo se va para renombrar, archivar u ordenar. El menú ya tiene diez entradas.
- Decisión 2: en un presupuesto cada compra cuenta el día que se hace, también con tarjeta, aunque el espacio cuente «al pagar». Con ese modo el servidor no suma las compras con tarjeta en su categoría, sino en «Pago de tarjetas», y un límite de Comida diría que queda dinero cuando ya se gastó. La web suma `/reports/card-purchases-by-category`. Con «al comprar» ya vienen incluidas y no se suman otra vez.
- Decisión 3: el límite de una categoría incluye sus subcategorías. Si las dos tienen límite, en el total del mes solo cuenta el de la categoría.
- Decisión 4: los límites son de un mes, como en el servidor, y no se repiten solos. Para no escribirlos otra vez se copian del mes anterior los que falten, con un botón. Los de categorías archivadas no se copian: el servidor no los admite.
- Decisión 5: quitar un límite no pregunta: ofrece «Deshacer», que pone el mismo otra vez.
- Decisión 6: el lote de una importación va en la dirección (`?batch=…`). Se puede recargar y volver desde el historial, que es la forma de deshacerla días después, porque el API no tiene una lista de importaciones.
- Decisión 7: las filas se enseñan con los textos del archivo, sin interpretar. Así se reconoce la fila que hay que corregir. El número no cuenta la cabecera ni las filas vacías, como en el servidor.
- Decisión 8: si falla la confirmación, se vuelve a pedir el lote: con la red cortada pudo haberse importado.
- Decisión 9: hay un archivo de ejemplo con una cuenta y categorías de la persona. No hay pantalla para emparejar columnas: basta con renombrar la cabecera (ADR 0018 del backend).
- Decisión 10: el historial se lee como frases («Ana archivó la cuenta «BCP»»), con el detalle plegado. Los nombres salen de las cuentas, categorías, proyectos, metas y miembros de hoy. Un campo o una entidad que la web no conoce no la rompe: el campo se omite.
- Decisión 11: al corregir algo, el servidor manda también lo que dice de cuál se trata, con los dos valores iguales (ADR 0033 del backend). La frase lo usa («cambió un egreso: «Pan»») y debajo van su fecha, su monto y su cuenta. Lo que cambió se ve sin abrir nada; al crear o eliminar, el detalle sigue plegado. Las correcciones anteriores a ese cambio siguen diciendo solo «cambió un movimiento».
- Decisión 12: al poner un límite se puede crear la categoría. Si se escribe el nombre de una que ya tiene límite ese mes, se avisa: el servidor lo reemplazaría sin decir nada.
- Decisión 13: el nombre se cambia en Ajustes, «Tu cuenta», y vale en todas las pestañas. El historial guarda quién fue, no su nombre: lo anterior también sale con el nuevo. El correo no se cambia.
- Consecuencia: lo gastado en Presupuestos puede no coincidir con «Categorías» de Reportes, que sigue el modo del espacio. La pantalla lo explica.
