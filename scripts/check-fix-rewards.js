'use strict';
// VerificaciÃ³n (solo Node, sin servidor ni navegador) de las correcciones M15 a M20 del agente RECOMPENSAS.
// Usa servicios con stores en memoria; no toca players.json, ranking.json, aureosLog.json ni pruebas.json.

const assert = require('assert');
const { randomUUID } = require('crypto');
const ranking = require('../src/game/ranking');
const { createOfficialAttemptService } = require('../src/server/exams/officialAttemptService');
const { createOfficialRewardService } = require('../src/server/exams/officialRewardService');
const { createAttemptActionService } = require('../src/server/exams/attemptActionService');
const { createStudentTestStatsService } = require('../src/server/exams/studentTestStatsService');
const { createRoot, createTest, createAttempt } = require('../src/server/exams/testModel');
const { calculateGameRewards } = require('../src/game/gameRewards');
const { calculateDailyStreak } = require('../src/game/dailyStreak');
const { ACHIEVEMENTS_DEF, checkNewAchievements } = require('../src/game/achievements');

const id = () => randomUUID();
const clone = value => JSON.parse(JSON.stringify(value));

// ---------------------------------------------------------------- M15
{
  const evil = ['=HYPERLINK("http://x","Click")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd', '\rcmd'];
  const csv = ranking.buildRankingCsv(evil.map((name, index) => ({ id: index, name, grade: '5A', testTitle: '=1+1', score: 1 })));
  for (const name of evil) assert(csv.includes(`"'${name.replace(/"/g, '""')}"`), `celda neutralizada: ${JSON.stringify(name)}`);
  assert(csv.includes('"\'=1+1"'), 'tambien el titulo de prueba');
  assert(!/(^|,)"[=+\-@]/m.test(csv.split('\n').slice(1).join('\n')), 'ninguna celda de texto empieza con caracter de formula');
  const normal = ranking.buildRankingCsv([{ name: 'Ana "la" Gomez, Jr', grade: '5A' }]);
  assert(normal.includes('"Ana ""la"" Gomez, Jr"'), 'se conserva el escape de comillas y comas');
  assert(!normal.includes('"\'Ana'), 'un texto normal no se altera');
  const imported = ranking.importRankingRows([], [{ id: 'x', name: 'A'.repeat(500), grade: 'g\u0000\u0007' }]);
  assert.equal(imported.imported[0].name.length, 120, 'nombre importado acotado a 120');
  assert.equal(imported.imported[0].grade, 'g', 'sin caracteres de control');
  const many = ranking.importRankingRows([], Array.from({ length: 2005 }, (_, i) => ({ name: `N${i}`, score: i })));
  assert.equal(many.added, 2005, 'se importan todas las filas validas, aunque excedan 2000');
  assert.equal(many.truncated, 0, 'la importacion no trunca filas por cantidad');
}

// ---------------------------------------------------------------- M16
{
  const official = n => ({ id: `o${n}`, name: 'O', publicationType: 'official_exam', rankingPublicationId: `o${n}` });
  const plain = n => ({ id: `p${n}`, name: 'P' });
  const list = [...Array.from({ length: 2001 }, (_, i) => plain(i)), official(1), official(2), plain('last'), plain('last2')];
  const unlimited = ranking.limitRanking(list, 500);
  assert.equal(unlimited.length, list.length, 'el ranking conserva resultados oficiales y de juego aunque rebase 2000');
  assert(unlimited.some(r => r.id === 'o1') && unlimited.some(r => r.id === 'o2'), 'las pruebas oficiales se conservan');
  assert(unlimited.some(r => r.id === 'plast2') && unlimited.some(r => r.id === 'plast'), 'tambien se conservan todos los resultados de juego');
}

// ---------------------------------------------------------------- helpers de publicacion oficial
function publicationFixture({ correct = 8, total = 10 } = {}) {
  const testId = id(), attemptId = id(), student = id();
  const root = createRoot();
  const test = createTest({ testId, title: 'Prueba', creator: id(), status: 'finished' });
  const attempt = createAttempt({ attemptId, testId, accountPlayerId: student, status: 'finished' });
  const result = { resultId: id(), attemptId, testId, accountPlayerId: student, name: 'Ana', grade: '5A', score: 500, correct, incorrect: total - correct, wrong: total - correct, timeout: 0, total, complete: true, isExam: true, tblResults: { 'Ã—': { correct, total } } };
  root.tests.push(test); root.attempts.push(attempt); root.results.push(result);
  root.officialAttempts = [{ officialAttemptId: id(), testId, attemptId, accountPlayerId: student, resultId: result.resultId, resultSnapshot: result }];
  return { root, testId, attemptId, student };
}

// ---------------------------------------------------------------- M16 + M17
{
  const { root, testId, attemptId } = publicationFixture();
  const otherOfficials = Array.from({ length: 5 }, (_, i) => ({ id: `ofi${i}`, name: 'Otro', testId: id(), accountPlayerId: id(), rankingPublicationId: `ofi${i}`, publicationType: 'official_exam' }));
  let stored = [...Array.from({ length: 1995 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })), ...otherOfficials].reverse();
  stored = [...otherOfficials, ...stored.filter(r => !r.testId)]; // 5 oficiales al frente, 1995 normales detrás
  assert.equal(stored.length, 2000);
  const calls = [];
  let failRanking = true;
  const service = createOfficialAttemptService({
    root, loadRanking: () => stored,
    saveRanking: value => { calls.push('saveRanking'); if (failRanking) { failRanking = false; throw Error('fallo ranking'); } stored = value; },
    persist: () => calls.push('persist'),
  });
  const input = { testId, attemptId, actor: 'admin', eventId: id(), reason: 'publicar' };
  assert.throws(() => service.publish(input), /fallo ranking/);
  assert.deepEqual(calls.slice(0, 2), ['persist', 'saveRanking'], 'M17: pruebas.json (persist) se guarda antes que ranking');
  assert.equal(root.rankingPublications.length, 1, 'la publicacion queda registrada en la fuente de verdad');
  assert(!stored.some(r => r.testId === testId), 'el ranking aun no tiene el registro (caida simulada)');
  const retry = service.publish(input);
  assert.equal(retry.duplicate, true);
  assert.equal(stored.filter(r => r.testId === testId).length, 1, 'el reintento reconcilia el ranking');
  service.publish(input);
  service.publish({ ...input, eventId: id() });
  assert.equal(stored.filter(r => r.testId === testId).length, 1, 'reconciliar es idempotente: no duplica');
  assert.equal(service.reconcileAll(), 0);
  assert.equal(root.rankingPublications.length, 1);
  assert.equal(stored.filter(r => String(r.id).startsWith('ofi')).length, 5, 'M16: los oficiales de otras pruebas no se pierden');
  assert.equal(stored.length, 2001, 'la publicación agrega su resultado sin recortar historial');
  // reconcileAll tras "reinicio": ranking sin el registro
  stored = stored.filter(r => r.testId !== testId);
  assert.equal(service.reconcileAll(), 1);
  assert.equal(stored.filter(r => r.testId === testId).length, 1);
}

