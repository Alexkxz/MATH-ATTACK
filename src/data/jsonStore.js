const fs = require('fs');
const path = require('path');

const MAX_AUREOS_LOG = 10000;

function createJsonStore({ baseDir, logger = console }) {
  const files = {
    ranking: path.join(baseDir, 'ranking.json'),
    players: path.join(baseDir, 'players.json'),
    config: path.join(baseDir, 'config.json'),
    aureosLog: path.join(baseDir, 'aureosLog.json'),
  };

  function reportError(...args) {
    if (logger && typeof logger.err === 'function') logger.err(...args);
    else if (logger && typeof logger.error === 'function') logger.error(...args);
  }

  function makeQueuedWriter(file) {
    let writing = false;
    let nextData = null;
    let nextWaiters = [];
    let tmpSeq = 0;

    function makeTmpFile() {
      tmpSeq = (tmpSeq + 1) % 1000000;
      return `${file}.${process.pid}.${Date.now()}.${tmpSeq}.tmp`;
    }

    function cleanupTmp(tmp) {
      fs.unlink(tmp, () => {});
    }

    function commitTmp(tmp, cb) {
      fs.rename(tmp, file, err => {
        if (!err) {
          cb(null, false);
          return;
        }
        // OneDrive/antivirus en Windows a veces bloquean el rename temporalmente.
        fs.copyFile(tmp, file, copyErr => {
          if (copyErr) {
            cb(err, false);
            return;
          }
          cleanupTmp(tmp);
          cb(null, true);
        });
      });
    }

    function flush() {
      const data = nextData;
      const waiters = nextWaiters;
      nextData = null;
      nextWaiters = [];
      writing = true;
      function finish(error, result) {
        writing = false;
        for (const waiter of waiters) {
          if (error) waiter.reject(error);
          else waiter.resolve(result);
        }
        if (nextData !== null) flush();
      }
      const tmp = makeTmpFile();
      fs.writeFile(tmp, JSON.stringify(data), err => {
        if (err) {
          reportError('Escritura fallo (' + path.basename(file) + '):', err.message);
          cleanupTmp(tmp);
          finish(err);
          return;
        }
        commitTmp(tmp, (err2, usedFallback) => {
          if (err2) reportError('Rename fallo (' + path.basename(file) + '):', err2.message);
          if (err2) cleanupTmp(tmp);
          else if (usedFallback && logger && typeof logger.game === 'function') {
            logger.game('Persistencia recuperada con copia de respaldo (' + path.basename(file) + ')');
          }
          finish(err2, { ok:true, usedFallback:Boolean(usedFallback) });
        });
      });
    }

    function queueWrite(data) {
      nextData = data;
      let resolveWrite,rejectWrite;
      const promise=new Promise((resolve,reject)=>{resolveWrite=resolve;rejectWrite=reject;});
      // Calls that historically ignored save results must not create unhandled rejections.
      promise.catch(()=>{});
      nextWaiters.push({resolve:resolveWrite,reject:rejectWrite});
      if (!writing) flush();
      return promise;
    }

    // Ultimo recurso al apagar el servidor: escribe de forma sincrona lo que quedo en cola.
    queueWrite.flushSync = function flushSync() {
      if (nextData === null) return;
      const data = nextData;
      const waiters = nextWaiters;
      nextData = null;
      nextWaiters = [];
      try {
        const tmp = makeTmpFile();
        fs.writeFileSync(tmp, JSON.stringify(data));
        try {
          fs.renameSync(tmp, file);
        } catch (renameErr) {
          fs.copyFileSync(tmp, file);
          cleanupTmp(tmp);
          if (logger && typeof logger.game === 'function') {
            logger.game('flushSync recuperado con copia de respaldo (' + path.basename(file) + ')');
          }
        }
        for (const waiter of waiters) waiter.resolve({ok:true,usedFallback:false});
      } catch (e) {
        reportError('flushSync fallo (' + path.basename(file) + '):', e.message);
        for (const waiter of waiters) waiter.reject(e);
      }
    };

    return queueWrite;
  }

  let rankingCache = null;
  let playersCache = null;
  let aureosLogCache = null;

  const writeRanking = makeQueuedWriter(files.ranking);
  const writePlayers = makeQueuedWriter(files.players);
  const writeAureosLog = makeQueuedWriter(files.aureosLog);

  function loadConfig() {
    try {
      return JSON.parse(fs.readFileSync(files.config, 'utf8'));
    } catch (e) {
      return {};
    }
  }

  function saveConfig(data) {
    try {
      fs.writeFileSync(files.config, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
      reportError('Error guardando config:', e);
    }
  }

  function loadRanking() {
    if (rankingCache) return rankingCache;
    try {
      const data = JSON.parse(fs.readFileSync(files.ranking, 'utf8'));
      rankingCache = Array.isArray(data) ? data : [];
    } catch (e) {
      rankingCache = [];
    }
    return rankingCache;
  }

  function saveRanking(data) {
    rankingCache = data;
    writeRanking(data);
  }

  function loadPlayers() {
    if (playersCache) return playersCache;
    try {
      const data = JSON.parse(fs.readFileSync(files.players, 'utf8'));
      playersCache = Array.isArray(data) ? data : [];
    } catch (e) {
      playersCache = [];
    }
    // Limpiar campo aureosLog legado (migrado a aureosLog.json).
    playersCache.forEach(player => { delete player.aureosLog; });
    return playersCache;
  }

  function savePlayers(data) {
    playersCache = data;
    return writePlayers(data);
  }

  function loadAureosLog() {
    if (aureosLogCache) return aureosLogCache;
    try {
      const data = JSON.parse(fs.readFileSync(files.aureosLog, 'utf8'));
      aureosLogCache = Array.isArray(data) ? data : [];
    } catch (e) {
      aureosLogCache = [];
    }
    return aureosLogCache;
  }

  function saveAureosLog(data) {
    aureosLogCache = data;
    writeAureosLog(data);
  }

  function logAureosTx(player, delta, reason) {
    if (!delta) return;
    let log = loadAureosLog();
    log.push({
      ts: Date.now(),
      delta,
      reason,
      balance: player.aureos || 0,
      playerId: player.id || '',
      name: player.name || '',
      grade: player.grade || '',
    });
    if (log.length > MAX_AUREOS_LOG) log = log.slice(-MAX_AUREOS_LOG);
    saveAureosLog(log);
  }

  function flushSync() {
    writeRanking.flushSync();
    writePlayers.flushSync();
    writeAureosLog.flushSync();
  }

  return {
    files,
    loadConfig,
    saveConfig,
    loadRanking,
    saveRanking,
    loadPlayers,
    savePlayers,
    loadAureosLog,
    saveAureosLog,
    logAureosTx,
    flushSync,
  };
}

module.exports = { createJsonStore };
