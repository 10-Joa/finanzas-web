# ADR 0018: El primer espacio lo crea la persona, y cómo se deja uno

- Estado: aceptada (paso F10A). Usa los ADR 0035 y 0036 del backend. Cambia la decisión 4 del ADR 0005.
- Contexto: al probar a fondo, quien llegaba por una invitación confirmaba su correo y aparecía sin aviso en la app, con un espacio «Mis finanzas» que no había pedido. Además, «Cerrar sesión» costaba encontrarlo al final de Ajustes, junto a «Salir del espacio».
- Decisión 1: la web registra con `createWorkspace: false`. Quien no tiene ningún espacio va a `/welcome`, «Crea tu primer espacio»: nombre en blanco, moneda, zona y módulos. Lo decide `spaceGuard`, así que vale también para quien se queda sin ninguno.
- Decisión 2: quien llega invitado entra al espacio compartido y no crea nada. Si quiere uno propio, lo hace en «Tus espacios».
- Decisión 3: los módulos se eligen al crear cualquier espacio. Vienen marcados: apagarlos es la excepción, y así nadie echa en falta una sección que no sabía que existía.
- Decisión 4: confirmar el correo termina en «Correo confirmado», con un botón que dice a dónde lleva. Antes, con una invitación pendiente, se unía y cambiaba de página sin que nadie lo pidiera.
- Decisión 5: «Cerrar sesión» está al final del menú, en todas las páginas; en el celular, en «Más». Ya no está en Ajustes.
- Decisión 6: «Salir del espacio» está en «Miembros y roles», y «Eliminar» en la tarjeta «Espacio». Los dos también en «Tus espacios», sin tener que cambiar de espacio. Ambos piden la contraseña.
- Decisión 7: eliminar un espacio es una página (`/settings/delete-space/:workspaceId`) que comparte sus piezas con la de eliminar la cuenta.
