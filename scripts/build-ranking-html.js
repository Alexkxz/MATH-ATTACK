'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const builtHtmlPath = path.join(root, 'ranking-ui-build', 'index.html');
const servedHtmlPath = path.join(root, 'ranking.html');

function assetPath(html, pattern, label) {
  const match = html.match(pattern);
  if (!match) throw new Error(`No se encontró el recurso ${label} en ${builtHtmlPath}`);
  return match[1];
}

function main() {
  const builtHtml = fs.readFileSync(builtHtmlPath, 'utf8');
  let servedHtml = fs.readFileSync(servedHtmlPath, 'utf8');
  const scriptPath = assetPath(builtHtml, /<script\b[^>]*\bsrc="([^"]+\.js)"/i, 'JavaScript');
  const stylePath = assetPath(builtHtml, /<link\b[^>]*\bhref="([^"]+\.css)"/i, 'CSS');
  const scriptPattern = /(<script\b[^>]*\bsrc=")[^"]+("[^>]*>\s*<\/script>)/i;
  const stylePattern = /(<link\b[^>]*\bhref=")\/ranking-assets\/assets\/[^"]+\.css("[^>]*>)/i;

  if (!scriptPattern.test(servedHtml)) throw new Error(`No se encontró la referencia JavaScript en ${servedHtmlPath}`);
  if (!stylePattern.test(servedHtml)) throw new Error(`No se encontró la referencia CSS en ${servedHtmlPath}`);

  servedHtml = servedHtml.replace(scriptPattern, `$1${scriptPath}$2`);
  servedHtml = servedHtml.replace(stylePattern, `$1${stylePath}$2`);
  fs.writeFileSync(servedHtmlPath, servedHtml, 'utf8');
  process.stdout.write(`HTML del ranking actualizado: ${scriptPath} · ${stylePath}\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
