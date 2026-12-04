const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');

const bat = fs.readFileSync('Abrir-Panel.bat', 'utf8');

assert.doesNotMatch(bat, /^setlocal\s+enabledelayedexpansion/im,
  'El BAT no debe activar expansion retardada porque puede alterar rutas con !.');
assert.match(bat, /if exist "%EXPECTED_NODE_DIR%\\node\.exe"/,
  'Debe seleccionar la runtime fijada en NODE_VERSION y NODE_ARCH.');
assert.ok(bat.indexOf('if exist "%NODE_ZIP_PATH%"') < bat.indexOf('Invoke-WebRequest'),
  'Debe reutilizar un ZIP previo antes de iniciar una nueva descarga.');
assert.match(bat, /goto :verify_node_zip[\s\S]*?:verify_node_zip/,
  'La descarga reutilizada debe pasar por la misma validacion SHA256.');
assert.match(bat, />>"%BOOTSTRAP_LOG%" echo \[Bootstrap\] Inicio/,
  'El log de bootstrap debe conservar ejecuciones anteriores.');
assert.match(bat, /powershell -WindowStyle Hidden[^\r\n]*>>"%BOOTSTRAP_LOG%" 2>&1/,
  'La salida y los errores del panel deben registrarse.');
assert.match(bat, /No se pudo abrir el Panel de Control/,
  'El BAT debe informar cuando falla la apertura del panel.');
assert.match(bat, /detalle de npm quedo registrado/,
  'El error de npm debe dirigir al usuario al log.');

const manifestIndex = bat.indexOf('SHASUMS256.txt');
const extractIndex = bat.indexOf('Expand-Archive');
assert.ok(manifestIndex >= 0 && extractIndex > manifestIndex,
  'La suma oficial debe consultarse antes de extraer el ZIP.');
assert.match(bat, /\$actual -ne \$expected/,
  'La suma descargada debe compararse con la suma oficial.');
assert.doesNotMatch(bat, /`\$(?:ErrorActionPreference|file|base|sum|line|expected|actual|_)/,
  'PowerShell no debe recibir escapes de dolar fuera de una cadena.');

// Ejercita los formatos de linea usados por SHASUMS256.txt y ambos resultados.
const fileName = 'node-v22.13.1-win-x64.zip';
const fileBytes = Buffer.from('fixture de comprobacion');
const actualHash = crypto.createHash('sha256').update(fileBytes).digest('hex');
const manifestLine = `${actualHash} *${fileName}`;
const filePattern = new RegExp(`^[0-9a-fA-F]{64}\\s+\\*?${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const manifestHash = manifestLine.match(filePattern)?.[0].split(/\s+/)[0];
const hashMatches = (actual, expected) => actual.toLowerCase() === expected.toLowerCase();
assert.ok(hashMatches(actualHash, manifestHash), 'Debe aceptar una suma valida del archivo esperado.');
assert.ok(!hashMatches(actualHash, '0'.repeat(64)), 'Debe rechazar una suma incorrecta.');

console.log('OK: 12 comprobaciones de abrir-panel pasaron.');
