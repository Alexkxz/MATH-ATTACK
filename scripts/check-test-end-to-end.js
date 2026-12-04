'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { createTestStore } = require('../src/server/exams/testStore');
const { createTestService } = require('../src/server/exams/testService');
const { createAttemptCheckpointService } = require('../src/server/exams/attemptCheckpointService');
const { createAttemptActionService } = require('../src/server/exams/attemptActionService');
const { createOfficialAttemptService } = require('../src/server/exams/officialAttemptService');
const { createOfficialRewardService } = require('../src/server/exams/officialRewardService');
const { createTest, createResult, createEvent, transitionAttempt } = require('../src/server/exams/testModel');
const { ACHIEVEMENTS_DEF, checkNewAchievements } = require('../src/game/achievements');
const { calculateDailyStreak } = require('../src/game/dailyStreak');
const { calculateGameRewards } = require('../src/game/gameRewards');
const { ensurePlayerExperience } = require('../src/game/playerLevels');
const { buildRankingCsv } = require('../src/game/ranking');
const { chromium } = require('playwright');

const ids = {
  test: '11111111-1111-4111-8111-111111111111',
  draft: '77777777-7777-4777-8777-777777777777',
  active: '88888888-8888-4888-8888-888888888888',
  archivedFinished: '99999999-9999-4999-8999-999999999999',
  attempt: '22222222-2222-4222-8222-222222222222',
  student: '33333333-3333-4333-8333-333333333333',
  creator: '44444444-4444-4444-8444-444444444444',
};
const event = n => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise(resolve => {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); });
});

function startServer(dir, port) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), NODE_PATH: process.env.MATH_ATTACK_NODE_MODULES || process.env.NODE_PATH || path.join(process.cwd(), 'node_modules'), MATH_ATTACK_DATA_PATH: dir, MATH_ATTACK_TESTS_PATH: path.join(dir, 'pruebas.json'), MATH_ATTACK_LOG_PATH: path.join(dir, 'server.log') },
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); });
  child.stderr.on('data', chunk => { output += chunk.toString(); });
  const base = `http://127.0.0.1:${port}`;
  return (async () => {
    for (let i = 0; i < 60; i += 1) {
      try { if ((await fetch(`${base}/api/ranking/avatars`)).ok) return { child, base }; } catch (_) {}
      await wait(100);
    }
    child.kill('SIGINT');
    throw Error(`servidor integral no inicio${output ? `: ${output}` : ''}`);
  })();
}

