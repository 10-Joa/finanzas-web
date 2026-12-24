# ADR 0007: Tipos de cuenta propios

- Estado: aceptada (paso F3B). Usa el ADR 0027 del backend.
- Contexto: cada persona clasifica su dinero a su manera, y puede tener varias cuentas con el mismo nombre.
- Decisión 1: un tipo se crea dentro del formulario de la cuenta, que es cuando hace falta. Renombrar y borrar van al final de Cuentas y solo aparecen si hay alguno.
- Decisión 2: la app muestra el tipo junto al nombre. Donde no cabe, como el título al eliminar, las repetidas se escriben «Interbank (Cuenta de ahorro PEN)». Borrar la cuenta equivocada no se puede deshacer.
- Decisión 3: el tipo y la moneda cuentan al buscar una archivada con el mismo nombre. Cambiar cualquiera de los dos quita el aviso.
- Consecuencia: F4 y los pasos siguientes usan `accountLabels()` en sus listas de cuentas.
