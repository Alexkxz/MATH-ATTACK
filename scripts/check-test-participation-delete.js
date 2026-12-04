'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const { randomUUID } = require('crypto');
const { createRoot, createTest, createAssignment, createAttempt, createResult } = require('../src/server/exams/testModel');
const { createTestStore } = require('../src/server/exams/testStore');
const { createTestService } = require('../src/server/exams/testService');

const ADMIN = 'test-admin-only';
const CREATOR = '11111111-1111-4111-8111-111111111111';
const STUDENT = '22222222-2222-4222-8222-222222222222';
const PUBLISHED_STUDENT = '33333333-3333-4333-8333-333333333333';
const REWARDED_STUDENT = '44444444-4444-4444-8444-444444444444';
const ORPHAN_STUDENT = '66666666-6666-4666-8666-666666666666';
const STOPPED_STUDENT = '55555555-5555-4555-8555-555555555555';
const configuration = {
  version: 1,
  multiplier: 5,
  total: 2,
  grade: '',
  allowedAttempts: 1,
  opsConfig: { mult: { tables: [2], ranges: [{ table: 2, from: 3, to: 4 }], manner: 'ordered' } },
};
const uuid = () => randomUUID();
const makeAttempt = (test, accountPlayerId, status, name) => createAttempt({
  testId: test.testId,
  accountPlayerId,
  status,
  startedAt: '2026-11-04T16:00:00.000Z',
  finishedAt: status === 'finished' ? '2026-11-04T16:02:00.000Z' : null,
  progress: { studentSnapshot: { name, grade: '4° Grado' }, questions: [], answers: [], currentIndex: status === 'finished' ? 2 : 1, totalQuestions: 2, correct: 1, incorrect: 0 },
});
const freePort = () => new Promise((resolve, reject) => {
  const socket = net.createServer();
  socket.once('error', reject);
  socket.listen(0, '127.0.0.1', () => {
    const { port } = socket.address();
    socket.close(error => error ? reject(error) : resolve(port));
  });
});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const seed = dir => {
  const root = createRoot();
  root.officialAttempts = [];
  root.rankingPublications = [];
  root.rewardSettlements = [];

  const retryTest = createTest({ creator: CREATOR, folio: '7101', title: 'PRUEBA FICTICIA DE REINGRESO', status: 'active', availabilityOverride: 'open', configuration });
  const retryFinished = makeAttempt(retryTest, STUDENT, 'finished', 'Alumno Ficticio');
  const retryIncomplete = makeAttempt(retryTest, STUDENT, 'incomplete', 'Alumno Ficticio');
  root.tests.push(retryTest);
  root.assignments.push(createAssignment({ testId: retryTest.testId, targetType: 'student', accountPlayerId: STUDENT }));
  root.attempts.push(retryFinished, retryIncomplete);
  root.results.push(createResult({ attemptId: retryFinished.attemptId, testId: retryTest.testId, accountPlayerId: STUDENT, score: 5, correct: 1, incorrect: 1, total: 2, complete: true }));

  const publishedTest = createTest({ creator: CREATOR, folio: '7102', title: 'PRUEBA PUBLICADA FICTICIA', status: 'active', availabilityOverride: 'open', configuration });
  const publishedAttempt = makeAttempt(publishedTest, PUBLISHED_STUDENT, 'finished', 'Alumno Publicado Ficticio');
  root.tests.push(publishedTest);
  root.assignments.push(createAssignment({ testId: publishedTest.testId, targetType: 'student', accountPlayerId: PUBLISHED_STUDENT }));
  root.attempts.push(publishedAttempt);
  root.rankingPublications.push({ rankingPublicationId: uuid(), testId: publishedTest.testId, attemptId: publishedAttempt.attemptId, accountPlayerId: PUBLISHED_STUDENT });

  const rewardedTest = createTest({ creator: CREATOR, folio: '7103', title: 'PRUEBA CON RECOMPENSA FICTICIA', status: 'active', availabilityOverride: 'open', configuration });
  const rewardedAttempt = makeAttempt(rewardedTest, REWARDED_STUDENT, 'finished', 'Alumno Recompensa Ficticio');
  root.tests.push(rewardedTest);
  root.assignments.push(createAssignment({ testId: rewardedTest.testId, targetType: 'student', accountPlayerId: REWARDED_STUDENT }));
  root.attempts.push(rewardedAttempt);
  root.rewardSettlements.push({ settlementKey: uuid(), testId: rewardedTest.testId, attemptId: rewardedAttempt.attemptId, accountPlayerId: REWARDED_STUDENT, status: 'pending' });

  const stoppedTest = createTest({ creator: CREATOR, folio: '7104', title: 'PRUEBA DETENIDA FICTICIA', status: 'closed', availabilityOverride: 'closed', configuration });
  // M19: liquidacion pendiente de una cuenta que YA NO existe en players.json: se cancela y no bloquea el borrado.
  const orphanTest = createTest({ creator: CREATOR, folio: '7105', title: 'PRUEBA CON RECOMPENSA HUERFANA', status: 'active', availabilityOverride: 'open', configuration });
  const orphanAttempt = makeAttempt(orphanTest, ORPHAN_STUDENT, 'finished', 'Alumno Cuenta Inexistente');
  root.tests.push(orphanTest);
  root.assignments.push(createAssignment({ testId: orphanTest.testId, targetType: 'student', accountPlayerId: ORPHAN_STUDENT }));
  root.attempts.push(orphanAttempt);
  root.rewardSettlements.push({ settlementKey: uuid(), testId: orphanTest.testId, attemptId: orphanAttempt.attemptId, accountPlayerId: ORPHAN_STUDENT, status: 'pending' });

  const stoppedAttempt = makeAttempt(stoppedTest, STOPPED_STUDENT, 'incomplete', 'Alumno Prueba Cerrada');
  root.tests.push(stoppedTest);
  root.assignments.push(createAssignment({ testId: stoppedTest.testId, targetType: 'student', accountPlayerId: STOPPED_STUDENT }));
  root.attempts.push(stoppedAttempt);

  fs.writeFileSync(path.join(dir, 'pruebas.json'), JSON.stringify(root, null, 2));
  fs.writeFileSync(path.join(dir, 'groups.json'), JSON.stringify({ schemaVersion: 1, groups: [] }));
  fs.writeFileSync(path.join(dir, 'data', 'config.json'), JSON.stringify({ adminUsername: 'admin', adminPassword: ADMIN }, null, 2));
  fs.writeFileSync(path.join(dir, 'data', 'players.json'), JSON.stringify([{ id: REWARDED_STUDENT, name: 'Alumno Recompensa Ficticio' }]));
  fs.writeFileSync(path.join(dir, 'data', 'ranking.json'), '[]');
  fs.writeFileSync(path.join(dir, 'data', 'aureosLog.json'), '[]');
  return { root, retryTest, retryFinished, retryIncomplete, publishedTest, publishedAttempt, rewardedTest, rewardedAttempt, orphanTest, orphanAttempt, stoppedTest, stoppedAttempt };
};
const safeStop = async child => {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGINT');
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), wait(2000)]);
  if (child.exitCode === null) child.kill('SIGKILL');
};