// ---------------------------------------------------------------- M18 y M19
function rewardFixture() {
  const testId = id(), attemptId = id(), officialAttemptId = id(), publicationId = id(), playerId = id();
  const record = { resultId: id(), attemptId, testId, accountPlayerId: playerId, name: 'Ana', grade: '5A', score: 1000, correct: 10, incorrect: 0, wrong: 0, total: 10, pct: 100, streak: 20, op: 'Ã—', gameType: 'timed', difficulty: 'medium', tblResults: { 2: { total: 10, correct: 10 } }, complete: true, rankingPublicationId: publicationId };
  const root = {
    schemaVersion: 1, tests: [{ testId, status: 'finished' }], assignments: [], checkpoints: [], events: [],
    attempts: [{ attemptId, testId, accountPlayerId: playerId, status: 'finished' }], results: [record],
    officialAttempts: [{ officialAttemptId, testId, attemptId, accountPlayerId: playerId, resultId: record.resultId, resultSnapshot: record }],
    rankingPublications: [{ rankingPublicationId: publicationId, testId, attemptId, officialAttemptId, accountPlayerId: playerId, record }],
  };
  const state = { players: [{ id: playerId, name: 'Ana', grade: '5A', aureos: 10, experiencia: 0, dailyStreak: { current: 0, best: 0, lastDate: '01/01/2000' }, achievements: [] }], logs: [], failSave: 0 };
  const service = createOfficialRewardService({
    root, loadPlayers: () => state.players,
    savePlayers: value => { if (state.failSave > 0) { state.failSave -= 1; throw Error('fallo de persistencia'); } state.players = value; },
    loadRanking: () => [record], persist: () => {},
    logAureosTx: (player, delta, reason) => state.logs.push({ id: player.id, delta, reason }),
    calculateGameRewards, calculateDailyStreak, checkNewAchievements, achievementsDef: ACHIEVEMENTS_DEF,
  });
  const request = () => ({ testId, attemptId, officialAttemptId, rankingPublicationId: publicationId, eventId: id(), actor: 'admin', reason: 'recompensa' });
  return { root, state, service, request, testId, attemptId, playerId };
}

