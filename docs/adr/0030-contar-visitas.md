# ADR 0030: Contar las visitas con Vercel

- Estado: aceptada (paso F10G). Pedido por la persona al publicar.
- Decisión 1: se usa Web Analytics de Vercel, sin cookies y gratis hasta 50,000 eventos al mes. Se activa en el proyecto de Vercel, en Analytics.
- Decisión 2: solo cuenta la web publicada (`environment.countVisits`). El piloto, el desarrollo y las demás pruebas no envían nada.
- Decisión 3: se envía la ruta tal como está en `app.routes.ts`, por ejemplo `/accounts/:accountId`. La dirección real puede llevar identificadores, filtros o el token de un correo. Tampoco se envía quién es la persona ni ningún monto.
- Decisión 4: cambiar un filtro o el mes dentro de una página no cuenta como otra visita.
- Decisión 5: sin el paquete `@vercel/analytics`. Solo añade una etiqueta y una cola, y la política de seguridad ya permite el script porque sale del mismo dominio.
- Consecuencia: quien use un bloqueador de anuncios puede no contarse. La app funciona igual.
