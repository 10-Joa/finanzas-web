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
    // El navegador lo tiene bloqueado: en su idioma, como el equipo y en verde
  }
  if (language !== 'es' && language !== 'en') {
    // La primera vez: el que la persona prefiera de los dos que hay. Si no usa ninguno, español
    language = (navigator.languages || [])
      .map(function (tag) {
        return tag.slice(0, 2).toLowerCase();
      })
      .find(function (code) {
        return code === 'es' || code === 'en';
      });
  }
  var dark =
    theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.lang = language || 'es';
  // `language.ts` lee este y no `lang`: el traductor del navegador cambia `lang`
  root.dataset.language = root.lang;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.color = color || 'GREEN';
  if (dark) {
    document.querySelector('meta[name="theme-color"]').content = '#101513';
  }
})();
