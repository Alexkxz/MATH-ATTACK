'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', reject); probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)); }); });
const ready = url => new Promise((resolve, reject) => { const started = Date.now(); const probe = () => { const request = http.get(url, response => { response.resume(); if (response.statusCode < 500) return resolve(); retry(); }); request.on('error', retry); }; const retry = () => Date.now() - started > 10000 ? reject(Error('El servidor no inició')) : setTimeout(probe, 40); probe(); });
const eventually = async (predicate, message) => { const started = Date.now(); while (Date.now() - started < 4000) { if (predicate()) return; await wait(20); } throw Error(message); };

class PlayerClient {
  constructor(url, name, grade, cookie) {
    this.messages = []; this.ws = new WebSocket(url, { headers: { Cookie: cookie } });
    this.ready = new Promise((resolve, reject) => { this.ws.once('open', resolve); this.ws.once('error', reject); }).then(() => {
      this.ws.on('message', raw => { try { this.messages.push(JSON.parse(String(raw))); } catch (_) {} });
      this.ws.send(JSON.stringify({ type: 'player_identify', name, grade }));
      this.ws.send(JSON.stringify({ type: 'session_update', name, grade, gameMode: 'solo', status: 'playing' }));
    });
  }
  received(type, testId) { return this.messages.some(message => message.type === type && (!testId || message.testId === testId || message.config?.testId === testId)); }
  examConfig(testId) { return this.messages.filter(message => message.type === 'exam_start' && message.config?.testId === testId).at(-1)?.config || null; }
  close() { if (this.ws.readyState === WebSocket.OPEN) this.ws.close(); }
}

