# ADR 0004: La sesión en el navegador y entre pestañas

- Estado: aceptada (F1). El almacén lo decidió la persona dueña del proyecto.
- Contexto: hay que seguir dentro al cerrar el navegador. Renovar anula **al instante** el access token anterior, así que dos pestañas por su cuenta se expulsarían entre sí.
- Decisión 1: el refresh token vive en `localStorage`. El access token, solo en memoria.
- Decisión 2: todo lo que cambia el refresh token (renovar, cerrar sesión, cambiar la contraseña) espera su turno con `navigator.locks` y lee el token después de obtenerlo.
- Decisión 3: quien renueva pasa el access token nuevo a las demás pestañas con `BroadcastChannel`. También se avisa del cierre.
- Decisión 4: si entra otra persona, las pestañas que tenían la sesión anterior se recargan. Es la única forma segura de no mezclar datos.
- Decisión 5: al abrir la app no se pide `GET /me`: la respuesta de renovar ya trae a la persona.
- Descartado: `sessionStorage` (duplicar una pestaña copia el token), `IndexedDB` (igual de expuesto y más complejo) y la cookie `HttpOnly` (más segura, pero cambia el contrato y exige el mismo dominio y protección CSRF).
- Consecuencia: un script malicioso en la página podría leer el refresh token. Lo limitan su rotación, el cierre por reutilización y no usar nunca `innerHTML` con datos. En F10 se añade una CSP.
