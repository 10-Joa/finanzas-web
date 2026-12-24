# ADR 0006: Archivar, reactivar o borrar una cuenta

- Estado: aceptada (paso F3). Usa el ADR 0026 del backend.
- Contexto: el nombre de una cuenta archivada sigue ocupado. La persona dueña del proyecto pidió que decida quien usa la app.
- Decisión 1: al crear una cuenta con el nombre de una archivada, el mismo formulario ofrece reactivarla, escribir otro nombre o borrar la vieja con sus movimientos. Lo ya escrito no se pierde.
- Decisión 2: al eliminar, «Archivar» viene marcado. Borrar con los movimientos es solo del dueño, muestra cuántos son y qué saldos cambian, y el botón repite la cantidad.
- Decisión 3: justo antes de borrar se vuelven a contar los movimientos. Si otra persona registró uno, no se borra y se avisa.
- Decisión 4: a quien es editor se le dice lo que hizo el servidor (borrar o archivar), consultándolo después. Una cuenta vacía que alguna vez tuvo movimientos se archiva.
- Consecuencia: entre contar y borrar quedan unos milisegundos sin cubrir. Se acepta: cerrarlo pediría cambiar el contrato.
