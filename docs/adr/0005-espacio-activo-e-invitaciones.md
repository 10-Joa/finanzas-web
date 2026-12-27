# ADR 0005: Espacio activo e invitaciones

- Estado: aceptada (F2).
- Contexto: una persona puede tener varios espacios y varias pestañas. Quien recibe una invitación sin tener cuenta debe crearla y confirmar el correo **antes** de unirse, y ese enlace se abre en otra pestaña.
- Decisión 1: cada pestaña recuerda su espacio (`sessionStorage`) y una pestaña nueva abre el último usado (`localStorage`). Con uno solo para todas, recargar podría cambiar de espacio sin avisar y se registraría en el que no es.
- Decisión 2: al cambiar de espacio se va al Resumen y la página se crea de nuevo, en vez de vaciar cada servicio a mano.
- Decisión 3: el token de la invitación espera en `localStorage` hasta aceptarla, rechazarla o que venza. Por sí solo no da acceso: el servidor exige la cuenta con ese correo, confirmado.
- Decisión 4 (cambiada por el ADR 0018: ahora espera a que la persona pulse el botón): al confirmar el correo se une la pestaña que lo confirmó, y aceptar va por turnos. Si se confirma en otro equipo, se une al volver a la pestaña que esperaba.
- Decisión 5: al configurar o cambiar un espacio se envía solo lo que cambió en Ajustes. Así no pisa lo guardado desde otro equipo.
- Consecuencia: si el correo se confirma en otro navegador y no se vuelve a la primera pestaña, hay que abrir otra vez el enlace de la invitación.
