# ADR 0023: Novedades de los otros espacios

- Estado: aceptada (paso F10D). Amplía el ADR 0019.
- Contexto: la campana solo avisa del espacio activo. Quien tiene varios no se enteraba de lo que cambiaba en los demás.
- Decisión 1: un punto en el botón del espacio y, en «Tus espacios», «Con novedades» junto a cada uno. No se mezclan los cambios de un espacio con los de otro: para verlos se cambia a él.
- Decisión 2: solo en los espacios propios, como el historial, y solo por lo que hizo otra persona.
- Decisión 3: se pide el historial de cada espacio propio, sin barra de carga y como mucho una vez por minuto. Si uno falla, los demás siguen.
- Decisión 4: no lleva número. Se miran los 20 últimos cambios, y un número podría quedarse corto.
- Consecuencia: es una petición por espacio propio. Con muchos espacios convendría una sola en el servidor.
