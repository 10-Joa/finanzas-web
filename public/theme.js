// Pone el tema y el color antes de dibujar la página: si no, en oscuro habría un destello blanco al abrir. Va en un archivo
// aparte, y no dentro de index.html, para poder prohibir los scripts en línea (CSP). Las claves son las de `Appearance`.
(function () {
  var root = document.documentElement;
  var theme = null;
  var color = null;
  try {
    theme = localStorage.getItem('finanzas.theme');
    color = localStorage.getItem('finanzas.color');
  } catch {
    // El navegador lo tiene bloqueado: como el equipo, en verde
  }
  var dark =
    theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.color = color || 'GREEN';
})();
