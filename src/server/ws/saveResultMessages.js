'use strict';
const { buildLegacyIdentityMap, resolveAccountPlayerId } = require('../exams/legacyIdentityAdapter');

function createSaveResultMessages({
  wsContext,
  WebSocket,
  multiplayerRewards,
  buildCompletedResultRecord,
  upsertCompletedResult,
  calculateGameRewards,
  ensurePlayerExperience,
  logAureosTx,
  calculateDailyStreak,
  checkNewAchievements,
  ACHIEVEMENTS_DEF,
  send,
  L,
  resultIdempotency,
  testService,
  officialAttemptService,
  groupService,
  onMultiplayerReward,
}) {
  const { gameSessions, maestroClients, examFinished } = wsContext;
  const { getAccountPlayerId, resolveAccountPlayer, getSessionId, findActiveSession } = wsContext.identity;
  const { loadRanking, saveRanking, loadPlayers, savePlayers } = wsContext.persistence;
  const { _mpEarnedByGame } = multiplayerRewards;

  function handleSaveResult(ws, message) {
    if (message.id && resultIdempotency.hasProcessedResult(message.id)) return false;
    const linkedExam=!!ws._studentAccountPlayerId&&message.isExam===true&&typeof message.examTestId==='string'&&message.examTestId.length>0;
    if(linkedExam){const current=findActiveSession?.(gameSessions,getSessionId(ws));if(current?.ws&&current.ws!==ws)return false;}
    const ranking = loadRanking();
    const players = loadPlayers();
    const rawAccountPlayerId = ws._studentAccountPlayerId||getAccountPlayerId(message);
    const player = resolveAccountPlayer(players, { accountPlayerId: rawAccountPlayerId, name: message.name || '' });
    const accountPlayerId = player
      ? resolveAccountPlayerId(player, buildLegacyIdentityMap(players))
      : rawAccountPlayerId;
    const resolvedGrade = player?.grade || ws.grade || message.grade || '';
    const studentGroups = linkedExam && accountPlayerId && groupService
      ? groupService.list().filter(group => group.memberAccountPlayerIds?.includes(accountPlayerId))
      : [];
    const studentSnapshot = {
      name: player?.name || message.name || ws.playerName || '?',
      grade: resolvedGrade,
      groups: studentGroups.map(group => ({ groupId: group.groupId, name: group.name, grade: group.grade, schoolYear: group.schoolYear })),
    };
    const resolvedDurationMs = Number(message.durationMs) || (
      message.isExam && message.examStartedAt ? Math.max(0, Date.now() - Number(message.examStartedAt)) : 0
    );
    const finalRecord = buildCompletedResultRecord(linkedExam?message:{...message,isExam:false,examTestId:null}, {
      canonicalName: player ? player.name : (message.name || '?'),
      grade: resolvedGrade,
    });
    if(!linkedExam)saveRanking(upsertCompletedResult(ranking, finalRecord, message.id));
    const gameRewards = calculateGameRewards(message, {
      hasPlayer: !!player,
      tableHistory: player?.tableHistory,
    });
    const { earnedAureos, earnedExperience, varietyMult } = gameRewards;
    let multiplayerBaseReward=null;
    if (!linkedExam&&player && gameRewards.tableHistoryChanged) player.tableHistory = gameRewards.tableHistory;
    if (!linkedExam&&player) {
      const baseExperience = ensurePlayerExperience(player);
      player.aureos = (player.aureos || 0) + earnedAureos;
      player.experiencia = baseExperience + earnedExperience;
      if (earnedAureos > 0) logAureosTx(player, earnedAureos, 'partida');
      if (message.gameMode === 'online' && message.mpGameMode && message.mpGameMode !== 'apuestas' && message.gameId) {
        const baseEarnedAureos = Number.isFinite(gameRewards.baseEarnedAureos)
          ? gameRewards.baseEarnedAureos
          : earnedAureos;
        _mpEarnedByGame.set(`${ws.roomId || '?'}_${message.gameId}_${player.name.toLowerCase()}`, baseEarnedAureos);
        multiplayerBaseReward=baseEarnedAureos;
      }
      player.gamesPlayed = (player.gamesPlayed || 0) + 1;
      const dailyStreak = calculateDailyStreak(player.dailyStreak);
      player.dailyStreak = dailyStreak.dailyStreak;
      const newAchievements = checkNewAchievements(player, { ...message, tblResults: message.tblResults || {} }, loadRanking());
      if (newAchievements.length) {
        newAchievements.forEach(achievementId => {
          const definition = ACHIEVEMENTS_DEF.find(achievement => achievement.id === achievementId);
          if (definition) {
            player.aureos += definition.bonus;
            player.experiencia += definition.bonus;
            logAureosTx(player, definition.bonus, `logro:${achievementId}`);
          }
        });
      }
      savePlayers(players);
      if(multiplayerBaseReward!==null)onMultiplayerReward?.(ws,message,multiplayerBaseReward);
      if (earnedAureos > 0 || newAchievements.length || (message.gameMode === 'online' && message.mpGameMode && message.mpGameMode !== 'apuestas')) {
        send(ws, {
          type: 'aureos_earned', amount: earnedAureos, total: player.aureos,
          experiencia: player.experiencia, experience: player.experiencia, streakBonus: 0,
          streak: player.dailyStreak.current, newAchievements, varietyMult, gameId: message.gameId || null,
          magnetBonus: !!message.aureosBonus,
        });
      }
      if (newAchievements.length) {
        send(ws, {
          type: 'achievements_unlocked', achievements: newAchievements,
          defs: newAchievements.map(id => ACHIEVEMENTS_DEF.find(achievement => achievement.id === id)).filter(Boolean),
        });
      }
      maestroClients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'students_updated' }));
      });
    } else if (!linkedExam&&earnedAureos > 0) {
      send(ws, {
        type: 'aureos_earned', amount: earnedAureos, total: earnedAureos,
        streakBonus: 0, newAchievements: [], magnetBonus: !!message.aureosBonus, gameId: message.gameId || null,
      });
    }
    const modeLabel = {
      solo: '\u{1F9D1} Individual',
      duel: '\u2694\uFE0F Duelo',
      online: '\u{1F310} LAN',
    }[message.gameMode || 'solo'] || message.gameMode;
    const typeLabel = { timed: 'cronometro', lives: 'vidas', countdown: 'contrarreloj', free: 'libre' }[message.gameType || 'timed'] || message.gameType;
    const diffLabel = message.difficulty ? `[${message.difficulty}]` : '';
    const tables = (message.tables || []).length ? `tablas:${(message.tables || []).join(',')}` : '';
    const stats = `\u2705${message.correct || 0} \u274C${message.wrong || 0} \u23F1${message.timeout || 0}`;
    const gradeStr = resolvedGrade ? ` \u00B7 ${resolvedGrade}` : '';
    if ((message.gameMode || 'solo') === 'solo') {
      L.rank(`${message.name}${gradeStr} - ${message.score}pts (${message.pct}%) | ${modeLabel} ${typeLabel} ${diffLabel} ${tables} | ${stats}`);
    } else {
      L.rank(`${message.name}${gradeStr} - ${message.score}pts (${message.pct}%) | ${modeLabel}${message.mpGameMode ? ` - ${message.mpGameMode}` : ''} | ${stats}`);
    }
    const examMode = wsContext.getExamMode();
    const examModes = wsContext.getExamModes();
    const matchingExamMode = examModes.find(mode => (message.examTestId && mode.testId === message.examTestId) || mode.startedAt === message.examStartedAt) || examMode;
    // Un examen puede haber sido detenido mientras otro sigue activo. Si el cliente
    // manda su testId explícito, ese identificador conserva la asociación aunque el
    // modo ya no esté en examModes.
    if (message.isExam && (message.examTestId || !matchingExamMode || matchingExamMode.startedAt === message.examStartedAt)) {
      const examName = player?.name || message.name || ws.playerName || '?';
      const examTestId = message.examTestId || matchingExamMode?.testId || '';
      const finishedKey = `${examTestId || 'legacy'}:${accountPlayerId || examName}`;
      let savedExamResult=null;
      examFinished.set(finishedKey, {
        testId: examTestId,
        name: examName, grade: resolvedGrade, score: message.score || 0, pct: message.pct || 0,
        correct: message.correct || 0, total: message.total || 0, durationMs: resolvedDurationMs,
        finished: message.finished !== false, finishedAt: Date.now(),
      });
      if (testService && examTestId && accountPlayerId) {
        try {
          savedExamResult=testService.recordLiveExamResult({ testId: examTestId, accountPlayerId, studentSnapshot: { ...studentSnapshot, name: examName }, message });
          if(savedExamResult?.premature){examFinished.delete(finishedKey);L.err(`Se ignoro un cierre prematuro de prueba: reporte ${savedExamResult.reportedTotal}/${savedExamResult.expectedTotal} preguntas.`);}
          const exam=testService.get(examTestId),policy=(exam.configurationSnapshot||exam.configuration||{}).publicationPolicy||'review';
          if(savedExamResult?.attempt?.status==='finished'&&officialAttemptService){
            const official=officialAttemptService.officialize({testId:examTestId,attemptId:savedExamResult.attempt.attemptId,actor:'admin',eventId:require('crypto').randomUUID(),reason:'Resultado de prueba revisado por configuración'});
            if(policy==='automatic')officialAttemptService.publish({testId:examTestId,attemptId:savedExamResult.attempt.attemptId,actor:'admin',eventId:require('crypto').randomUUID(),reason:'Publicación automática configurada'});
          }
        } catch (error) { L.err(`No se pudo vincular el intento de examen con ${examTestId}: ${error.message}`); }
      }
    }
    gameSessions.removeSession(getSessionId(ws));
    if (message.id) resultIdempotency.markResultProcessed(message.id);
    return true;
  }

  return Object.freeze({ handleSaveResult });
}

module.exports = { createSaveResultMessages };
