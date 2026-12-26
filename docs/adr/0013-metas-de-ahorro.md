# ADR 0013: Metas de ahorro

- Estado: aceptada (paso F7).
- Contexto: el servidor ya guarda metas, aportes, gastos, lugares y foto, y calcula cuándo se llegaría. Faltaba decidir cómo se enseña.
- Decisión 1: la misma forma que Proyectos (ADR 0012): una ruta con lista y detalle, tres vistas, buscador, filtro con los cinco estados, las nuevas arriba, y las logradas y canceladas abajo.
- Decisión 2: el monto lo pone la persona y los gastos son partes de él. Se ve cuánto queda sin repartir, y en rojo si suman más. Lo eligió la persona entre tres opciones (ADR 0032 del backend).
- Decisión 3: el estado avanza solo, y también se pone a mano. «En marcha» con un monto o un aporte; «Lograda» al juntar todo. En pausa y Cancelada son solo a mano. Lo calcula la web cada vez y no se guarda, así que retrocede al eliminar un aporte.
- Decisión 4: al retirar de una meta lograda, la web guarda antes «Lograda». Si no, usar el dinero para lo que se ahorró la devolvería a «En marcha».
- Decisión 5: «Mover dinero» viene elegido. Es lo que hace cuadrar los saldos. No deja aportar dinero que la cuenta no tiene, ni retirar más de lo ahorrado. «Solo apuntarlo» no toca ninguna cuenta.
- Decisión 6: el aviso de ritmo compara lo que hace falta al mes con el promedio de los últimos 6 meses, que se puede sumar en las barras de la misma pantalla. En rojo solo si ya hay aportes y no alcanza: una meta recién creada no empieza con una alarma.
- Decisión 7: la fecha se elige por mes y año. Un día exacto guardado por otro medio se conserva si no se toca.
- Decisión 8: la foto se dibuja de nuevo antes de subirla. Pesa menos y pierde los datos que guarda el celular, como dónde se tomó.
- Decisión 9: «Ahorrado este mes» suma lo aportado menos lo retirado ese mes en todas las metas, también lo solo apuntado. Dice que no es un gasto. No sale si no hay metas, y si falta un tipo de cambio lo avisa.
- Decisión 10: para eso el Resumen pide los aportes de cada meta, y la lista pide el avance de cada una. Con pocas metas no se nota. Si algún día va lento, conviene que el servidor lo dé junto.
- Decisión 11: si un retiro ya usó un aporte, no se puede eliminar ese aporte. El servidor lo impide en los apuntes; en los que movieron dinero lo hace la web.
- Decisión 12: no se habla de «tu promedio» hasta tener aportes en 3 meses distintos. El servidor reparte siempre entre 6 meses: con un solo aporte de 200 daba 33.33 y una fecha a años vista, que la persona no reconocía. Hasta entonces, el aviso y la fecha solo usan lo que planea aportar.
- Decisión 13: la foto se ve entera, sin recortar.
- Consecuencia: editar o eliminar desde Semana la transferencia de un aporte puede dejar la meta en negativo (ADR 0015 del backend).
