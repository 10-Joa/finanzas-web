# ADR 0024: Color de la app y modo oscuro

- Estado: aceptada (paso F10D). La pidió la persona.
- Decisión 1: ocho colores ya probados, sin selector libre: con uno cualquiera habría botones ilegibles. Se guarda en la cuenta (`accentColor`, ADR 0040 del backend).
- Decisión 2: claro, oscuro o como el equipo, que es lo inicial. Se guarda en cada equipo: se puede querer oscuro en el celular y claro en la computadora.
- Decisión 3: ingresos, egresos, avisos y eliminar no dependen del color elegido: significan algo. En oscuro solo se aclaran.
- Decisión 4: `public/theme.js` pone el tema antes de dibujar la página. Sin él habría un destello blanco al abrir. Va en un archivo, no dentro de `index.html`, para poder prohibir los scripts en línea (CSP).
- Decisión 5: el último color se recuerda también en el navegador, para no ver el verde un instante. Al cerrar la sesión se borra: quien entre después puede ser otra persona.
- Decisión 6: «Terracota» es más marrón que rojizo, para no confundirlo con el rojo de los egresos.
- Consecuencia: un color nuevo se añade en `_palette.scss`, en claro y en oscuro, y en el backend.
