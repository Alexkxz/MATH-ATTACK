'use strict';

// Simulación de publicación para un grupo completamente ficticio de 15 alumnos.
// El servidor y todos los almacenes se ejecutan en una carpeta temporal.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const { createRoot, createTest, createAssignment, createAttempt, createResult } = require('../src/server/exams/testModel');
const { createTestStore } = require('../src/server/exams/testStore');

const ROOT = path.resolve(__dirname, '..');
const PASSWORD = 'fake-pruebas-15-admin';
const TEST_ID = '15151515-1515-4515-8515-151515151515';
const GROUP_ID = '15151515-1515-4515-8515-151515151516';
const CREATOR_ID = '15151515-1515-4515-8515-151515151517';
const TITLE = 'Simulaci\u00f3n ficticia de prueba combinada \u00b7 Grupo de 15';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(error => error ? reject(error) : resolve(port));
  });
});
async function stop(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGINT');
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), wait(5000)]);
  if (child.exitCode === null && child.signalCode === null) child.kill();
}
function studentFixture(index) {
  const id = crypto.randomUUID();
  return { id, accountPlayerId: id, name: `Alumno ficticio ${String(index).padStart(2, '0')}`, pin: String(4100 + index), grade: '5A', aureos: 0, experiencia: 0, avatar: { skin: 'canela', hairStyle: 'short' } };
}
function resultFixture(student, index, test, now) {
  const attemptId = crypto.randomUUID();
  const questions = [
    { questionId: `${attemptId}-cm`, questionMode: 'individual', answerMode: 'options', op: '+', a: 12 + index, b: 8, answer: 20 + index },
    { questionId: `${attemptId}-op`, questionMode: 'operations', answerMode: 'write', op: '−', a: 80 + index, b: 20, answer: 60 + index },
    { questionId: `${attemptId}-problem`, questionMode: 'problems', answerMode: 'write', problemKind: 'complete', problem: `Completa: ${30 + index} + 5`, op: '+', a: 30 + index, b: 5, answer: 35 + index },
  ];
  const wrongIndex = index % 4 === 1 ? 1 : index % 4 === 2 ? 2 : -1;
  const timeoutIndex = index % 4 === 3 ? 2 : -1;
  const answers = questions.map((question, questionIndex) => {
    const timeout = questionIndex === timeoutIndex;
    const corrected = !timeout && questionIndex !== wrongIndex;
    const answer = timeout ? null : corrected ? question.answer : question.answer + 1;
    return { questionId: question.questionId, answer, corrected, timeout, status: timeout ? 'timeout' : corrected ? 'correct' : 'wrong', elapsedMs: 2200 + index * 170 + questionIndex * 400 };
  });
  const correct = answers.filter(answer => answer.corrected).length;
  const incorrect = answers.filter(answer => !answer.corrected && !answer.timeout).length;
  const timeout = answers.filter(answer => answer.timeout).length;
  const snapshot = { name: student.name, grade: student.grade, groups: [{ groupId: GROUP_ID, name: 'Grupo Ficticio 15', grade: '5A', schoolYear: '2026-2027' }] };
  const progress = { studentSnapshot: snapshot, questions, answers, totalQuestions: questions.length, currentIndex: questions.length, correct, incorrect, timeout, score: correct * 100, timeSavedAt: now };
  const attempt = createAttempt({ attemptId, testId: TEST_ID, accountPlayerId: student.id, status: 'finished', origin: 'live_exam', configurationSnapshot: test.configurationSnapshot, startedAt: new Date(now - (45000 + index * 1000)).toISOString(), finishedAt: new Date(now - (5000 + index * 200)).toISOString(), updatedAt: new Date(now).toISOString(), progress });
  const result = createResult({ testId: TEST_ID, attemptId, accountPlayerId: student.id, score: correct * 100, correct, incorrect, timeout, total: 3, complete: true, duration: 40000 + index * 500, breakdown: { multiplier: 1 } });
  result.name = student.name;
  result.grade = student.grade;
  result.pct = Math.round(correct / 3 * 100);
  result.op = '+';
  result.progress = progress;
  result.questionDetail = questions.reduce((detail, question, questionIndex) => {
    const answer = answers[questionIndex];
    (detail[question.op] ||= []).push({ mode: question.questionMode, operation: question.op, problemKind: question.problemKind || null, answerMode: question.answerMode, table: question.a, a: question.a, b: question.b, question: question.problem || (String(question.a) + ' ' + question.op + ' ' + question.b), status: answer.status, expectedAnswer: question.answer, studentAnswer: answer.answer });
    return detail;
  }, {});
  result.problemResults = { modality: 'complete', answerMode: 'write', targetCount: 1, completedCount: 1, retryCount: 0, retryAttempts: 0, firstTryCorrectCount: 1, firstTryAccuracy: 100, averageTimeMs: 3400, bestStreak: 1, identification: { attempted: 1, correct: 1, accuracy: 100 }, solving: { attempted: 1, correct: 1, accuracy: 100 }, items: [{ problemId: `${attemptId}-problem`, operation: '+', problem: `Completa: ${30 + index} + 5`, completed: true, firstTryCorrect: true, needsRetry: false, attemptCount: 1, elapsedMs: 3400, identificationCorrect: true, solvingAttempted: true, solvingCorrect: true, attempts: [{ stage: 'operation', correct: true, response: 'Suma', expected: 'Suma' }, { stage: 'solve', correct: true, response: String(35 + index), expected: String(35 + index) }] }] };
  return { attempt, result };
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-pruebas-15-'));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const evidenceDir = path.join(ROOT, 'evidence', `pruebas-15-ficticios-${stamp}`);
  fs.mkdirSync(evidenceDir, { recursive: true });
  const students = Array.from({ length: 15 }, (_, index) => studentFixture(index + 1));
  const createdAt = new Date().toISOString();
  const configuration = {
    version: 1, grade: '5A', modes: ['individual', 'operations', 'problems'],
    publicationPolicy: 'review', allowedAttempts: 1, enableTotalTime: true, totalTimeSeconds: 600,
    modeTiming: { individual: { type: 'question', questionSeconds: 15 }, operations: { type: 'none', questionSeconds: 30 }, problems: { type: 'mode', modeSeconds: 300 } },
    enabledOperations: ['add'], operationOrder: ['add'], opsConfig: { add: { qty: 1, digits: 2, carryMode: 'both' } },
    operationsModeConfig: { enabledOperations: ['sub'], operationOrder: ['sub'], order: 'ordered', repeat: false, opsConfig: { sub: { mode: 'vertical', qty: 1, digitsA: 2, digitsB: 1, simpleDigits: false, borrowMode: 'both' } } },
    problemConfig: { kind: 'complete', selectionMode: 'automatic', count: 1, operations: ['+'], answerMode: 'write', wrongOperationBehavior: 'continue' },
  };
  let server;
  let browser;
  try {
    for (const [name, value] of Object.entries({
      'players.json': students,
      'ranking.json': [],
      'aureosLog.json': [],
      'devices.json': [],
      'config.json': { adminUsername: 'admin', adminPassword: PASSWORD },
      'groups.json': { schemaVersion: 1, groups: [{ groupId: GROUP_ID, name: 'Grupo Ficticio 15', grade: '5A', schoolYear: '2026-2027', status: 'active', memberAccountPlayerIds: students.map(student => student.id), createdAt, updatedAt: createdAt, revision: 1, history: [] }], events: [] },
    })) fs.writeFileSync(path.join(dataDir, name), JSON.stringify(value), 'utf8');
    const store = createTestStore({ baseDir: dataDir });
    const root = store.load();
    const test = createTest({ testId: TEST_ID, title: TITLE, folio: '0150', creator: CREATOR_ID, status: 'active', configuration });
    test.configurationSnapshot = { ...configuration, title: TITLE };
    root.tests.push(test);
    root.assignments.push(createAssignment({ testId: TEST_ID, targetType: 'group', groupId: GROUP_ID }));
    const now = Date.now();
    for (let index = 0; index < students.length; index += 1) {
      const { attempt, result } = resultFixture(students[index], index + 1, test, now);
      root.attempts.push(attempt);
      root.results.push(result);
    }
    store.save(root);

    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['server.js'], { cwd: ROOT, windowsHide: true, stdio: 'ignore', env: {
      ...process.env, PORT: String(port), MATH_ATTACK_DATA_PATH: dataDir,
      MATH_ATTACK_TESTS_PATH: path.join(dataDir, 'pruebas.json'), MATH_ATTACK_GROUPS_PATH: path.join(dataDir, 'groups.json'),
      MATH_ATTACK_LOG_PATH: path.join(dataDir, 'server.log'),
    } });
    for (let attempt = 0; attempt < 80; attempt += 1) {
      try { if ((await fetch(`${base}/api/exam/status`)).ok) break; } catch (_) {}
      await wait(100);
      if (attempt === 79) throw new Error('El servidor temporal no inició.');
    }
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(password => { sessionStorage.setItem('maestroAuth', '1'); sessionStorage.setItem('maestroPwd', password); }, PASSWORD);
    await page.goto(`${base}/maestro`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'PRUEBAS' }).click();
    await page.getByRole('button', { name: 'En vivo' }).click();
    await page.locator('select').first().selectOption(TEST_ID);
    const publishButtons = page.locator('[data-publish-result]');
    await publishButtons.first().waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await publishButtons.count(), 15, 'Las 15 participaciones deben estar pendientes de publicación.');
    await page.screenshot({ path: path.join(evidenceDir, '01-supervision-15-pendientes-1920x1080.png'), fullPage: true });

    await page.setViewportSize({ width: 1366, height: 768 });
    const firstStudentCard = page.locator('[data-live-attempt-grid] section').filter({ hasText: students[0].name });
    await firstStudentCard.locator('[data-publish-result]').click();
    const feedback = page.getByRole('dialog');
    await feedback.waitFor({ state: 'visible', timeout: 10000 });
    assert((await feedback.innerText()).includes('Resultado publicado'));
    assert((await feedback.innerText()).includes(students[0].name));
    await page.screenshot({ path: path.join(evidenceDir, '02-aviso-de-publicacion-1366x768.png'), fullPage: true });
    await feedback.getByRole('button', { name: 'Entendido' }).click();
    await feedback.waitFor({ state: 'hidden' });
    for (const student of students.slice(1)) {
      const studentCard = page.locator('[data-live-attempt-grid] section').filter({ hasText: student.name });
      const publish = studentCard.locator('[data-publish-result]');
      await publish.waitFor({ state: 'visible' });
      await publish.click();
      const notice = page.getByRole('dialog');
      await notice.waitFor({ state: 'visible', timeout: 10000 });
      assert((await notice.innerText()).includes(student.name), `El aviso debe identificar a ${student.name}.`);
      await notice.getByRole('button', { name: 'Entendido' }).click();
      await notice.waitFor({ state: 'hidden' });
      const firstCheck = await fetch(`${base}/api/ranking`, { headers: { 'x-admin-password': PASSWORD } });
    assert.equal(firstCheck.status, 200);
    assert((await firstCheck.json()).some(row => row.testId === TEST_ID && row.accountPlayerId === students[0].id));
    const check = await fetch(`${base}/api/ranking`, { headers: { 'x-admin-password': PASSWORD } });
      assert.equal(check.status, 200);
      const rows = (await check.json()).filter(row => row.testId === TEST_ID);
      assert(rows.some(row => row.accountPlayerId === student.id), `La publicaci?n de ${student.name} debe aparecer en el ranking.`);
    }
    const rankingResponse = await fetch(`${base}/api/ranking`, { headers: { 'x-admin-password': PASSWORD } });
    assert.equal(rankingResponse.status, 200);
    const details = await (await fetch(`${base}/api/ranking/details`, { headers: { 'x-admin-password': PASSWORD } })).json();
    const ranking = (await rankingResponse.json()).map(row => ({ ...row, ...details[row.id] }));
    const published = ranking.filter(row => row.testId === TEST_ID);
    assert.equal(published.length, 15, 'El ranking debe contener a los 15 alumnos ficticios.');
    assert.equal(new Set(published.map(row => row.accountPlayerId)).size, 15, 'No debe duplicar alumnos.');
    assert(published.every(row => row.grade === '5A' && row.group === 'Grupo Ficticio 15' && row.testFolio === '0150' && row.testTitle === TITLE));
    assert(published.every(row => ['individual', 'operations', 'problems'].every(mode => Object.values(row.questionDetail).flat().some(question => question.mode === mode))), 'Cada publicación conserva los tres modos en el detalle.');
    assert(published.every(row => row.total === 3 && row.correct + row.wrong + row.timeout === 3), 'Totales de respuestas deben cerrar en cada alumno.');
    const persisted = JSON.parse(fs.readFileSync(store.file, 'utf8'));
    assert.equal(persisted.rankingPublications.filter(row => row.testId === TEST_ID).length, 15);
    assert.equal(persisted.officialAttempts.filter(row => row.testId === TEST_ID).length, 15);
    const rankingPage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    rankingPage.on('pageerror', error => errors.push(error.message));
    await rankingPage.addInitScript(password => sessionStorage.setItem('mathAttackRankingPassword', password), PASSWORD);
    await rankingPage.goto(`${base}/ranking`, { waitUntil: 'networkidle' });
    assert((await rankingPage.locator('body').innerText()).includes('Alumno ficticio 01'), 'La página real del ranking debe renderizar el grupo publicado.');
    await rankingPage.getByRole('tab', { name: /Pruebas/ }).click();
    const dateCard = rankingPage.getByRole('button').filter({ hasText: '15 resultados' }).first();
    await dateCard.waitFor({ state: 'visible', timeout: 10000 });
    await rankingPage.screenshot({ path: path.join(evidenceDir, '03-ranking-grupo-15-fecha-1366x768.png'), fullPage: true });
    await dateCard.click();
    await rankingPage.getByRole('button').filter({ hasText: TITLE }).click();
    assert((await rankingPage.locator('body').innerText()).includes('15 alumnos'));
    for (const name of ['Alumno ficticio 01', 'Alumno ficticio 15']) assert((await rankingPage.locator('body').innerText()).includes(name));
    await rankingPage.screenshot({ path: path.join(evidenceDir, '04-ranking-final-15-alumnos-1366x768.png'), fullPage: true });
    await rankingPage.setViewportSize({ width: 360, height: 800 });
    const horizontalOverflow = await rankingPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(horizontalOverflow, false, 'El ranking en celular no debe desbordar horizontalmente la p?gina.');
    await rankingPage.screenshot({ path: path.join(evidenceDir, '05-ranking-final-15-alumnos-360x800.png'), fullPage: true });
    assert.deepEqual(errors, [], `No debe haber errores JS: ${errors.join(' | ')}`);
    console.log(`OK grupo ficticio de 15: supervisión, publicación individual, ranking y detalle por modos. Evidencias: ${evidenceDir}`);
    console.log('Resultado sintético: 15/15 publicados; 15 intentos oficiales; grado/grupo/folio preservados; tres modos presentes; totals consistentes.');
  } finally {
    if (browser) await browser.close();
    await stop(server);
    const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(dataDir));
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`La limpieza intentó salir de Temp: ${dataDir}`);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