(async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-simultaneous-exams-'));
  const clients = []; let child;
  try {
    const students = [
      { id: '11111111-1111-4111-8111-111111111111', name: 'Ana', grade: '3° Grado', pin: '1111' },
      { id: '22222222-2222-4222-8222-222222222222', name: 'Beto', grade: '4° Grado', pin: '2222' },
    ];
    fs.writeFileSync(path.join(tempDir, 'config.json'), JSON.stringify({ adminUsername: 'admin', adminPassword: 'simultaneous-secret' }));
    fs.writeFileSync(path.join(tempDir, 'players.json'), JSON.stringify(students));
    ['ranking.json', 'aureosLog.json', 'devices.json'].forEach(file => fs.writeFileSync(path.join(tempDir, file), '[]'));
    const port = await freePort();
    child = spawn(process.execPath, ['server.js'], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, PORT: String(port), MATH_ATTACK_DATA_PATH: tempDir, MATH_ATTACK_TESTS_PATH: path.join(tempDir, 'pruebas.json') }, stdio: 'ignore', windowsHide: true });
    const base = `http://127.0.0.1:${port}`, headers = { 'Content-Type': 'application/json', 'X-Admin-Password': 'simultaneous-secret' };
    await ready(`${base}/api/exam/status`);
    for (const student of students) {
      const login = await fetch(`${base}/api/student/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: student.name, pin: student.pin }) });
      assert.equal(login.status, 200, `fictional student ${student.name} should authenticate before websocket connection`);
      const cookie = login.headers.get('set-cookie')?.split(';')[0];
      assert(cookie, 'student auth should issue a session cookie');
      clients.push(new PlayerClient(`ws://127.0.0.1:${port}/ws`, student.name, student.grade, cookie));
    }
    await Promise.all(clients.map(client => client.ready));

    const tests = [];
    for (const student of students) {
      const created = await fetch(`${base}/api/exams`, { method: 'POST', headers, body: JSON.stringify({ title: `Prueba ${student.grade}`, configuration: { version: 1, grade: student.grade, modes: ['individual'], enabledOperations: ['add'], operationOrder: ['add'], opsConfig: { add: { qty: 1, digits: 1, carryMode: 'direct' } }, answerMode: 'write', order: 'ordered', repeat: false, total: 1 } }) });
      const createdData = await created.json(); assert.equal(created.status, 201);
      const test = createdData.test;
      const assignments = await fetch(`${base}/api/exams/${test.testId}/assignments`, { method: 'PUT', headers, body: JSON.stringify({ assignments: [{ targetType: 'student', accountPlayerId: student.id }] }) });
      assert.equal(assignments.status, 200);
      const activated = await fetch(`${base}/api/exams/${test.testId}/state`, { method: 'POST', headers, body: JSON.stringify({ action: 'start', revision: Number(test.revision) + 1 }) });
      const activeData = await activated.json(); assert.equal(activated.status, 200);
      tests.push({ ...activeData.test, student });
    }
    for (const test of tests) {
      const started = await fetch(`${base}/api/exam/start`, { method: 'POST', headers, body: JSON.stringify({ password: 'simultaneous-secret', testId: test.testId, grade: test.student.grade, ops: ['add'], opsConfig: { add: { qty: 1 } }, total: 1 }) });
      assert.equal(started.status, 200);
    }
    for (let index = 0; index < clients.length; index += 1) {
      await eventually(() => clients[index].received('exam_start', tests[index].testId), `El alumno de ${tests[index].student.grade} no recibió su prueba.`);
      tests.forEach((test, otherIndex) => { if (otherIndex !== index) assert.equal(clients[index].received('exam_start', test.testId), false, `${tests[index].student.grade} recibió la prueba de ${test.student.grade}.`); });
    }
    const liveStatus = await (await fetch(`${base}/api/exam/status`)).json();
    assert.equal(liveStatus.examModes.length, 2, 'Deben coexistir dos pruebas activas.');

    const ongoingTest = tests[0], stoppedTest = tests[1];
    const ongoingConfig = clients[0].examConfig(ongoingTest.testId), stoppedConfig = clients[1].examConfig(stoppedTest.testId);
    assert(ongoingConfig && stoppedConfig, 'Cada alumno debe conservar la configuración recibida de su propio folio.');
    clients[0].ws.send(JSON.stringify({ type: 'session_update', name: ongoingTest.student.name, grade: ongoingTest.student.grade, gameMode: 'solo', status: 'playing', isExam: true, examTestId: ongoingTest.testId, examStartedAt: ongoingConfig.startedAt, qIndex: 0, totalQ: 1, score: 0, correct: 0, wrong: 0, timeout: 0, timeLeft: 30, timeLimit: 30, currentQuestionMode: 'individual', examQuestions: [] }));
    await eventually(() => JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).attempts.some(row => row.testId === ongoingTest.testId && row.accountPlayerId === ongoingTest.student.id && row.status === 'in_progress'), 'La prueba que seguirá activa debe tener un intento en curso guardado.');
    let savedRoot = JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8'));
    const ongoingAttemptBeforeStop = savedRoot.attempts.find(row => row.testId === ongoingTest.testId && row.accountPlayerId === ongoingTest.student.id);
    assert.equal(ongoingAttemptBeforeStop.progress.answers.length, 0, 'El intento B comienza con cero respuestas.');

    // M13: el servidor ya no acepta un resultado sin intento previo; el alumno B envia primero su avance (con una respuesta incorrecta verificable).
    const stoppedProgress = (examQuestions, qIndex) => ({ type: 'session_update', name: stoppedTest.student.name, grade: stoppedTest.student.grade, gameMode: 'solo', status: 'playing', isExam: true, examTestId: stoppedTest.testId, examStartedAt: stoppedConfig.startedAt, qIndex, totalQ: 1, score: 0, correct: 0, wrong: 0, timeout: 0, timeLeft: 30, timeLimit: 30, currentQuestionMode: 'individual', examQuestions });
    clients[1].ws.send(JSON.stringify(stoppedProgress([], 0)));
    await eventually(() => JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).attempts.some(row => row.testId === stoppedTest.testId && row.progress?.questions?.length), 'El intento B debe existir con preguntas del servidor antes de su resultado.');
    const stoppedQuestion = JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).attempts.find(row => row.testId === stoppedTest.testId).progress.questions[0];
    clients[1].ws.send(JSON.stringify(stoppedProgress([{ questionId: stoppedQuestion.questionId, answer: Number(stoppedQuestion.a) + Number(stoppedQuestion.b) + 1000, status: 'wrong', elapsedMs: 500 }], 1)));
    await eventually(() => JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).attempts.find(row => row.testId === stoppedTest.testId)?.progress.answers.length === 1, 'La respuesta incorrecta de B debe quedar verificada por el servidor.');
    const stoppedResultMessage = { type: 'save_result', id: '66666666-6666-4666-8666-000000000002', gameId: 'fixture-game-stopped', isExam: true, examTestId: stoppedTest.testId, examStartedAt: stoppedConfig.startedAt, name: stoppedTest.student.name, grade: stoppedTest.student.grade, gameMode: 'solo', gameType: 'free', op: 'add', score: 0, correct: 0, wrong: 1, timeout: 0, total: 1, pct: 0, durationMs: 1000, questionDetail: { '+': [{ questionId: 'question-stopped', operation: '+', mode: 'individual', a: 2, b: 3, question: '2 + 3', studentAnswer: 0, expectedAnswer: 5, status: 'wrong', elapsedMs: 1000 }] } };
    clients[1].ws.send(JSON.stringify(stoppedResultMessage));
    await eventually(() => JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).results.some(row => row.testId === stoppedTest.testId), 'El resultado del primer folio debe guardarse antes de detenerlo.');

    // La acción real del botón "Detener prueba e intentos" lleva el testId elegido.
    const stopped = await fetch(`${base}/api/exam/stop`, { method: 'POST', headers, body: JSON.stringify({ password: 'simultaneous-secret', testId: stoppedTest.testId }) });
    assert.equal(stopped.status, 200);
    await eventually(() => clients[1].received('exam_stop', stoppedTest.testId), 'El alumno de la prueba detenida no recibió exam_stop.');
    assert.equal(clients[0].received('exam_stop', stoppedTest.testId), false, 'Detener el folio B no debe alcanzar al alumno de A.');
    const remaining = await (await fetch(`${base}/api/exam/status`)).json();
    assert.equal(remaining.examModes.length, 1, 'Después de detener B, A sigue activa.');
    assert.equal(remaining.examModes[0].testId, ongoingTest.testId, 'El único modo activo debe seguir siendo el folio A.');
    savedRoot = JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8'));
    assert.equal(savedRoot.tests.find(row => row.testId === stoppedTest.testId).status, 'finished', 'La acción de detener finaliza únicamente el folio B.');
    assert.equal(savedRoot.tests.find(row => row.testId === ongoingTest.testId).status, 'active');
    const ongoingAttemptAfterStop = savedRoot.attempts.find(row => row.attemptId === ongoingAttemptBeforeStop.attemptId);
    assert.equal(ongoingAttemptAfterStop.status, 'in_progress', 'El intento A no debe cerrarse al detener B.');
    assert.deepEqual(ongoingAttemptAfterStop.progress.answers, [], 'El avance de A queda intacto justo después de detener B.');

    const ongoingQuestion = ongoingAttemptAfterStop.progress.questions[0];
    assert(ongoingQuestion?.questionId, 'El intento A conserva una pregunta identificada.');
    const answer = Number(ongoingQuestion.a) + Number(ongoingQuestion.b);
    const continuedProgress = { type: 'session_update', name: ongoingTest.student.name, grade: ongoingTest.student.grade, gameMode: 'solo', status: 'playing', isExam: true, examTestId: ongoingTest.testId, examStartedAt: ongoingConfig.startedAt, qIndex: 1, totalQ: 1, score: 120, correct: 1, wrong: 0, timeout: 0, timeLeft: 20, timeLimit: 30, currentQuestionMode: 'individual', examQuestions: [{ questionId: ongoingQuestion.questionId, answer, status: 'correct', elapsedMs: 1500 }] };
    clients[0].ws.send(JSON.stringify(continuedProgress));
    await eventually(() => JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).attempts.find(row => row.attemptId === ongoingAttemptBeforeStop.attemptId)?.progress.answers.length === 1, 'El alumno A debe poder responder y guardar avance después de detener B.');
    clients[0].ws.send(JSON.stringify({ type: 'save_result', id: '66666666-6666-4666-8666-000000000001', gameId: 'fixture-game-ongoing', isExam: true, examTestId: ongoingTest.testId, examStartedAt: ongoingConfig.startedAt, name: ongoingTest.student.name, grade: ongoingTest.student.grade, gameMode: 'solo', gameType: 'free', op: 'add', score: 120, correct: 1, wrong: 0, timeout: 0, total: 1, pct: 100, durationMs: 1500, examQuestions: continuedProgress.examQuestions }));
    await eventually(() => JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8')).results.length === 2, 'Los resultados de ambos folios deben persistir, incluido A completado después de detener B.');

    savedRoot = JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8'));
    const expectedResults = [
      { test: stoppedTest, student: stoppedTest.student, correct: 0, incorrect: 1 },
      { test: ongoingTest, student: ongoingTest.student, correct: 1, incorrect: 0 },
    ];
    for (const expected of expectedResults) {
      const attempt = savedRoot.attempts.find(row => row.testId === expected.test.testId && row.accountPlayerId === expected.student.id);
      const result = savedRoot.results.find(row => row.testId === expected.test.testId && row.attemptId === attempt?.attemptId);
      assert(attempt && result, `El resultado de ${expected.test.folio} debe apuntar a su intento y alumno.`);
      assert.equal(result.correct, expected.correct);
      assert.equal(result.incorrect, expected.incorrect);
      assert.equal(attempt.progress.studentSnapshot.name, expected.student.name);
    }
    const answerSaved = savedRoot.results.find(row => row.testId === ongoingTest.testId);
    assert.equal(answerSaved.questionDetail['+'][0].status, 'correct', 'La respuesta de A se calcula y conserva correctamente tras la detención de B.');

    // Oficializar y publicar los dos resultados, incluso el que terminó después de detener el otro folio.
    for (let index = 0; index < expectedResults.length; index += 1) {
      const { test } = expectedResults[index], attempt = savedRoot.attempts.find(row => row.testId === test.testId);
      for (const [action, endpoint, eventNumber] of [['officialize', 'official', index * 2 + 1], ['publish', 'ranking-publication', index * 2 + 2]]) {
        const response = await fetch(`${base}/api/maestro/tests/${test.testId}/attempts/${attempt.attemptId}/${endpoint}`, {
          method: 'POST', headers,
          body: JSON.stringify({ password: 'simultaneous-secret', action, eventId: `77777777-7777-4777-8777-${String(eventNumber).padStart(12, '0')}`, reason: `Fixture simultánea ${action}` }),
        });
        assert.equal(response.status, 200, `${action} debe aceptar el intento del folio ${test.folio}.`);
      }
    }
    const publishedRows = await (await fetch(`${base}/api/ranking`, { headers })).json();
    for (const { test, student } of expectedResults) {
      const rows = publishedRows.filter(row => row.testId === test.testId);
      assert.equal(rows.length, 1, `El ranking conserva una publicación para ${test.folio}.`);
      assert.equal(rows[0].accountPlayerId, student.id);
      assert.equal(rows[0].attemptId, savedRoot.attempts.find(row => row.testId === test.testId).attemptId);
      assert.equal(rows[0].testTitle, test.title);
    }
    const finalRoot = JSON.parse(fs.readFileSync(path.join(tempDir, 'pruebas.json'), 'utf8'));
    assert.equal(finalRoot.results.length, 2, 'Detener B no elimina su resultado ni el resultado posterior de A.');
    assert.equal((await (await fetch(`${base}/api/ranking`, { headers })).json()).filter(row => row.isExam).length, 2, 'Ambas publicaciones sobreviven a la detención de B.');
    console.log('OK: 2 pruebas activas; al detener B, A sigue, responde, persiste y ambas publicaciones conservan sus datos.');
  } finally {
    clients.forEach(client => client.close());
    if (child && !child.killed) { child.kill('SIGINT'); await wait(250); if (!child.killed) child.kill(); }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exit(1); });
