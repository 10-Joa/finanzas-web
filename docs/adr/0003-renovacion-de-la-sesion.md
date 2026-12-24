# ADR 0003: Renovación de la sesión

- Estado: aceptada (F0). El almacén del refresh token se decide en F1.
- Contexto: el backend rota el refresh token y, si uno se usa dos veces, cierra todas las sesiones de la persona (ADR 0006 del backend).
- Decisión 1: una sola renovación a la vez, compartida por todas las peticiones en espera. No se cancela si quien la pidió se va.
- Decisión 2: se renueva cuando el servidor responde `AUTH_TOKEN_INVALID`, no por reloj. El reloj del dispositivo puede estar mal, y la sesión también se puede cerrar desde otro equipo.
- Decisión 3: la renovación va fuera de los reintentos. Tras un fallo de red no se sabe si el servidor la recibió; repetirla sola podría cerrar todas las sesiones.
- Decisión 4: cerrar sesión no se renueva sola. Su cuerpo llevaría el refresh token anterior, el servidor respondería 204 y la sesión nueva quedaría abierta.
- Consecuencia: si la respuesta de una renovación se pierde, el siguiente intento de la persona cierra sus sesiones. Evitarlo del todo exige un margen de unos segundos en el backend.
