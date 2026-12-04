'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function monthKey(date, timeZone = 'America/Mexico_City') {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + '-' + values.month;
}

function createMonthlyRankingBackup({ dataDir, loadRanking, logger = console, timeZone = 'America/Mexico_City' } = {}) {
  if (!dataDir || typeof loadRanking !== 'function') throw new TypeError('dataDir y loadRanking son obligatorios');
  const sourceFile = path.join(dataDir, 'ranking.json');
  const backupDir = path.join(dataDir, 'backups', 'ranking');

  function ensureCurrentMonthBackup(date = new Date()) {
    if (!fs.existsSync(sourceFile)) return { created: false, reason: 'ranking-missing' };
    const month = monthKey(date, timeZone);
    fs.mkdirSync(backupDir, { recursive: true });
    const backupFile = path.join(backupDir, 'ranking-' + month + '.json');
    if (fs.existsSync(backupFile)) return { created: false, reason: 'already-exists', file: backupFile };

    const records = loadRanking();
    const snapshot = JSON.stringify(Array.isArray(records) ? records : []);
    const temporaryFile = backupFile + '.' + process.pid + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(temporaryFile, snapshot, { flag: 'wx' });
      try {
        fs.copyFileSync(temporaryFile, backupFile, fs.constants.COPYFILE_EXCL);
      } catch (error) {
        if (error.code === 'EEXIST') return { created: false, reason: 'already-exists', file: backupFile };
        throw error;
      }
      if (logger && typeof logger.game === 'function') logger.game('Respaldo mensual del ranking creado: ' + path.relative(dataDir, backupFile));
      else if (logger && typeof logger.log === 'function') logger.log('Respaldo mensual del ranking creado: ' + backupFile);
      return { created: true, file: backupFile, records: Array.isArray(records) ? records.length : 0 };
    } finally {
      try { fs.unlinkSync(temporaryFile); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }

  return { ensureCurrentMonthBackup, backupDir, sourceFile };
}

module.exports = { createMonthlyRankingBackup, monthKey };
