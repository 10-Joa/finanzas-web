# ADR 0009: Elegir las primeras categorías

- Estado: aceptada (paso F4A).
- Contexto: cada espacio nacía con 16 categorías que creaba el servidor. La persona pidió que sean solo ejemplos y que, si se cierra la página sin elegir, no se cree ninguna.
- Decisión 1: un espacio empieza sin categorías (paso 22 del backend, ADR 0029). `/welcome/categories` muestra ejemplos sin marcar y crea solo los elegidos y los propios. Sale al crear la cuenta y al crear otro espacio.
- Decisión 2: es opcional. Al registrar un movimiento sin categorías de ese tipo, el formulario pide el nombre de la primera ahí mismo y ofrece ir a Ajustes, igual que con los tipos de cuenta.
- Decisión 3: los ejemplos viven en la web. No incluyen «Proyectos» ni «Intereses y comisiones»: el servidor las crea solo cuando las necesita.
- Decisión 4: al guardar se compara con lo que hay. Si algo falla a medias, reintentar crea solo las que faltan.
- Descartado: exigir al menos una. Obligaría a decidir antes de usar la app, y con una de egresos seguiría faltando la de ingresos.
