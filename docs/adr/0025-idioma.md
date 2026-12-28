# ADR 0025: Español e inglés

- Estado: aceptada (paso F10E, en tres entregas). La pidió la persona. El nombre «Espacio» se queda, por ahora.
- Decisión 1: cada archivo lleva sus textos en los dos idiomas, con `texts({ es, en })` de `shared/i18n/language.ts`. Si a uno le falta una clave, no compila. Sin librería: las que hay cargan los textos aparte y se enteran de lo que falta al usar la app.
- Decisión 2: el idioma no cambia con la página abierta. Se lee una vez de `localStorage` (`finanzas.language`) y al elegir otro se vuelve a cargar. Así los textos son constantes y no hay que vigilar cada uno.
- Decisión 3: los montos se escriben igual en los dos idiomas (`S/ 4,200.00`): los separadores coinciden, y el formato de Estados Unidos cambiaría `S/` por `PEN`. Las fechas sí cambian: `15 dic` y `Dec 15`.
- Decisión 4: una frase con huecos es una función, no trozos sueltos: el orden de las palabras cambia de un idioma a otro.
- Decisión 5: `tools/check-texts.mjs`, dentro de `npm run lint`, avisa de los textos sin traducir, las claves sin usar y el español que quede en la parte inglesa.
- Decisión 6: no se traduce lo que escribe la persona. Las categorías de ejemplo se crean en el idioma en que se eligen y después son suyas. Tampoco el CSV exportado: sale en español, para que un archivo se pueda volver a cargar en cualquiera de los dos.
- Decisión 7: hasta F10E3 no hay selector ni se mira el idioma del navegador: la app quedaría a medias en inglés.
- Consecuencia: la app descarga los dos idiomas. Lo inicial pasa de 410 a 418 kB, por debajo del aviso (450).
- Consecuencia: añadir otro idioma es sumar su clave en `Language` y en `texts`; el compilador dice qué falta.
