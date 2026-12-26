# ADR 0014: Ver y mover el dinero desde Cuentas

- Estado: aceptada (paso F7, a petición de la persona).
- Contexto: Cuentas solo enseñaba saldos. Para saber de dónde salía uno, o anotar un retiro de cajero, había que ir a Semana.
- Decisión 1: cada cuenta tiene su página, con todo lo que entró y salió, venga de Resumen, Semana, Metas, Cuotas o Proyectos. Son los mismos movimientos: se editan ahí igual que en cualquier parte.
- Decisión 2: visto desde una cuenta, un traspaso lleva signo (+ si entró, − si salió), porque así los movimientos más el saldo inicial dan el saldo. No va en rojo ni en verde: no es un gasto ni un ingreso. En las listas generales sigue sin signo.
- Decisión 3: «Mover dinero» es una transferencia normal, con la explicación en verde y «Retiro de cajero» de ejemplo. No es un tipo nuevo. Un traspaso con nota lleva la etiqueta «Transferencia», para que no parezca un gasto.
- Decisión 4: lo pendiente va aparte, porque aún no cambia el saldo.
- Decisión 5: «Movimientos» y «Editar» son botones en cada fila, en vez de editar al tocar el nombre.
- Decisión 6: al editar una cuenta se corrige el saldo de hoy. Antes se enseñaba el inicial: con 5000 al empezar y 1000 transferidos, salía 5000, y escribir 100 dejaba la cuenta en −900. La corrección no es un gasto ni un ingreso, y el aviso dice cómo queda el saldo y qué hacer si sí lo fue.
- Consecuencia: la corrección se guarda dentro del saldo inicial, porque el servidor no tiene otro sitio. Por eso la página de la cuenta dice «Saldo inicial y correcciones». Enseñarlas aparte pediría un cambio en el backend.
- Consecuencia: lo «solo apuntado» en una meta no sale en ninguna cuenta, porque no movió dinero.
