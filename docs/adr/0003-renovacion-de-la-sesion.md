# ADR 0003: Renovación de la sesión

- Estado: aceptada (F0). La decisión 3 cambió en F1. El almacén del refresh token está en el ADR 0004.
- Contexto: el backend rota el refresh token y, si uno se usa dos veces, cierra todas las sesiones de la persona (ADR 0006 del backend).
- Decisión 1: una sola renovación a la vez, compartida por todas las peticiones en espera. No se cancela si quien la pidió se va.
- Decisión 2: se renueva cuando el servidor responde `AUTH_TOKEN_INVALID`, no por reloj. El reloj del dispositivo puede estar mal, y la sesión también se puede cerrar desde otro equipo.
- Decisión 3: la renovación va fuera de los reintentos generales y tiene los suyos. Tras un fallo de red no se sabe si el servidor la recibió, pero acepta repetirla durante 60 segundos (ADR 0025 del backend): se repite dos veces, con 15 s de tope por intento, para no pasar nunca de ese margen.
- Decisión 4: cerrar sesión no la renueva el interceptor, sino `Account`, que después envía el refresh token nuevo. Su cuerpo llevaría el refresh token anterior, el servidor respondería 204 y la sesión nueva quedaría abierta.
- Consecuencia: si la conexión se pierde justo al renovar y tarda más de un minuto en volver, el servidor cierra todas las sesiones y hay que entrar de nuevo.