(async () => {
  const evidence = path.resolve(process.argv[2] || path.join('evidence', 'test-participation-delete'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-participation-delete-'));
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.mkdirSync(evidence, { recursive: true });
  const fixture = seed(dir);
  const testsPath = path.join(dir, 'pruebas.json');
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    PORT: String(port),
    MATH_ATTACK_TESTS_PATH: testsPath,
    MATH_ATTACK_GROUPS_PATH: path.join(dir, 'groups.json'),
    MATH_ATTACK_DATA_PATH: path.join(dir, 'data'),
    MATH_ATTACK_LOG_PATH: path.join(dir, 'server.log'),
  };
  let server;
  let browser;
  try {
    server = spawn(process.execPath, ['server.js'], { cwd: process.cwd(), env, stdio: 'ignore', windowsHide: true });
    let ready = false;
    for (let i = 0; i < 70; i++) {
      if (server.exitCode !== null) throw new Error(`servidor aislado terminó con código ${server.exitCode}`);
      try { if ((await fetch(`${base}/api/exam/status`)).ok) { ready = true; break; } } catch (_) {}
      await wait(100);
    }
    assert(ready, 'el servidor aislado debe iniciar');

    const post = (url, payload, password = ADMIN) => fetch(`${base}${url}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Password': password },
      body: JSON.stringify(payload),
    });
    const participationUrl = (test, student) => `/api/maestro/tests/${test.testId}/participants/${student}/participation`;

    assert.equal((await post(participationUrl(fixture.retryTest, STUDENT), { eventId: uuid(), reason: 'test' }, 'wrong')).status, 401, 'requiere autenticación docente');
    const publishedResponse = await post(participationUrl(fixture.publishedTest, PUBLISHED_STUDENT), { eventId: uuid(), reason: 'test' });
    assert.equal(publishedResponse.status, 422, 'bloquea resultados publicados');
    assert.match((await publishedResponse.json()).error, /publicado en el ranking/);
    const rewardedResponse = await post(participationUrl(fixture.rewardedTest, REWARDED_STUDENT), { eventId: uuid(), reason: 'test' });
    assert.equal(rewardedResponse.status, 422, 'bloquea recompensas pendientes de una cuenta existente');
    const orphanResponse = await post(participationUrl(fixture.orphanTest, ORPHAN_STUDENT), { eventId: uuid(), reason: 'test' });
    assert.equal(orphanResponse.status, 200, 'cancela la liquidacion pendiente de una cuenta inexistente y permite borrar');
    const afterOrphan = JSON.parse(fs.readFileSync(path.join(dir, 'pruebas.json'), 'utf8'));
    assert(!(afterOrphan.rewardSettlements || []).some(item => item.accountPlayerId === ORPHAN_STUDENT && item.status === 'pending'), 'la liquidacion huerfana ya no queda pendiente');
    const stoppedResponse = await post(participationUrl(fixture.stoppedTest, STOPPED_STUDENT), { eventId: uuid(), reason: 'test' });
    assert.equal(stoppedResponse.status, 422, 'bloquea pruebas detenidas');

    const pageContextOptions = { viewport: { width: 1366, height: 850 } };
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage(pageContextOptions);
    await page.addInitScript(({ password }) => {
      sessionStorage.setItem('maestroAuth', '1');
      sessionStorage.setItem('maestroPwd', password);
    }, { password: ADMIN });
    await page.goto(`${base}/maestro`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'PRUEBAS' }).click();
    await page.getByRole('button', { name: 'En vivo', exact: true }).click();
    await page.locator('select').first().selectOption(fixture.retryTest.testId);
    await page.getByText('Alumno Ficticio', { exact: true }).first().waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Borrar participación', exact: true }).waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(evidence, '01-supervision-antes.png'), fullPage: true });

    await page.getByRole('button', { name: 'Borrar participación', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'CONTINUAR' }).waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(evidence, '02-primera-confirmacion.png') });
    await page.getByRole('alertdialog').getByRole('button', { name: 'CONTINUAR' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'BORRAR PARTICIPACIÓN' }).waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(evidence, '03-confirmacion-final.png') });
    await page.getByRole('alertdialog').getByRole('button', { name: 'BORRAR PARTICIPACIÓN' }).click();
    await page.getByText('Participación borrada. El alumno puede iniciar de nuevo mientras la prueba siga activa.', { exact: true }).waitFor({ state: 'visible' });
    await page.getByText('Alumno Ficticio', { exact: true }).waitFor({ state: 'hidden' });
    await page.getByText(/0 intento\(s\)/).waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(evidence, '04-participacion-borrada.png'), fullPage: true });

    await page.locator('select').first().selectOption(fixture.publishedTest.testId);
    await page.getByText('Alumno Publicado Ficticio', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-delete-participation]').count(), 0, 'no ofrece el borrado en una participación publicada');
    await page.locator('select').first().selectOption(fixture.rewardedTest.testId);
    await page.getByText('Alumno Recompensa Ficticio', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-delete-participation]').count(), 0, 'no ofrece el borrado con recompensa pendiente');
    await page.locator('select').first().selectOption(fixture.stoppedTest.testId);
    await page.getByText('Alumno Prueba Cerrada', { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-delete-participation]').count(), 0, 'no ofrece el borrado cuando la prueba está detenida');

    const stored = JSON.parse(fs.readFileSync(testsPath, 'utf8'));
    const removedAttempts = stored.attempts.filter(item => item.testId === fixture.retryTest.testId && item.accountPlayerId === STUDENT);
    assert.equal(removedAttempts.length, 2, 'borra todos los intentos previos de la participación');
    assert(removedAttempts.every(item => item.status === 'deleted'), 'marca todos los intentos previos como retirados');
    assert.equal(stored.assignments.filter(item => item.testId === fixture.retryTest.testId && item.accountPlayerId === STUDENT).length, 1, 'conserva asignación');
    assert.equal(stored.tests.find(item => item.testId === fixture.retryTest.testId).status, 'active', 'conserva prueba activa');
    const removedIds = new Set([fixture.retryFinished.attemptId, fixture.retryIncomplete.attemptId]);
    assert.equal(stored.events.filter(item => item.testId === fixture.retryTest.testId && removedIds.has(item.attemptId) && item.metadata?.scope === 'participation').length, 2, 'registra auditoría para cada intento retirado');

    const isolatedStore = createTestStore({ baseDir: dir, fileName: 'pruebas.json', logger: { error() {} } });
    const service = createTestService({ store: isolatedStore });
    assert.equal(service.studentCanAccess(fixture.retryTest.testId, STUDENT), true, 'el alumno vuelve a tener acceso');
    const newAttempt = service.createStudentAttempt({ testId: fixture.retryTest.testId, accountPlayerId: STUDENT, studentSnapshot: { name: 'Alumno Ficticio', grade: '4° Grado' } });
    assert.equal(newAttempt.status, 'pending', 'se crea un intento nuevo');
    assert.equal(newAttempt.parentAttemptId, null, 'el nuevo intento empieza limpio');
    assert.equal(newAttempt.progress.questions.length, 2, 'genera preguntas para la nueva participación');

    console.log(JSON.stringify({ ok: true, checks: ['auth', 'bloqueo publicado (servidor y panel)', 'bloqueo recompensas (servidor y panel)', 'bloqueo prueba detenida (servidor y panel)', 'doble confirmación UI', 'borrado de todos los intentos previos', 'asignación y prueba conservadas', 'acceso del alumno recuperado', 'nuevo intento limpio'], screenshots: evidence }, null, 2));
  } finally {
    if (browser) await browser.close();
    await safeStop(server);
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
