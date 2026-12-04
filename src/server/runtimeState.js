'use strict';
// Estado pequeño que debe sobrevivir a un reinicio del servidor. Escritura atómica y síncrona.
const fs = require('fs');
const path = require('path');

function readRuntimeState(file, logger) {
  if (!file) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') logger?.err?.(`No se pudo leer ${path.basename(file)}: ${error.message}`);
    return null;
  }
}

function writeRuntimeState(file, data, logger) {
  if (!file) return;
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(data));
    try { fs.renameSync(tmp, file); }
    catch (_) { fs.copyFileSync(tmp, file); fs.unlinkSync(tmp); }
  } catch (error) { logger?.err?.(`No se pudo guardar ${path.basename(file)}: ${error.message}`); }
}

module.exports = { readRuntimeState, writeRuntimeState };
