'use strict';

const fs = require('fs');
const path = require('path');
const { TextDecoder } = require('util');

const decoder = new TextDecoder('utf-8', { fatal: true });
const suspicious = /(?:\u00c3[\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1\u00c1\u00c9\u00cd\u00d3\u00da\u00d1]|\u00f0\u0178|\u00ef\u00bf\u00bd|\u00c3\u0192|\u00c3\u201a|\u00c3\u00a2)/;
const targets = [
  'math-attack.html',
  'maestro.html',
  'ranking.html',
  ...fs.readdirSync(path.join('src', 'client', 'maestro'))
    .filter(name => name.endsWith('.js') && name !== 'textHelpers.js')
    .map(name => path.join('src', 'client', 'maestro', name)),
];

let failed = false;
for (const target of targets) {
  const bytes = fs.readFileSync(target);
  let text;
  try {
    text = decoder.decode(bytes);
  } catch (error) {
    console.error(`ERROR: ${target} no es UTF-8 válido: ${error.message}`);
    failed = true;
    continue;
  }
  if (text.includes('\uFFFD')) {
    console.error(`ERROR: ${target} contiene U+FFFD.`);
    failed = true;
  }
  let inspected = target === 'maestro.html'
    ? text.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    : text;
  if (target === 'math-attack.html') {
    // Estas claves mantienen compatibilidad con resultados históricos; no son textos visibles.
    inspected = inspected
      .replace(/'\u00c3\u2014'|'\u00c3\u00b7'/g, '')
      .replace(/^.*const suspicious=.*$/gm, '');
  }
  const line = inspected.split(/\r\n|\r|\n/).findIndex(value => suspicious.test(value));
  if (line !== -1) {
    console.error(`ERROR: ${target}:${line + 1} conserva mojibake visible o ejecutable.`);
    failed = true;
  }
}

if (!failed) console.log('OK: maestro y módulos frontend no contienen mojibake visible o ejecutable.');
process.exitCode = failed ? 1 : 0;