function writePlayer(dir) {
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify([{
    id: ids.student, name: 'Alumno integral', pin: '1234', grade: '5A', aureos: 0,
    experiencia: 0, dailyStreak: { current: 0, best: 0, lastDate: '01/01/2000' },
    achievements: [], gamesPlayed: 0,
  }]), 'utf8');
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-e2e-'));
  fs.writeFileSync(path.join(dir, 'ranking.json'), JSON.stringify([{ id: 'normal-1', name: 'Partida normal', score: 2 }]), 'utf8');
  writePlayer(dir);
  let server;
  try {
    let store = createTestStore({ baseDir: dir });
    let root = store.load();
    let tests = createTestService({ store });
    const test = tests.create({ title: 'Prueba integral', creator: ids.creator, configuration: { grade: '5A', total: 5 } });
    ids.test = test.testId; // el servidor ignora el testId del cliente (M2)
    // Este escenario valida compatibilidad con una prueba legacy: sin bloque rewards
    // conserva deliberadamente la liquidacion historica de cuatro efectos.
    delete test.configuration.rewards;
    assert.equal(test.status, 'draft');
    tests.update(ids.test, 2, { title: 'Prueba integral editada', configuration: test.configuration });
    // La programacion exige al menos un destinatario elegible; prepara el alumno
    // antes de programar para que este recorrido cubra el flujo asignado real.
    tests.replaceAssignments(ids.test, [
      { targetType: 'student', accountPlayerId: ids.student },
      { targetType: 'group', groupId: '5A' },
    ]);
    assert.equal(tests.schedule(ids.test, 3, { startsAt: '2030-01-01T10:00:00.000Z' }).status, 'scheduled');
    assert.equal(tests.start(ids.test, 4, { now: '2030-01-01T10:00:00.000Z' }).status, 'active');
    assert.equal(tests.listAssignments(ids.test).length, 2);

    const attempt = tests.createStudentAttempt({ testId: ids.test, accountPlayerId: ids.student, groupId: '5A', studentSnapshot: { name: 'Alumno integral', grade: '5A' } });
    assert.equal(attempt.status, 'pending');
    const started = tests.startStudentAttempt(attempt.attemptId, ids.student);
    assert.equal(started.status, 'in_progress');
    root = store.load();
    const revisionAfterStart = root.attempts.find(item => item.attemptId === attempt.attemptId).revision;
    assert.equal(started.revision, revisionAfterStart);
    const checkpoints = createAttemptCheckpointService({ store });
    const checkpointInput = { testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student, revision: 2, eventId: event(1), index: 1, correct: 1, incorrect: 0, answers: ['ok'], progress: { current: 1 } };
    assert.equal(checkpoints.saveAttemptCheckpoint(checkpointInput).duplicate, false);
    assert.equal(checkpoints.saveAttemptCheckpoint(checkpointInput).duplicate, true);
    root = store.load();
    const revisionBeforeReentry = root.attempts.find(item => item.attemptId === attempt.attemptId).revision;
    assert.equal(revisionBeforeReentry, revisionAfterStart);
    // El contrato no expone una acción administrativa de desconexión; se simula
    // el evento de transporte sobre el modelo persistido antes de reentrar.
    const disconnected = root.attempts.find(item => item.attemptId === attempt.attemptId);
    assert.equal(disconnected.status, 'in_progress');
    transitionAttempt(disconnected, 'disconnected');
    store.save(root);
    root = store.load();
    const revisionAfterDisconnect = root.attempts.find(item => item.attemptId === attempt.attemptId).revision;
    assert.equal(root.attempts.find(item => item.attemptId === attempt.attemptId).status, 'disconnected');
    assert(revisionAfterDisconnect > revisionBeforeReentry);
    assert.equal(root.checkpoints.filter(item => item.attemptId === attempt.attemptId).length, 1);
    const actions = createAttemptActionService({ root, persist: () => store.save(root) });
    assert.throws(() => actions.allowReentry({ testId: ids.test, attemptId: attempt.attemptId, actor: 'admin', revision: revisionAfterDisconnect, eventId: event(20), reason: 'revision antigua' }), /revision antigua/);
    const reentered = actions.allowReentry({ testId: ids.test, attemptId: attempt.attemptId, actor: 'admin', revision: revisionAfterDisconnect + 1, eventId: event(2), reason: 'reconexion' }).attempt;
    assert.equal(reentered.status, 'reconnected');
    assert.equal(reentered.attemptId, attempt.attemptId);
    const closed = actions.closeAttempt({ testId: ids.test, attemptId: attempt.attemptId, actor: 'admin', revision: reentered.revision + 1, eventId: event(3), reason: 'resultado recibido' }).attempt;
    assert.equal(closed.status, 'finished');
    assert.equal(closed.attemptId, attempt.attemptId);

    root = store.load();
    const result = createResult({ resultId: '66666666-6666-4666-8666-666666666666', testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student, score: 500, correct: 5, incorrect: 0 });
    Object.assign(result, { name: 'Alumno integral', grade: '5A', total: 5, pct: 100, complete: true, streak: 0, gameType: 'timed', op: '×', tables: [5], tblResults: { '+': { correct: 5, total: 5 } }, progress: { studentSnapshot: { name: 'Alumno integral', grade: '5A' }, questions: [{ questionId: 'q1', op: '+', table: 5, a: 5, b: 1 }], answers: [{ questionId: 'q1', corrected: true }] } });
    root.results.push(result);
    store.save(root);

    const loadRanking = () => JSON.parse(fs.readFileSync(path.join(dir, 'ranking.json'), 'utf8'));
    const saveRanking = rows => fs.writeFileSync(path.join(dir, 'ranking.json'), JSON.stringify(rows), 'utf8');
    root = store.load();
    root.tests.find(item => item.testId === ids.test).status = 'finished';
    store.save(root);
    root = store.load();
    const official = createOfficialAttemptService({ root, loadRanking, saveRanking, persist: () => store.save(root) });
    const officialized = official.officialize({ testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student, actor: 'admin', eventId: event(4), reason: 'validar resultado' });
    assert.equal(officialized.duplicate, false);
    assert(officialized.officialAttempt.officialAttemptId);
    const published = official.publish({ testId: ids.test, attemptId: attempt.attemptId, actor: 'admin', eventId: event(5), reason: 'publicar resultado' });
    assert.equal(published.duplicate, false);
    assert(published.publication.rankingPublicationId);

    root = store.load();
    const playersFile = path.join(dir, 'players.json');
    const reward = createOfficialRewardService({
      root, loadPlayers: () => JSON.parse(fs.readFileSync(playersFile, 'utf8')),
      savePlayers: players => fs.writeFileSync(playersFile, JSON.stringify(players), 'utf8'),
      loadRanking, saveRanking, persist: () => store.save(root),
      calculateGameRewards, calculateDailyStreak, checkNewAchievements, achievementsDef: ACHIEVEMENTS_DEF,
      ensurePlayerExperience,
    });
    const rewardInput = { testId: ids.test, attemptId: attempt.attemptId, officialAttemptId: officialized.officialAttempt.officialAttemptId, rankingPublicationId: published.publication.rankingPublicationId, accountPlayerId: ids.student, actor: 'admin', eventId: event(6), reason: 'liquidar resultado' };
    const settled = reward.settle(rewardInput);
    assert.equal(settled.settlement.status, 'completed');
    assert(settled.settlement.rewardSettlementId);
    assert.equal(JSON.parse(fs.readFileSync(playersFile, 'utf8'))[0].officialRewardLedger.length, 4);

    store = createTestStore({ baseDir: dir });
    root = store.load();
    const rewardAfterRestart = createOfficialRewardService({
      root, loadPlayers: () => JSON.parse(fs.readFileSync(playersFile, 'utf8')),
      savePlayers: players => fs.writeFileSync(playersFile, JSON.stringify(players), 'utf8'),
      loadRanking, saveRanking, persist: () => store.save(root),
      calculateGameRewards, calculateDailyStreak, checkNewAchievements, achievementsDef: ACHIEVEMENTS_DEF,
      ensurePlayerExperience,
    });
    const duplicateReward = rewardAfterRestart.settle(rewardInput);
    assert.equal(duplicateReward.duplicate, true);
    assert.equal(duplicateReward.settlement.rewardSettlementId, settled.settlement.rewardSettlementId);
    assert.equal(JSON.parse(fs.readFileSync(playersFile, 'utf8'))[0].officialRewardLedger.length, 4);
    assert.equal(root.events.filter(item => item.eventId === event(6)).length, 1);

    const generalCsv = buildRankingCsv(loadRanking());
    assert(generalCsv.includes('Partida normal'));
    assert(generalCsv.includes('Alumno integral'));
    assert(generalCsv.includes('500'));
    assert(generalCsv.includes('Prueba integral editada'));
    assert(generalCsv.includes(ids.test));
    root=store.load();
    root.tests.find(item=>item.testId===ids.test).status='active';
    root.tests.push(createTest({testId:ids.draft,title:'Borrador que debe conservarse',creator:ids.creator,status:'draft',configuration:{}}));
    root.tests.push(createTest({testId:ids.active,title:'Prueba activa que debe conservarse',creator:ids.creator,status:'active',configuration:{}}));
    const archivedFinished=createTest({testId:ids.archivedFinished,title:'Finalizada archivada ficticia',creator:ids.creator,status:'finished',configuration:{}});
    archivedFinished.status='finished';archivedFinished.archivedAt=new Date().toISOString();
    root.tests.push(archivedFinished);
    store.save(root);
    server = await startServer(dir, await freePort());
    const admin = { 'X-Admin-Password': 'admin' };
    assert.equal((await fetch(`${server.base}/api/maestro/tests`)).status, 401);
    const testsResponse = await fetch(`${server.base}/api/maestro/tests`, { headers: admin });
    assert.equal(testsResponse.status, 200);
    const studentAuth = await fetch(`${server.base}/api/student/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Alumno integral', pin: '1234' }) });
    assert.equal(studentAuth.status, 200);
    const studentCookie = studentAuth.headers.get('set-cookie');
    assert(studentCookie);
    assert.equal((await fetch(`${server.base}/api/maestro/tests`, { headers: { Cookie: studentCookie } })).status, 401);
    assert.equal((await fetch(`${server.base}/api/ranking`)).status, 401);
    const rankingResponse = await fetch(`${server.base}/api/ranking`, { headers: admin });
    const rankingRows = await rankingResponse.json();
    assert(rankingRows.some(row => row.testId === ids.test));
    assert(rankingRows.some(row => row.officialAttemptId === officialized.officialAttempt.officialAttemptId));
    const publishedRow = rankingRows.find(row => row.testId === ids.test);
    assert.equal(publishedRow.testTitle, 'Prueba integral editada');
    assert.equal(publishedRow.testFolio, '0000');
    assert.equal(publishedRow.questionDetail, undefined, 'El resumen no debe incluir el detalle.');
    const details = await (await fetch(`${server.base}/api/ranking/details`, { headers: admin })).json();
    assert.equal(details[publishedRow.id].questionDetail['+'][0].status, 'correct');
    const rankingExport = await fetch(`${server.base}/api/ranking/export`, { headers: admin });
    assert.equal(rankingExport.status, 200);
    const csv = await rankingExport.text();
    assert(csv.includes('Alumno integral'));
    assert(csv.includes('500'));
    assert(csv.includes('Prueba integral editada'));
    assert(csv.includes(ids.test));
    const finishResponse = await fetch(`${server.base}/api/exams/${ids.test}/state`, { method: 'POST', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'finish', revision: 5 }) });
    assert.equal(finishResponse.status, 200);
    const purgeResponse = await fetch(`${server.base}/api/maestro/tests/purge-finished`, { method: 'DELETE', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmation: 'DELETE_FINISHED_TESTS' }) });
    assert.equal(purgeResponse.status, 200);
    const purgeResult=await purgeResponse.json();
    assert.equal(purgeResult.deletedTests, 2, 'purge removes both visible and archived finished tests');
    assert.equal(purgeResult.rankingPublicationsPreserved,true);
    const remainingTests=(await (await fetch(`${server.base}/api/maestro/tests?includeArchived=1&limit=100`,{headers:admin})).json()).tests;
    assert(remainingTests.some(test=>test.testId===ids.draft&&test.status==='draft'),'purge leaves drafts untouched');
    assert(remainingTests.some(test=>test.testId===ids.active&&test.status==='active'),'purge leaves active tests untouched');
    assert(!remainingTests.some(test=>test.testId===ids.test),'purge removes the finalized test record');
    assert(!remainingTests.some(test=>test.testId===ids.archivedFinished),'purge removes archived finished tests too');
    const persistentAfterPurge=store.load();
    assert(persistentAfterPurge.officialAttempts.some(item=>item.officialAttemptId===officialized.officialAttempt.officialAttemptId),'official attempt snapshot remains available');
    assert(persistentAfterPurge.rankingPublications.some(item=>item.rankingPublicationId===published.publication.rankingPublicationId),'ranking publication record remains available');
    assert(persistentAfterPurge.rewardSettlements.some(item=>item.rewardSettlementId===settled.settlement.rewardSettlementId&&item.status==='completed'),'settled rewards remain available');
    const rankingAfterPurge = await (await fetch(`${server.base}/api/ranking`, { headers: admin })).json();
    const preservedPublishedRow = rankingAfterPurge.find(row => row.rankingPublicationId === published.publication.rankingPublicationId);
    assert(preservedPublishedRow);
    assert.equal(preservedPublishedRow.testTitle, 'Prueba integral editada');
    assert.equal(preservedPublishedRow.testFolio, '0000');
    const detailsAfterPurge = await (await fetch(`${server.base}/api/ranking/details`, { headers: admin })).json();
    assert.equal(detailsAfterPurge[preservedPublishedRow.id].questionDetail['+'][0].status, 'correct');
    assert(!JSON.stringify(await testsResponse.json()).match(/password|token|cookie|session/i));
    console.log('OK: flujo integral temporal draft→scheduled→active→intento→checkpoint→recuperación→finished→oficialización→publicación→recompensas, reinicio, autenticación, Ranking y exportación.');
  } finally {
    if (server?.child && !server.child.killed) server.child.kill('SIGINT');
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exit(1); });
