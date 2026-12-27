# ADR 0017: Eliminar la cuenta

- Estado: aceptada (paso F10A). Usa el ADR 0034 del backend.
- Decisión 1: es una página (`/settings/delete-account`) y no un diálogo: hay que leer qué pasa con cada espacio y decidir. Se llega desde «Tu cuenta».
- Decisión 2: en un espacio con más miembros nada viene marcado. Borrar lo de otros no puede ser un descuido. Cada persona lleva escrito que, si sale antes o también elimina su cuenta, se avisará al dueño y tendrá al menos 3 días para elegir a otra (ADR 0034 del backend, decisión 4).
- Decisión 3: antes de confirmar se ofrece un CSV por espacio propio. Cuando exista la copia de seguridad completa, la sustituye. El archivo trae como mucho 120 meses, que es lo que admite el servidor: 8 años atrás y 2 adelante, por los pagos programados.
- Decisión 4: al pedirla se cierra la sesión en todas partes. Quien vuelve a entrar antes del día solo ve `/recover-account`, sin menú: la fecha, «Recuperar mi cuenta» (sin contraseña: acaba de escribirla para entrar), la descarga y lo elegido sobre sus espacios. Lo deciden `sessionGuard` y `anyoneGuard`; el servidor niega lo demás de todas formas.
- Decisión 5: los demás miembros ven una franja en el espacio que se va a borrar. Si la persona elegida se fue, o también se va, el dueño lo ve en esa misma pantalla y le llega un correo.
- Decisión 6: elegir qué pasa con cada espacio es el mismo formulario (`DeleteAccountForm`) antes y después de pedirlo. Después no mueve la fecha.
- Decisión 7: quien también está eliminando su cuenta sale en la lista, sin poder elegirse y con el motivo. Ocultarla haría pensar que ya no es miembro.
- Decisión 8: un espacio también se puede pasar a alguien de fuera, con su correo (ADR 0037 del backend). Por eso los espacios donde solo está quien se va también tienen su tarjeta, con «Borrarlo» ya marcado: no hay nadie más a quien perjudicar.
- Decisión 9: con dos espacios o más, «¿Todos para la misma persona?» elige a la misma en todos de una vez. Solo rellena las tarjetas, que siguen a la vista y se pueden cambiar. En los espacios donde ya es miembro se le pasa sin invitarla.
- Decisión 10: al pasar solo un espacio, si el correo no sale se enseña el enlace una vez para compartirlo. Al eliminar la cuenta no se puede: la sesión se cierra, y el servidor no guarda nada.
