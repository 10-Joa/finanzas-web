# ADR 0028: La web publicada y el servidor que se duerme

- Estado: aceptada (paso F10G).
- Decisión 1: la web en Vercel llama **directo** al API en Render, sin pasar por el proxy de Vercel, que corta a los 120 segundos. Así hay también menos intermediarios que contar para el límite de intentos. El piloto sigue con todo en un mismo dominio.
- Decisión 2: la dirección del API no es secreta y se guarda en el repositorio. La escribe `tools/published.mjs` en la app y en `connect-src`; si falta o no coinciden, no compila.
- Decisión 3: el servidor queda **a demanda** (decisión de la persona). No se le visita para que no se duerma: gastaría las horas gratis, que son comunes a todos sus servicios de Render.
- Decisión 4: si pasaron 10 minutos sin respuesta del API, antes de pedir nada se pregunta a `/actuator/health/liveness` hasta que conteste, 5 minutos como mucho. Renovar la sesión a ciegas se cortaría a los 49 segundos, y el servidor puede tomar por un robo un refresh token repetido (ADR 0003).
- Decisión 5: se empieza a despertar al abrir la app, también en Entrar, y a los 3 segundos se avisa con una franja.
- Decisión 6: Vercel solo despliega la rama `produccion` (`git.deploymentEnabled`).
- Decisión 7: la sesión sigue en `localStorage` (ADR 0004). Con la web y el API en dominios distintos, una cookie sería de terceros y Safari la bloquea. Para cambiarlo haría falta un dominio propio.
- Decisión 8: si el API no contesta, se mira también si se llega a la propia web. Si tampoco, es la conexión: se dice enseguida y no se espera al servidor.
- Decisión 9: el turno entre pestañas se pide con el servidor ya despierto, para no bloquear a las demás.
- Decisión 10: los archivos exigen el correo confirmado (ADR 0045 del backend). `FileAccess` lo explica antes de elegir el archivo y ofrece otro correo.
- Decisión 11: `vercel.json` dice `"framework": "vite"`, aunque la app es de Angular. Con `null` o `angular`, Vercel añade una regla que responde la app, con un 200, a cualquier archivo que no existe. Con `vite` no la añade, y lo demás (instalar, compilar y carpeta) está escrito en el mismo archivo. Se vio al publicar por primera vez.
- Decisión 12: ningún archivo lleva caché de un año. Vercel pone esa cabecera también en el 404, y el navegador recordaría que un archivo no existe aunque volviera al deshacer un cambio. Los archivos se comprueban en cada visita, y la app instalada ya los guarda en el equipo (ADR 0027).
- Consecuencia: cerrar sesión con el servidor dormido la borra de este equipo, pero no la anula en el servidor hasta que caduque. Se acepta: solo importa si alguien ya había copiado el token, y en Ajustes se pueden cerrar las demás.
- Consecuencia: tras 10 minutos sin uso, la primera petición lleva una pregunta más, de décimas de segundo si el servidor está despierto.