// M18
{
  const { state, service, request } = rewardFixture();
  state.failSave = 1;
  assert.throws(() => service.settle(request()), /fallo de persistencia/);
  assert.equal(state.logs.length, 0, 'M18: sin entrada fantasma si savePlayers falla');
  assert.equal(state.players[0].aureos, 10, 'saldo restaurado');
  const done = service.settle(request());
  assert.equal(done.settlement.status, 'completed');
  assert.equal(state.logs.filter(l => l.reason === 'prueba_oficial').length, 1, 'el log se registra una sola vez tras el guardado');
  const aureosAfter = state.players[0].aureos;
  service.settle(request());
  assert.equal(state.logs.filter(l => l.reason === 'prueba_oficial').length, 1, 'idempotente por clave de ledger');
  assert.equal(state.players[0].aureos, aureosAfter);
  assert(!state.players[0].officialRewardLedger.some(e => e.pendingLogs), 'no quedan logs pendientes');
}
// M19
{
  const { root, state, service, request, testId, attemptId, playerId } = rewardFixture();
  state.failSave = 1;
  assert.throws(() => service.settle(request()), /fallo de persistencia/);
  assert.equal(root.rewardSettlements[0].status, 'pending');
  state.players = []; // la cuenta se borro
  const cancelled = service.settle(request());
  assert.equal(cancelled.settlement.status, 'cancelled', 'M19: liquidacion cancelada, no queda bloqueada');
  assert.equal(state.logs.length, 0, 'no se paga a nadie');
  assert.equal(state.players.length, 0);

  // deleteParticipation: bloqueada sin gancho; permitida con cancelOrphanSettlements
  const build = withHook => {
    const f = rewardFixture();
    const actionRoot = createRoot();
    const test = createTest({ testId: f.testId, title: 'T', creator: id(), status: 'active' });
    const attempt = createAttempt({ attemptId: f.attemptId, testId: f.testId, accountPlayerId: f.playerId, status: 'in_progress' });
    actionRoot.tests.push(test); actionRoot.attempts.push(attempt);
    f.state.failSave = 1;
    assert.throws(() => f.service.settle(f.request()));
    actionRoot.rewardSettlements = f.root.rewardSettlements;
    actionRoot.events = f.root.events;
    f.state.players = [];
    const actions = createAttemptActionService({ root: actionRoot, persist: () => {}, ...(withHook ? { cancelOrphanSettlements: f.service.cancelOrphanSettlements } : {}) });
    return { actions, f };
  };
  const blocked = build(false);
  assert.throws(() => blocked.actions.deleteParticipation({ testId: blocked.f.testId, accountPlayerId: blocked.f.playerId, actor: 'admin', eventId: id(), reason: 'x' }), /recompensas pendientes/);
  const ok = build(true);
  const out = ok.actions.deleteParticipation({ testId: ok.f.testId, accountPlayerId: ok.f.playerId, actor: 'admin', eventId: id(), reason: 'x' });
  assert.equal(out.duplicate, false);
  assert.equal(ok.f.root.rewardSettlements[0].status, 'cancelled');
}

