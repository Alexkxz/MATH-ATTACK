'use strict';

const { randomUUID, createHash } = require('crypto');
const { assertUuid, validateTestRewards } = require('./testValidation');
const { ensurePlayerExperience } = require('../../game/playerLevels');
const { percentOf } = require('../../game/ranking');

const clone = value => JSON.parse(JSON.stringify(value));
const timestamp = () => new Date().toISOString();
const REWARD_CALCULATION_VERSION = 'official-v2';
const SENSITIVE_KEYS = new Set(['password', 'currentPassword', 'pwd', 'token', 'secret', 'authorization', 'timestamp', 'createdAt', 'updatedAt']);

function canonicalize(value, key = '') {
  if (SENSITIVE_KEYS.has(key)) return undefined;
  if (Array.isArray(value)) return value.map(item => canonicalize(item)).filter(item => item !== undefined);
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((out, name) => {
      const item = canonicalize(value[name], name);
      if (item !== undefined) out[name] = item;
      return out;
    }, {});
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  return undefined;
}

function fingerprint(value) {
  return createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex');
}

function createOfficialRewardService({
  root,
  loadPlayers = () => [],
  savePlayers = () => {},
  loadRanking = () => [],
  persist = () => {},
  logAureosTx = () => {},
  calculateGameRewards,
  calculateDailyStreak,
  checkNewAchievements,
  achievementsDef = [],
  actor = 'admin',
  validateApproval = () => {},
  clock = () => new Date(),
} = {}) {
  if (!root) throw Error('root obligatorio');
  if (typeof calculateGameRewards !== 'function') throw Error('calculateGameRewards obligatorio');
  if (typeof calculateDailyStreak !== 'function') throw Error('calculateDailyStreak obligatorio');
  if (typeof checkNewAchievements !== 'function') throw Error('checkNewAchievements obligatorio');
  if (!Array.isArray(root.rewardSettlements)) root.rewardSettlements = [];
  if (!Array.isArray(root.events)) root.events = [];

  const definitionById = new Map(achievementsDef.map(item => [item.id, item]));
  const settlementKey = ({ testId, accountPlayerId }) =>
    [testId, accountPlayerId].join(':');

  function validateRequest(input = {}) {
    for (const [name, value] of Object.entries({testId:input.testId,attemptId:input.attemptId,officialAttemptId:input.officialAttemptId,eventId:input.eventId})) assertUuid(value, name);
    if(input.rankingPublicationId!=null)assertUuid(input.rankingPublicationId,'rankingPublicationId');
    if (input.actor !== actor) throw Error('actor no autorizado');
    if (typeof input.reason !== 'string' || !input.reason.trim()) throw Error('motivo obligatorio');
    if (input.operation !== undefined && input.operation !== 'official_reward_settlement') throw Error('operacion invalida');
    if (input.rewardConfig !== undefined && (!input.rewardConfig || typeof input.rewardConfig !== 'object' || Array.isArray(input.rewardConfig))) {
      throw Error('configuracion de recompensas invalida');
    }
  }

  function assertTestFinished(testId) {
    const test = (root.tests || []).find(item => item.testId === testId);
    if (!test) throw Error('prueba no encontrada');
    if (test.status !== 'finished') throw Error('la prueba debe detenerse antes de aprobar recompensas');
  }

  function requestIdentity(input) {
    return {
      operation: input.operation || 'official_reward_settlement',
      testId: input.testId,
      attemptId: input.attemptId,
      officialAttemptId: input.officialAttemptId,
      rankingPublicationId: input.rankingPublicationId,
      accountPlayerId: input.accountPlayerId ?? null,
      reason: input.reason.trim(),
      rewardCalculationVersion: input.rewardCalculationVersion || REWARD_CALCULATION_VERSION,
      rewardConfig: input.rewardConfig || {},
    };
  }

  function findPublication(input) {
    const publication = input.rankingPublicationId==null?null:root.rankingPublications.find(item =>
      item.testId === input.testId &&
      item.attemptId === input.attemptId &&
      item.officialAttemptId === input.officialAttemptId &&
      item.rankingPublicationId === input.rankingPublicationId
    );
    if (input.rankingPublicationId!=null&&!publication) throw Error('publicacion oficial no encontrada');
    const official = root.officialAttempts.find(item =>
      item.testId === input.testId && item.attemptId === input.attemptId &&
      item.officialAttemptId === input.officialAttemptId
    );
    if (!official) throw Error('intento oficial no encontrado');
    const attempt = root.attempts.find(item => item.testId === input.testId && item.attemptId === input.attemptId);
    if (!attempt) throw Error('intento no encontrado');
    if (attempt.status !== 'finished' || attempt.deletedAt) throw Error('intento no liquidable');
    if (publication && official.accountPlayerId !== publication.accountPlayerId) throw Error('publicacion inconsistente');
    if (official.accountPlayerId !== attempt.accountPlayerId) throw Error('intento inconsistente');
    if (input.accountPlayerId !== undefined && input.accountPlayerId !== official.accountPlayerId) {
      throw Error('intento pertenece a otro alumno');
    }
    const result = publication?.record || official.resultSnapshot;
    if (!result || result.complete === false || !Number.isFinite(Number(result.score)) ||
      !Number.isFinite(Number(result.correct)) || !Number.isFinite(Number(result.wrong ?? result.incorrect))) {
      throw Error('resultado invalido');
    }
    return { publication, official, attempt, result: clone(result) };
  }

  function playerLedger(player) {
    if (!Array.isArray(player.officialRewardLedger)) player.officialRewardLedger = [];
    return player.officialRewardLedger;
  }

  function hasLedger(player, key) {
    return playerLedger(player).some(item => item.key === key);
  }

  function addLedger(player, key, amount = 0, pendingLogs = []) {
    const entry = { key, amount, recordedAt: timestamp() };
    if (pendingLogs.length) entry.pendingLogs = pendingLogs;
    playerLedger(player).push(entry);
  }

  // M18: el registro de Aureos se escribe solo DESPUES de guardar al jugador y es idempotente por clave
  // de ledger: pendingLogs se borra al registrarse, asi un reintento no duplica ni deja fantasmas.
  function flushLogs(player, players, key) {
    const entry = playerLedger(player).find(item => item.key === key);
    if (!entry || !Array.isArray(entry.pendingLogs) || !entry.pendingLogs.length) return;
    const logs = entry.pendingLogs;
    delete entry.pendingLogs;
    try {
      for (const log of logs) logAureosTx(player, log.amount, log.reason);
      savePlayers(players);
    } catch (error) {
      entry.pendingLogs = logs;
      throw error;
    }
  }

  function projectedBalances(player, rewards) {
    const normalized = clone(player);
    ensurePlayerExperience(normalized);
    const before = { aureos: Number(normalized.aureos) || 0, experience: Number(normalized.experiencia) || 0 };
    const achievementBonus = (rewards.achievements || []).reduce((sum, item) => sum + (Number(item.bonus) || 0), 0);
    return {
      before,
      after: {
        aureos: Math.max(0, before.aureos + (Number(rewards.aureos) || 0) + achievementBonus),
        experience: before.experience + (Number(rewards.experience) || 0),
      },
    };
  }

  function pureRewards(player, result, ranking, configuredRewards) {
    // Política oficial: reutiliza únicamente el cálculo matemático puro del juego;
    // no aplica historial de tablas, partidas jugadas ni efectos multijugador.
    const legacyRewards = configuredRewards === undefined;
    const rewardsConfig = legacyRewards ? {} : clone(configuredRewards);
    validateTestRewards(rewardsConfig);
    const game = calculateGameRewards(result, { hasPlayer: false });
    const streakRule = rewardsConfig.streak || {};
    const streak = legacyRewards || streakRule.enabled === true ? calculateDailyStreak(clone(player.dailyStreak)) : null;
    const achievementProbe = clone(player);
    const detectedAchievements = legacyRewards || Object.keys(rewardsConfig.achievements || {}).length ? checkNewAchievements(achievementProbe, { ...result }, ranking) : [];
    const enabledAchievements = new Set(Object.entries(rewardsConfig.achievements || {}).filter(([, rule]) => rule.enabled === true).map(([id]) => id));
    const correct = Math.max(0, Number(result.correct) || 0);
    const fallbackTotal = correct + Math.max(0, Number(result.wrong ?? result.incorrect) || 0) + Math.max(0, Number(result.timeout) || 0);
    const total = Math.max(0, Number(result.total) || fallbackTotal);
    // M20: el tramo usa el MISMO porcentaje (1 decimal) que ven UI y CSV: 199/200 = 99.5 en todas partes.
    const percentage = percentOf(correct, total);
    const tiersVersion = Number(rewardsConfig.aureosTiersVersion) || 1;
    const tier = Array.isArray(rewardsConfig.aureosTiers) ? rewardsConfig.aureosTiers.find(item => {
      if (tiersVersion >= 2) return percentage >= item.minPercent && (percentage < item.maxPercent || (item.maxPercent === 100 && percentage <= 100));
      return percentage >= item.minPercent && percentage <= item.maxPercent;
    }) : null;
    const tierAmount = tier ? Number(tier.earned || 0) - Number(tier.lost || 0) : null;
    return {
      aureos: tierAmount === null ? (rewardsConfig.aureos === undefined ? (legacyRewards ? Math.max(0, Number(game.earnedAureos) || 0) : 0) : rewardsConfig.aureos) : tierAmount,
      experience: rewardsConfig.experience === undefined ? (legacyRewards ? Math.max(0, Number(game.earnedExperience) || 0) : 0) : rewardsConfig.experience,
      streak: streak ? { ...clone(streak), bonus: 0 } : null,
      achievements: (legacyRewards ? detectedAchievements : detectedAchievements.filter(id => enabledAchievements.has(id))).map(id => ({
        id,
        bonus: legacyRewards ? (Number(definitionById.get(id)?.bonus) || 0) : (Number(rewardsConfig.achievements[id].bonus ?? definitionById.get(id)?.bonus) || 0),
      })),
    };
  }

  function safeSettlement(item) {
    if (!item) return null;
    return clone({
      rewardSettlementId: item.rewardSettlementId,
      testId: item.testId,
      attemptId: item.attemptId,
      officialAttemptId: item.officialAttemptId,
      rankingPublicationId: item.rankingPublicationId,
      accountPlayerId: item.accountPlayerId,
      status: item.status,
      eventId: item.eventId,
      requestFingerprint: item.requestFingerprint,
      actor: item.actor,
      reason: item.reason,
      rewards: item.rewards,
      rewardCalculationVersion: item.rewardCalculationVersion,
      rewardConfig: item.rewardConfig,
      balances: item.balances,
      applied: item.applied,
      createdAt: item.createdAt,
      completedAt: item.completedAt,
    });
  }

  function audit(settlement, action, eventId, metadata = {}) {
    root.events.push({
      eventId,
      testId: settlement.testId,
      attemptId: settlement.attemptId,
      actor,
      action,
      reason: settlement.reason,
      revision: 1,
      occurredAt: timestamp(),
      metadata: { ...metadata, rewardSettlementId: settlement.rewardSettlementId },
    });
  }

  function findExisting(input, key, requestFingerprint) {
    const existing = root.rewardSettlements.find(item => item.settlementKey === key || (item.testId===input.testId&&item.accountPlayerId===input.accountPlayerId));
    if (!existing) return null;
    if (existing.eventId === input.eventId) {
      if (existing.requestFingerprint !== requestFingerprint) {
        throw Error('eventId contradictorio');
      }
      return existing;
    }
    return existing;
  }

  function verifyEvent(input, key, requestFingerprint) {
    const event = root.events.find(item => item.eventId === input.eventId);
    if (!event) return;
    const existing = root.rewardSettlements.find(item => item.eventId === input.eventId);
    if (!existing || existing.settlementKey !== key || existing.requestFingerprint !== requestFingerprint ||
      event.testId !== input.testId || event.attemptId !== input.attemptId || event.action !== 'official_rewards_settled') {
      throw Error('eventId contradictorio');
    }
  }

  function applyType(settlement, type, player, players, apply) {
    const ledgerKey = `${settlement.rewardSettlementId}:${type}`;
    if (settlement.applied[type] || hasLedger(player, ledgerKey)) {
      settlement.applied[type] = true;
      flushLogs(player, players, ledgerKey);
      return;
    }
    const before = clone(player);
    const pendingLogs = [];
    apply(pendingLogs);
    try {
      addLedger(player, ledgerKey, settlement.rewards[type]?.amount || 0, pendingLogs);
      savePlayers(players);
    } catch (error) {
      Object.keys(player).forEach(key => delete player[key]);
      Object.assign(player, before);
      throw error;
    }
    settlement.applied[type] = true;
    persist();
    flushLogs(player, players, ledgerKey);
  }

  function settle(input = {}) {
    validateRequest(input);
    assertTestFinished(input.testId);
    const target = findPublication(input);
    const resolvedInput={...input,accountPlayerId:target.official.accountPlayerId};
    const key = settlementKey(resolvedInput);
    const requestFingerprint = fingerprint(requestIdentity(resolvedInput));
    const knownEvent = root.events.find(item => item.eventId === input.eventId);
    const knownSettlement = root.rewardSettlements.find(item => item.eventId === input.eventId);
    if (knownEvent || knownSettlement) verifyEvent(resolvedInput, key, requestFingerprint);
    const existing = findExisting(resolvedInput, key, requestFingerprint);
    if (existing) {
      if(existing.attemptId!==input.attemptId||existing.officialAttemptId!==input.officialAttemptId)throw Error('la participacion ya fue aprobada o esta pendiente para otro intento');
      if (existing.status === 'completed' || existing.status === 'cancelled') {
        return { settlement: safeSettlement(existing), duplicate: true };
      }
      validateApproval({testId:input.testId,attemptId:input.attemptId,accountPlayerId:target.official.accountPlayerId});
      // Una liquidación pendiente es recuperable: nunca se crea otro settlement.
      // continueSettlement consulta el ledger persistente de cada efecto y solo
      // aplica los que aún no tienen marca durable.
      const result = continueSettlement(existing, target);
      return { settlement: result.settlement, duplicate: existing.eventId === input.eventId ? false : result.duplicate };
    }

    const players = loadPlayers();
    const player = players.find(item => item.id === target.official.accountPlayerId);
    if (!player) throw Error('alumno no encontrado');
    validateApproval({testId:input.testId,attemptId:input.attemptId,accountPlayerId:target.official.accountPlayerId});
    const frozenRewards = target.attempt.configurationSnapshot?.rewards;
    const rewards = pureRewards(player, target.result, loadRanking(), frozenRewards);
    const balances = projectedBalances(player, rewards);
    const settlement = {
      rewardSettlementId: randomUUID(), settlementKey: key,
      testId: input.testId, attemptId: input.attemptId,
      officialAttemptId: input.officialAttemptId,
      rankingPublicationId: input.rankingPublicationId,
      accountPlayerId: target.official.accountPlayerId,
      status: 'pending', eventId: input.eventId, actor,
      reason: input.reason.trim(), rewards, balances, applied: {}, createdAt: timestamp(),
      rewardCalculationVersion: input.rewardCalculationVersion || REWARD_CALCULATION_VERSION,
      rewardConfig: clone(frozenRewards || {}), requestFingerprint,
    };
    root.rewardSettlements.push(settlement);
    audit(settlement, 'official_rewards_settled', input.eventId, { phase: 'started' });
    persist();
    return continueSettlement(settlement, target);
  }

  function cancelOrphan(settlement) {
    if (settlement.status !== 'pending') return false;
    settlement.status = 'cancelled';
    settlement.cancelledAt = timestamp();
    settlement.cancelReason = 'alumno no encontrado';
    audit(settlement, 'official_rewards_cancelled', randomUUID(), { reason: 'alumno no encontrado' });
    persist();
    return true;
  }

  // Cancela las liquidaciones pendientes cuyas cuentas ya no existen (sin pagar). Devuelve cuantas cancelo.
  function cancelOrphanSettlements({ testId, accountPlayerId } = {}) {
    const players = loadPlayers();
    let count = 0;
    for (const item of root.rewardSettlements) {
      if (item.status !== 'pending') continue;
      if (testId && item.testId !== testId) continue;
      if (accountPlayerId && item.accountPlayerId !== accountPlayerId) continue;
      if (!players.some(player => player.id === item.accountPlayerId) && cancelOrphan(item)) count++;
    }
    return count;
  }

  function continueSettlement(settlement, target) {
    const players = loadPlayers();
    const player = players.find(item => item.id === settlement.accountPlayerId);
    if (!player) {
      // M19: la cuenta ya no existe; no se paga a nadie y la liquidacion se cancela para no bloquear la participacion.
      cancelOrphan(settlement);
      return { settlement: safeSettlement(settlement), duplicate: false };
    }
    ensurePlayerExperience(player);
    const addAureos = amount => { player.aureos = Math.max(0, (Number(player.aureos) || 0) + (Number(amount) || 0)); };
    applyType(settlement, 'aureos', player, players, logs => {
      addAureos(settlement.rewards.aureos);
      if (settlement.rewards.aureos) logs.push({ amount: settlement.rewards.aureos, reason: 'prueba_oficial' });
    });
    applyType(settlement, 'experience', player, players, () => {
      player.experiencia = (Number(player.experiencia) || 0) + settlement.rewards.experience;
    });
    if (settlement.rewards.streak) applyType(settlement, 'streak', player, players, () => {
      player.dailyStreak = clone(settlement.rewards.streak.dailyStreak);
    });
    for (const achievement of settlement.rewards.achievements) {
      applyType(settlement, `achievement:${achievement.id}`, player, players, logs => {
        if (!Array.isArray(player.achievements)) player.achievements = [];
        if (!player.achievements.includes(achievement.id)) player.achievements.push(achievement.id);
        addAureos(achievement.bonus);
        if (achievement.bonus) logs.push({ amount: achievement.bonus, reason: `logro_oficial:${achievement.id}` });
      });
    }
    settlement.status = 'completed';
    settlement.completedAt = settlement.completedAt || timestamp();
    persist();
    return { settlement: safeSettlement(settlement), duplicate: false };
  }

  function getSettlement(input = {}) {
    for (const name of ['testId', 'attemptId', 'officialAttemptId']) assertUuid(input[name], name);
    if(input.rankingPublicationId!=null)assertUuid(input.rankingPublicationId,'rankingPublicationId');
    const item = root.rewardSettlements.find(value => value.testId===input.testId&&value.attemptId===input.attemptId&&value.officialAttemptId===input.officialAttemptId&&(input.rankingPublicationId==null||value.rankingPublicationId===input.rankingPublicationId));
    return safeSettlement(item);
  }

  function preview(input={}){
    assertTestFinished(input.testId);
    const official=root.officialAttempts.find(item=>item.testId===input.testId&&item.attemptId===input.attemptId);
    const attempt=root.attempts.find(item=>item.testId===input.testId&&item.attemptId===input.attemptId);if(!attempt||attempt.status!=='finished')throw Error('intento no terminado');
    validateApproval({testId:input.testId,attemptId:input.attemptId,accountPlayerId:attempt.accountPlayerId});
    const result=official?.resultSnapshot||(root.results||[]).find(item=>item.testId===input.testId&&item.attemptId===input.attemptId);if(!result||result.complete===false)throw Error('resultado no disponible');
    const players=loadPlayers(),player=players.find(item=>item.id===attempt.accountPlayerId);if(!player)throw Error('alumno no encontrado');
    const rewards=pureRewards(player,result,loadRanking(),attempt.configurationSnapshot?.rewards);
    const total = Math.max(0, Number(result.total) || (Number(result.correct) + Number(result.wrong ?? result.incorrect) + Number(result.timeout || 0)));
    const correct = Math.max(0, Number(result.correct) || 0);
    return {accountPlayerId:attempt.accountPlayerId,name:result.name||attempt.progress?.studentSnapshot?.name||'',correct,total,percentage:percentOf(correct,total),...projectedBalances(player,rewards),rewards,publicationRequired:false};
  }

  return { cancelOrphanSettlements, calculateRewards: (player, result, ranking, configuredRewards) => pureRewards(player, result, ranking, configuredRewards), settle, getSettlement, preview };
}

module.exports = { createOfficialRewardService };
