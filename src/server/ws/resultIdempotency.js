'use strict';
const { readRuntimeState, writeRuntimeState } = require('../runtimeState');

const MAX_REMEMBERED = 5000;

// Con `file`, los resultados ya pagados se recuerdan aunque el servidor se reinicie.
function createResultIdempotency({ file = null, logger = null } = {}) {
  const stored = readRuntimeState(file, logger);
  const processedResults = new Set(Array.isArray(stored) ? stored.map(String) : []);

  function persist() {
    writeRuntimeState(file, [...processedResults].slice(-MAX_REMEMBERED), logger);
  }

  function hasProcessedResult(key) {
    return !!key && processedResults.has(String(key));
  }

  function markResultProcessed(key) {
    if (!key) return false;
    processedResults.add(String(key));
    persist();
    return true;
  }

  function clearProcessedResult(key) {
    if (!key) return false;
    const removed = processedResults.delete(String(key));
    if (removed) persist();
    return removed;
  }

  return Object.freeze({ hasProcessedResult, markResultProcessed, clearProcessedResult });
}

module.exports = { createResultIdempotency };
