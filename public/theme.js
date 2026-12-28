// Pone el idioma, el tema y el color antes de dibujar la página: si no, en oscuro habría un destello blanco al abrir. Va en un archivo
// aparte, y no dentro de index.html, para poder prohibir los scripts en línea (CSP). Las claves son las de `Appearance` y `language.ts`.
(function () {
  var root = document.documentElement;
  var theme = null;
  var color = null;
  var language = null;
  try {
    theme = localStorage.getItem('finanzas.theme');
    color = localStorage.getItem('finanzas.color');
    language = localStorage.getItem('finanzas.language');
  } catch {
    // El navegador lo tiene bloqueado: en español, como el equipo y en verde
  }
  var dark =
    theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.lang = language === 'en' ? 'en' : 'es';
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.color = color || 'GREEN';
})();
