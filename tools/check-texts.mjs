// Avisa de los textos sueltos, los que no pasan por `texts({ es, en })`, en las carpetas ya traducidas (ADR 0025).
// Además: las claves que nadie usa y las traducciones que siguen en español. Lo ejecuta `npm run lint`.
import { parseTemplate } from '@angular/compiler';
import { globSync, readFileSync } from 'node:fs';
import ts from 'typescript';

/** Al traducir otra carpeta (F10E2) se quita de aquí. */
const PENDING = [
  'src/app/core/{accounts,categories,history,installments,recurring,savings,projects,transactions}/**',
  'src/app/features/{accounts,budgets,categories,goals,history,imports,installments,projects}/**',
  'src/app/features/{quick-entry,recurring,reports,summary,week}/**',
];
/** Nombres propios, palabras iguales en los dos idiomas y textos que no ve nadie. */
const ALLOWED = new Set(
  'Finanzas|Edge|Opera|Samsung Internet|Firefox|Chrome|Safari|Android|Windows|Linux|Mac|Editor|Idea|Bearer …'.split(
    '|',
  ),
);
/** Ciudades: son datos, no textos. */
const ZONES = 'src/app/shared/format/zone-currency.ts';
/** Atributos que no se leen. Los demás sí: un componente puede llamar como quiera a sus textos. */
const TECHNICAL =
  /^(class|style|id|type|name|value|for|role|href|src|rel|routerLink|autocomplete|app[A-Z].*)$/;
const SPANISH = /[áéíóúñÁÉÍÓÚÑ¿¡«»]/;

const hasWords = (text) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]{2,}/.test(text);
/** Una frase o un rótulo, y no un identificador, una ruta o una clase. */
const isPhrase = (text) =>
  /[áéíóúñÁÉÍÓÚÑ¿¡«»…]/.test(text) ||
  /^[A-Z][a-z]+([ .,:].*)?$/.test(text) ||
  /[a-z]{2,} [a-z]{2,}/.test(text);

const problems = [];

function check(file) {
  const source = readFileSync(file, 'utf8');
  const report = (at, text, why = 'texto suelto') => {
    const shown = text.replace(/\s+/g, ' ').trim();
    if (!ALLOWED.has(shown)) {
      const line = source.slice(0, at).split('\n').length;
      problems.push(`${file.replaceAll('\\', '/')}:${line}  ${why}: ${shown}`);
    }
  };

  const template = (html, base) => {
    const { nodes, errors } = parseTemplate(html, file, { preserveWhitespaces: true });
    if (errors?.length) {
      throw new Error(`${file}: ${errors[0].msg}`);
    }
    const seen = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      const kind = node.constructor.name.replace(/^_|\$\d+$/g, '');
      const start = node.sourceSpan?.start?.offset ?? node.sourceSpan?.start;
      if (kind === 'Text' || kind === 'BoundText') {
        const text = html.slice(start, node.sourceSpan.end.offset).replace(/\{\{[^]*?\}\}/g, ' ');
        if (hasWords(text)) report(base + start, text);
      } else if (kind === 'TextAttribute') {
        if (!TECHNICAL.test(node.name) && isPhrase(node.value)) report(base + start, node.value);
      } else if (kind === 'LiteralPrimitive' && typeof node.value === 'string') {
        if (isPhrase(node.value.trim())) report(base + start, node.value);
      }
      for (const [key, value] of Object.entries(node)) {
        if (!/span|i18n/i.test(key)) (Array.isArray(value) ? value : [value]).forEach(walk);
      }
    };
    nodes.forEach(walk);
  };

  if (file.endsWith('.html')) {
    template(source, 0);
    return;
  }

  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isLiteralTypeNode(node)) return;
    if (ts.isCallExpression(node) && node.expression.getText() === 'texts') {
      dictionary(node);
      return;
    }
    if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
      const name = node.name.getText();
      if (name === 'template') {
        const start = node.initializer.getStart() + 1;
        template(source.slice(start, node.initializer.end - 1), start);
      }
      if (['template', 'styles', 'selector'].includes(name)) return;
    }
    if (ts.isStringLiteralLike(node)) {
      if (isPhrase(node.text)) report(node.getStart(), node.text);
    } else if (ts.isTemplateExpression(node)) {
      const fixed = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
      if (isPhrase(fixed.join('').trim())) report(node.getStart(), fixed.join('…'));
    }
    ts.forEachChild(node, visit);
  };

  // Las claves de `const TEXT = texts(…)` se usan como `TEXT.clave` o, en la plantilla, `t.clave`
  const dictionary = (call) => {
    const [es, en] = ['es', 'en'].map((language) =>
      call.arguments[0].properties.find((property) => property.name.getText() === language),
    );
    const html = file.replace(/\.ts$/, '.html');
    const linked = source.includes('templateUrl') ? readFileSync(html, 'utf8') : '';
    for (const { name } of es.initializer.properties) {
      const key = name.getText();
      if (
        !new RegExp(`\\b(t|TEXT)\\??\\.${key}\\b`).test(source + linked) &&
        !/\bTEXT\[/.test(source)
      ) {
        report(name.getStart(), key, 'clave sin usar');
      }
    }
    for (const property of en.initializer.properties) {
      const text = property.initializer?.getText() ?? '';
      if (SPANISH.test(text) && !text.includes('Usuario eliminado')) {
        report(property.getStart(), text, 'sigue en español');
      }
    }
  };

  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
}

const files = globSync('src/app/**/*.{ts,html}', {
  exclude: [...PENDING, 'src/app/shared/api/**', ZONES, 'src/app/**/*.spec.ts'],
});
files.forEach(check);

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(
    `\n${problems.length} problemas. Los textos van en texts({ es, en }): docs/adr/0025.`,
  );
  process.exit(1);
}
console.log(`Textos: ${files.length} archivos revisados.`);
