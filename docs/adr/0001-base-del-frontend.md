# ADR 0001: Base del frontend

- Estado: aceptada (F0).
- Decisión 1: Angular 22 sin `zone.js`, sin renderizado en servidor. La app es privada y será una PWA: el servidor no aportaría nada.
- Decisión 2: componentes propios, y Angular CDK para lo difícil (diálogos, foco, teclado) desde el primer diálogo, en F1. Angular Material se descarta: habría que deshacer su estilo para parecerse al diseño.
- Decisión 3: estado con signals y servicios. Sin librería de estado mientras no haga falta.
- Decisión 4: formato `es-PE` para números y fechas; la moneda y la zona salen de la cuenta o del espacio.
- Decisión 5: rutas en inglés, porque los correos del backend ya usan `/verify-email`, `/reset-password` e `/invitations`.
- Decisión 6: Inter va dentro de la app. Ninguna petición a servidores de terceros.
- Consecuencia: los componentes de interfaz se construyen poco a poco, cuando un paso los necesita.
