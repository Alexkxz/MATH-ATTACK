'use strict';
const { getCurrentMedalPoints, getMedalLevel } = require('../../client/shared/medalProgress');
const { buildLegacyIdentityMap, resolveAccountPlayerId } = require('../exams/legacyIdentityAdapter');

function createSaveResultMessages({
  wsContext,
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
  const { gameSessions, examFinished } = wsContext;
  const { getSessionId, findActiveSession } = wsContext.identity;
  const { loadRanking, saveRanking, loadPlayers, savePlayers } = wsContext.persistence;
  const { _mpEarnedByGame } = multiplayerRewards;

  function handleSaveResult(ws, message) {
    // Práctica cortada antes de terminar: no se registra ni se paga, solo se cierra la sesión en vivo.
    if (message.discarded === true && message.isExam !== true) {
      gameSessions.removeSession(getSessionId(ws));
      return false;
    }
    if (message.id && resultIdempotency.hasProcessedResult(message.id)) {
      if(message.isExam===true&&typeof message.examTestId==='string')send(ws,{type:'exam_result_saved',id:message.id,testId:message.examTestId});
      else send(ws,{type:'result_ack',id:message.id});
      return false;
    }
    const linkedExam=!!ws._studentAccountPlayerId&&message.isExam===true&&typeof message.examTestId==='string'&&message.examTestId.length>0;
    if(linkedExam){const current=findActiveSession?.(gameSessions,getSessionId(ws));if(current?.ws&&current.ws!==ws)return false;}
    const ranking = loadRanking();
    const players = loadPlayers();
    const localDuelSecondary=message.gameMode==='duel'&&message.localDuelSecondary===true;
    const rawAccountPlayerId = !localDuelSecondary ? (ws._studentAccountPlayerId || null) : null;
    let player = null;
    // El ID de la sesión de alumno de un jugador antiguo puede no coincidir con
    // su ficha (ficha creada antes de guardar accountPlayerId). Se busca la ficha
    // cuyo ID de cuenta resuelto sea el de la sesión autenticada del servidor.
    // No se recupera por nombre: el nombre lo escribe el cliente.
    if (rawAccountPlayerId) {
      const identityMap = buildLegacyIdentityMap(players);
      player = players.find(item => {
        try { return resolveAccountPlayerId(item, identityMap) === ws._studentAccountPlayerId; }
        catch (_) { return false; }
      }) || null;
    }
    const accountPlayerId = player ? resolveAccountPlayerId(player, buildLegacyIdentityMap(players)) : null;
    // El resultado dice venir de un alumno registrado pero la conexión ya no tiene su sesión:
    // se guarda en el ranking, no se paga como invitado y queda pendiente hasta que inicie sesión.
    const needsStudentAuth = !!message.id && message.isExam !== true && !localDuelSecondary && !rawAccountPlayerId
      && !!message.playerId && players.some(item => item.id === message.playerId || item.accountPlayerId === message.playerId);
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
    let practiceGroups = [];
    if (!linkedExam && accountPlayerId && groupService) {
      try {
        practiceGroups = groupService.list().filter(group => group.memberAccountPlayerIds?.includes(accountPlayerId))
          .map(group => ({ groupId: group.groupId, name: group.name, grade: group.grade, schoolYear: group.schoolYear }));
      } catch (error) { L.err(`No se pudo obtener el grupo del alumno: ${error.message}`); }
    }
    const finalRecord = buildCompletedResultRecord(linkedExam?message:{...message,isExam:false,examTestId:null}, {
      groups: practiceGroups,
      groupLabel: String(player?.groupLabel || '').trim(),
      canonicalName: player ? player.name : (message.name || '?'),
      playerId: accountPlayerId || null,
      grade: resolvedGrade,
    });
    // Una práctica terminada sin ninguna respuesta contestada no entra al ranking.
    const unanswered = message.isExam !== true && message.correct === 0 && message.wrong === 0;
    if(!linkedExam&&!unanswered)saveRanking(upsertCompletedResult(ranking, finalRecord, message.id));
    if (needsStudentAuth) {
      send(ws, { type: 'result_auth_required', id: message.id });
      gameSessions.removeSession(getSessionId(ws));
      return false;
    }
    if (!linkedExam) {
      const medalPoints = getCurrentMedalPoints(loadRanking(), player?.name || message.name || ws.playerName || '?');
      send(ws, { type: 'player_medal_level', medalPoints, level: getMedalLevel(medalPoints) });
    }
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
      onMultiplayerReward?.(ws,message,multiplayerBaseReward,player);
      if (earnedAureos >= 0) {
        send(ws, {
          type: 'aureos_earned', amount: earnedAureos, total: player.aureos,
          experiencia: player.experiencia, experience: player.experiencia, streakBonus: 0,
          streak: player.dailyStreak.current, newAchievements, varietyMult, gameId: message.gameId || null,
          magnetBonus: !!message.aureosBonus, name: player.name, accountPlayerId,
        });
      }
      if (newAchievements.length) {
        send(ws, {
          type: 'achievements_unlocked', achievements: newAchievements,
          defs: newAchievements.map(id => ACHIEVEMENTS_DEF.find(achievement => achievement.id === id)).filter(Boolean),
        });
      }
    } else if (!linkedExam&&earnedAureos > 0) {
      send(ws, {
        type: 'aureos_earned', amount: earnedAureos, total: earnedAureos,
        streakBonus: 0, newAchievements: [], magnetBonus: !!message.aureosBonus, gameId: message.gameId || null,
        name: message.name || ws.playerName || '?', accountPlayerId: null,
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
          if(savedExamResult?.premature){examFinished.delete(finishedKey);L.err(`Se ignoro un cierre prematuro de prueba: reporte ${savedExamResult.reportedTotal}/${savedExamResult.expectedTotal} preguntas.`);
            send(ws,{type:'exam_result_ignored',ignored:true,reason:'premature',id:message.id??null,testId:examTestId,reportedTotal:savedExamResult.reportedTotal??null,expectedTotal:savedExamResult.expectedTotal??null});
            return false; // no se marca procesado: un reenvío con el mismo id podrá ser evaluado
          }
          else if(savedExamResult?.result){
            // A1: el panel en vivo muestra lo que calculó el servidor, no lo que declaró el navegador del alumno.
            const entry=examFinished.get(finishedKey),verified=savedExamResult.result;
            if(entry){entry.score=verified.score;entry.correct=verified.correct;entry.total=verified.total;entry.pct=verified.total>0?Math.floor(verified.correct/verified.total*1000+0.5)/10:0;}
            send(ws,{type:'exam_result_saved',id:message.id??null,testId:examTestId,resultId:verified.resultId});
          }else if(savedExamResult?.ignored){
            // Sin intento, pausado o cerrado: no se reporta como terminado con datos sin verificar (motivo en savedExamResult.reason).
            examFinished.delete(finishedKey);
            send(ws,{type:'exam_result_ignored',ignored:true,reason:savedExamResult.reason||'unknown',id:message.id??null,testId:examTestId});
            return false; // no se marca procesado ni se retira la sesión: si fue por pausa, el cliente reenviará con el mismo id
          }
          const exam=testService.get(examTestId),policy=(exam.configurationSnapshot||exam.configuration||{}).publicationPolicy||'review';
          if(savedExamResult?.attempt?.status==='finished'&&exam.status==='finished'&&officialAttemptService){
            const official=officialAttemptService.officialize({testId:examTestId,attemptId:savedExamResult.attempt.attemptId,actor:'admin',eventId:require('crypto').randomUUID(),reason:'Resultado de prueba revisado por configuración'});
            if(policy==='automatic')officialAttemptService.publish({testId:examTestId,attemptId:savedExamResult.attempt.attemptId,actor:'admin',eventId:require('crypto').randomUUID(),reason:'Publicación automática configurada'});
          }
        } catch (error) { L.err(`No se pudo vincular el intento de examen con ${examTestId}: ${error.message}`); }
      }
    }
    gameSessions.removeSession(getSessionId(ws));
    if (message.id) {
      resultIdempotency.markResultProcessed(message.id);
      if (!linkedExam) send(ws, { type: 'result_ack', id: message.id });
    }
    return true;
  }

  return Object.freeze({ handleSaveResult });
}

module.exports = { createSaveResultMessages };
