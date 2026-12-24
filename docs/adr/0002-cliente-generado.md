# ADR 0002: Cliente generado desde el contrato

- Estado: aceptada (F0).
- Decisión 1: `ng-openapi-gen`. Hecho para Angular, no necesita Java y genera funciones sueltas: solo llega al navegador lo que se usa.
- Decisión 2: el contrato se copia en `openapi/`. Así este repositorio compila solo, y un cambio del backend llega cuando alguien lo trae y lo revisa.
- Decisión 3: el código generado se sube. Se ve en la revisión qué cambió, y la CI comprueba que corresponde al contrato.
- Decisión 4: `X-Request-Id` y `X-Workspace-Id` se quitan de los parámetros, porque los ponen los interceptores. `Idempotency-Key` se queda: lo decide cada pantalla.
- Consecuencia: el contrato no marca los campos obligatorios de las respuestas y el cliente los da por opcionales. Se propone corregirlo en el backend antes de F2.
