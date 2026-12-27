# ADR 0019: Novedades del espacio

- Estado: aceptada (paso F10A).
- Contexto: en un espacio compartido, el dueño solo se enteraba de lo que cambiaba otra persona si abría el historial. La persona pidió un sitio con las últimas actualizaciones y, para verlo todo, el historial.
- Decisión 1: «Novedades» está en el menú, con una campana, y en el celular en «Más», que lleva un punto cuando hay algo sin ver. Enseña los 20 últimos cambios del espacio activo y un botón al historial.
- Decisión 2: salen del historial (`GET /audit-log`): no hay nada nuevo en el servidor. Por eso solo las ve el dueño, igual que el historial.
- Decisión 3: el número cuenta solo lo que hizo otra persona. Avisar de lo que uno mismo acaba de anotar es ruido; en la lista sí aparece.
- Decisión 4: hasta dónde se miró se guarda en el navegador, por persona y espacio. La primera vez nada cuenta como nuevo. En otro dispositivo se cuenta aparte.
- Decisión 4a: van agrupadas por día (Hoy, Ayer, la fecha), con un dibujo por tipo de cosa y el monto a la derecha. El color solo ayuda: la frase ya dice si es un ingreso o un egreso. El botón al historial queda fijo abajo.
- Decisión 5: pregunta al abrir la app y al cambiar de página, como mucho una vez por minuto. No hay avisos al instante ni con la app cerrada.
