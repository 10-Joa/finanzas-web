# ADR 0015: Reportes

- Estado: aceptada (paso F8).
- Contexto: el servidor ya da los totales por mes, las categorías con su promedio, los compromisos y el CSV. Faltaba decidir cómo se dibujan, qué filtra la cuenta y de qué meses sale un promedio.
- Decisión 1: las barras son HTML y CSS propios, sin librería. Son dos gráficos simples, los colores salen de los tokens y la página pesa menos de 10 kB. Con ese peso no hace falta `@defer`: la página ya se carga aparte. Si algún día hay líneas, zoom o muchos datos, se revisa.
- Decisión 2: un gráfico nunca es la única forma de saber un monto. Al señalar un mes se dicen los suyos, y «Ver los montos» abre una tabla con todos. El dibujo se esconde al lector de pantalla.
- Decisión 3: el periodo y la cuenta van en la dirección, como en Semana y Resumen. «Año» son los últimos 12 meses y todos los periodos acaban en el mes en curso.
- Decisión 4: la cuenta filtra las cifras y los gráficos. Las categorías, lo que viene y el CSV son siempre de todas, y al filtrar lo dicen: el servidor no los separa por cuenta. Lo eligió la persona, que verá con el uso si vale la pena ampliar el contrato.
- Decisión 5: el promedio de los meses lo calcula la web, no usa `averageIncome` ni `averageExpense`. Los del servidor cuentan el mes en curso y los meses anteriores a empezar a usar la app, y salían más bajos de lo que la persona reconoce (como en el ADR 0013, decisión 12). Se usan los meses terminados desde el primero con movimientos, y dice cuántos son. Con menos de dos no sale.
- Decisión 6: el promedio de cada categoría sí es el del servidor, siempre entre 6 meses. Se explica debajo del título.
- Decisión 7: de una tarjeta sola no se muestran ahorro ni tasa. Restar sus pagos no dice nada.
- Decisión 8: el mes o la semana en curso va a rayas y dice «(en curso)», porque aún puede cambiar.
- Decisión 9: si los compromisos no se pueden sumar por un tipo de cambio, se escribe ahí mismo. La moneda se busca en las cuotas y los fijos, no en el texto del error. Quien solo consulta ve el mensaje.
- Decisión 10: al CSV se le vuelve a poner la marca del principio (BOM). El navegador la quita al leer texto, y sin ella Excel rompe las tildes.
- Decisión 11: «Mes» se dibuja por semanas, con la que está en curso a rayas (lo pidió la persona: sin gráficos no se veía cómo iba el mes). Cada semana cuenta solo sus días de ese mes, para sumar lo mismo que las cifras. Los totales de `/reports/weekly` no sirven: traen semanas completas y no filtran por cuenta. Por eso la web suma sus movimientos con el criterio de tarjetas del servidor; una prueba contra el backend real comprueba que coinciden.
- Consecuencia: el promedio de Reportes puede no coincidir con el que da el API.