// ---------------------------------------------------------------- M20
{
  assert.equal(ranking.percentOf(199, 200), 99.5);
  assert.equal(ranking.percentOf(1, 3), 33.3);
  assert.equal(ranking.percentOf(2, 3), 66.7);
  assert.equal(ranking.percentOf(0, 0), 0);
  assert.equal(ranking.percentOf(1999, 2000), 100, 'el redondeo a 1 decimal es el que se muestra y se paga');

  const csv = ranking.buildRankingCsv([{ name: 'Ana', tblResults: { 'Ã—': { correct: 199, total: 200 } }, pct: ranking.percentOf(199, 200) }]);
  assert(csv.includes('99.5%,199,200'), 'CSV: 99.5 %');

  const fx = publicationFixture({ correct: 199, total: 200 });
  const attemptService = createOfficialAttemptService({ root: fx.root });
  const prepared = attemptService.preparePublication({ testId: fx.testId, attemptId: fx.attemptId });
  assert.equal(prepared.pct, 99.5, 'officialAttemptService: 99.5');

  const rewards = createOfficialRewardService({ root: { rewardSettlements: [], events: [] }, calculateGameRewards, calculateDailyStreak, checkNewAchievements });
  const player = { id: id(), aureos: 0, experiencia: 0, dailyStreak: {}, achievements: [] };
  // Los tramos son enteros: [0,50) y [50,100]. 49.96 % se muestra como 50 (1 decimal) y por coherencia paga el tramo de 50.
  const config = { aureosTiersVersion: 2, aureosTiers: [
    { minPercent: 0, maxPercent: 50, earned: 1, lost: 0 },
    { minPercent: 50, maxPercent: 100, earned: 9, lost: 0 },
  ] };
  const pay = (correct, total) => rewards.calculateRewards(player, { correct, wrong: total - correct, total, score: 1 }, [], config).aureos;
  assert.equal(pay(199, 200), 9, 'recompensa: 99.5 cae en el tramo [50,100]');
  assert.equal(pay(49, 100), 1, '49 % queda en el tramo inferior');
  assert.equal(ranking.percentOf(4996, 10000), 50, '49.96 se muestra como 50.0');
  assert.equal(pay(4996, 10000), 9, 'lo que se muestra (50.0) es lo que se paga');

  const root = { tests: [{ testId: 't1', title: 'T', folio: '1' }], attempts: [{ attemptId: 'a1', testId: 't1', accountPlayerId: 's', status: 'finished', finishedAt: '2026-01-01T00:00:00Z' }], results: [{ attemptId: 'a1', testId: 't1', accountPlayerId: 's', complete: true, correct: 199, total: 200, completedAt: '2026-01-01T00:00:00Z' }] };
  const stats = createStudentTestStatsService({ loadRoot: () => root }).listRecentFinished('s');
  assert.equal(stats.tests[0].percent, 99.5, 'studentTestStatsService: 99.5');
}

// ---------------------------------------------------------------- BAJO: orden reciente sin NaN
{
  const mk = (aid, tid, finishedAt, completedAt) => ({ attempt: { attemptId: aid, testId: tid, accountPlayerId: 's', status: 'finished', finishedAt, startedAt: finishedAt }, result: { attemptId: aid, testId: tid, accountPlayerId: 's', complete: true, correct: 1, total: 2, ...(completedAt ? { completedAt } : {}) } });
  const rows = [
    mk('a1', 'tA', '2026-01-01T10:00:00Z'),            // sin completedAt: usa finishedAt
    mk('a2', 'tB', '2026-01-02T10:00:00Z'),            // sin completedAt, mas reciente por finishedAt
    mk('a3', 'tC', undefined),                           // sin fechas: va al final
    mk('a4', 'tA', undefined),                           // mismo test, sin fechas: no debe romper
  ];
  const root = { tests: ['tA', 'tB', 'tC'].map(testId => ({ testId, title: testId })), attempts: rows.map(r => r.attempt), results: rows.map(r => r.result) };
  const out = createStudentTestStatsService({ loadRoot: () => root }).listRecentFinished('s');
  assert.deepEqual(out.tests.map(t => t.testId), ['tB', 'tA', 'tC'], 'orden por finishedAt y luego indice, sin NaN');
  const tie = { tests: [{ testId: 'tA', title: 'A' }], attempts: [rows[2].attempt, { ...rows[3].attempt }].map(a => a), results: [rows[2].result, { ...rows[3].result, testId: 'tA' }] };
  tie.attempts[0] = { ...tie.attempts[0], testId: 'tA' }; tie.results[0] = { ...tie.results[0], testId: 'tA' };
  const tieOut = createStudentTestStatsService({ loadRoot: () => tie }).listRecentFinished('s');
  assert.equal(tieOut.tests.length, 1);
  assert.equal(tieOut.tests[0].attemptNumber, 2, 'en empate gana el intento de mayor indice');
}

console.log('OK check-fix-rewards: M15 (CSV), M16 (tope), M17 (orden/reconciliacion), M18 (log tras guardado), M19 (liquidacion huerfana), M20 (porcentaje unico), orden reciente.');
