# ADR 0027: Instalar la app en el celular

- Estado: aceptada (paso F10F2).
- Decisión 1: es una PWA. Se instala desde el navegador, sin APK ni tienda, y sirve igual en Android, iPhone y escritorio. Más adelante se podría empaquetar para Play Store sin rehacerla.
- Decisión 2: el service worker es el de Angular (`@angular/service-worker`) y guarda **solo los archivos de la app**. Nada de lo que responde el API: en un equipo compartido mezclaría datos de varias personas. `ngsw-config.json` no lleva `dataGroups`, y una prueba mira lo guardado.
- Decisión 3: sin red la app se abre y muestra «No pudimos conectar», con la sesión guardada. Ver o anotar datos sin conexión es del paso F10F3.
- Decisión 4: la versión nueva se descarga por detrás y se avisa con una franja. **Nunca se recarga sola**: la persona podría estar escribiendo. Se busca al abrir la app y, si sigue abierta, cada hora o al volver a ella.
- Decisión 5: el botón «Instalar» está en Ajustes. El iPhone no permite un botón: se explican los pasos. Dentro de la app instalada la tarjeta no sale.
- Decisión 6: si una versión sale mal, se quita `"serviceWorker"` de `angular.json` y se publica. Al no encontrar `ngsw.json`, el service worker se borra solo en cada equipo. Hay una prueba.
- Decisión 7: `NewVersion` pregunta al servidor si hay conexión con `?ngsw-bypass`, para que conteste él y la pregunta no pase por el service worker. Es una precaución: las pruebas también pasan sin eso.
- Decisión 8: para volver atrás se revierte el commit y se publica una compilación nueva. Con el botón de Vercel, el service worker que recuerda la versión anterior la toma por conocida y no cambia.
- Consecuencia: el service worker guarda `index.html` con sus cabeceras. Un cambio de la CSP debe ir junto a uno en `index.html`, aunque sea mínimo, o quien ya tiene la app seguirá con la anterior.
- Consecuencia: tras publicar, quien ya la tenía ve primero la versión anterior, hasta que toca «Actualizar» o la vuelve a abrir.
- Consecuencia: un service worker exige HTTPS o `localhost`. En el celular se prueba con el cable USB o ya publicada.
- Consecuencia: en el iPhone, la app instalada no comparte la sesión con Safari: pide entrar otra vez.
