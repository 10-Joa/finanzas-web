# ADR 0021: Copia de seguridad de un espacio

- Estado: aceptada (paso F10C). La pidió la persona. El formato y las reglas están en el ADR 0038 del backend.
- Contexto: hacía falta guardar un espacio entero y volver a verlo igual. Hasta ahora solo se podían descargar los movimientos en CSV, que no sirven para volver.
- Decisión 1: «Ajustes → Copia de seguridad» descarga un archivo por cada espacio propio y carga cualquiera de ellos. Quien no tiene espacios la carga desde «Crea tu primer espacio».
- Decisión 2: antes de enviar nada se enseña qué trae: nombre, fecha y cuántas cosas. Se lee solo la primera línea en el navegador, para no esperar con un archivo grande.
- Decisión 3: si ya hay un espacio propio con ese nombre, se pregunta si se reemplaza o se crea otro. Nada viene marcado: reemplazar no puede ser un descuido. No se avisa por los espacios de otros: no se pueden reemplazar.
- Decisión 4: reemplazar pide la contraseña y no borra al momento. El espacio de antes queda 14 días y se puede conservar, como al eliminarlo.
- Decisión 5: al crear otro se propone «Casa (copia)», para que no haya dos iguales en la lista.
- Decisión 6: la copia sustituye al CSV en «Eliminar mi cuenta» y «Eliminar el espacio». El CSV sigue en Reportes.
- Decisión 7: el archivo no va cifrado, y se avisa junto al botón. Cifrarlo con una contraseña que se olvida dejaría la copia inservible.
- Consecuencia: las piezas viven en `core/backup`, porque las usan Ajustes, la bienvenida y las pantallas de eliminar.
