'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  createRoot,
  createTest,
  createAssignment,
  createAttempt,
} = require('../src/server/exams/testModel');
const { createTestStore } = require('../src/server/exams/testStore');
const { createTestService } = require('../src/server/exams/testService');
const { createOfficialAttemptService } = require('../src/server/exams/officialAttemptService');

const ids = {
  test: '11111111-1111-4111-8111-111111111111',
  attempt: '22222222-2222-4222-8222-222222222222',
  student: '33333333-3333-4333-8333-333333333333',
  creator: '44444444-4444-4444-8444-444444444444',
};
const eventId = n => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-ranking-modes-'));

try {
  const store = createTestStore({ baseDir: dir });
  const root = createRoot();
  const modeTiming = { individual: { type: 'question', questionSeconds: 10, modeSeconds: 600 }, operations: { type: 'mode', questionSeconds: 20, modeSeconds: 240 }, problems: { type: 'none', questionSeconds: 30, modeSeconds: 900 } };
  const test = createTest({ testId: ids.test, title: 'Modos combinados sintéticos', creator: ids.creator, status: 'active' });
  test.folio = '9898';
  test.configurationSnapshot = { ...test.configuration, modes: ['individual', 'operations', 'problems'], answerMode: 'options', problemConfig: { kind: 'complete' }, modeTiming, enableTotalTime: true, totalTimeSeconds: 600 };
  root.tests.push(test);
  root.assignments.push(createAssignment({ testId: ids.test, targetType: 'student', accountPlayerId: ids.student }));

  const startedAt = Date.now() - 45000;
  const questions = [
    { questionId: 'individual-q1', questionMode: 'individual', answerMode: 'options', op: '+', a: 5, b: 1, answer: 6 },
    { questionId: 'operations-q1', questionMode: 'operations', answerMode: 'write', op: '\u00d7', a: 4, b: 2, answer: 8 },
    { questionId: 'problems-q1', questionMode: 'problems', answerMode: 'write', problemKind: 'complete', problem: 'Completa: 10 + 2', op: '+', a: 10, b: 2, answer: 12 },
    { questionId: 'problems-q2', questionMode: 'problems', answerMode: 'write', problemKind: 'complete', problem: 'Completa: 20 \u00f7 4', op: '\u00f7', a: 20, b: 4, answer: 5 },
  ];
  const answers = [
    { questionId: 'individual-q1', answer: 6, corrected: true, status: 'correct', elapsedMs: 4200 },
    { questionId: 'operations-q1', answer: 8, corrected: true, status: 'correct', elapsedMs: 7100 },
      { questionId: 'problems-q1', answer: { operation: '+', value: 11 }, corrected: false, status: 'wrong', elapsedMs: 12800 },
    { questionId: 'problems-q2', answer: null, corrected: false, timeout: true, status: 'timeout', elapsedMs: 30000 },
  ];
  const attempt = createAttempt({
    attemptId: ids.attempt,
    testId: ids.test,
    accountPlayerId: ids.student,
    status: 'in_progress',
    origin: 'live_exam',
    configurationSnapshot: test.configurationSnapshot,
    startedAt: new Date(startedAt).toISOString(),
    progress: {
      examStartedAt: startedAt,
      questions,
      answers,
      totalQuestions: 4,
      currentIndex: 4,
      score: 80,
      modeRemainingMs: { operations: 181000 },
    },
  });
  root.attempts.push(attempt);
  store.save(root);

  const testService = createTestService({ store });
  const studentSnapshot = {
    name: 'Alumna Ficticia',
    grade: '4°',
    groups: [{ groupId: '66666666-6666-4666-8666-666666666666', name: 'Grupo Temporal', grade: '4°', schoolYear: '2026-2027' }],
  };
  const questionDetail = {
    '+': [
      { questionId: 'individual-q1', operation: '+', mode: 'individual', answerMode: 'options', problemKind: null, table: null, a: 5, b: 1, dividend: null, question: '5 + 1', studentAnswer: 6, expectedAnswer: 6, status: 'correct', elapsedMs: 4200 },
      { questionId: 'problems-q1', operation: '+', mode: 'problems', answerMode: 'write', problemKind: 'complete', table: null, a: 10, b: 2, dividend: null, question: 'Completa: 10 + 2', studentAnswer: { operation: '+', value: 12 }, expectedAnswer: 12, status: 'wrong', elapsedMs: 12800 },
    ],
    '\u00d7': [
      { questionId: 'operations-q1', operation: '\u00d7', mode: 'operations', answerMode: 'write', problemKind: null, table: null, a: 4, b: 2, dividend: null, question: '4 \u00d7 2', studentAnswer: null, expectedAnswer: 8, status: 'correct', elapsedMs: 7100 },
    ],
    '\u00f7': [
      { questionId: 'problems-q2', operation: '\u00f7', mode: 'problems', answerMode: 'write', problemKind: 'complete', table: null, a: 20, b: 4, dividend: null, question: 'Completa: 20 \u00f7 4', studentAnswer: null, expectedAnswer: 5, status: 'timeout', elapsedMs: 30000 },
    ],
  };
  // El ranking debe contener el detalle reconstruido desde las preguntas y respuestas
  // validadas por el servidor, no el bloque questionDetail que manda el navegador.
  const verifiedQuestionDetail = {
    '+': [
      { questionId: 'individual-q1', operation: '+', mode: 'individual', activityMode: null, digitLevel: null, numberSense: false, problemKind: null, answerMode: 'options', table: null, a: 5, b: 1, dividend: null, question: '5 + 1', studentAnswer: 6, expectedAnswer: 6, status: 'correct', elapsedMs: 4200 },
      { questionId: 'problems-q1', operation: '+', mode: 'problems', activityMode: null, digitLevel: null, numberSense: false, problemKind: 'complete', answerMode: 'write', table: null, a: 10, b: 2, dividend: null, question: 'Completa: 10 + 2', studentAnswer: { operation: '+', value: 11 }, expectedAnswer: 12, status: 'wrong', elapsedMs: 12800 },
    ],
    '\u00d7': [
      { questionId: 'operations-q1', operation: '\u00d7', mode: 'operations', activityMode: null, digitLevel: null, numberSense: false, problemKind: null, answerMode: 'write', table: null, a: 4, b: 2, dividend: null, question: '4 \u00d7 2', studentAnswer: null, expectedAnswer: 8, status: 'correct', elapsedMs: 7100 },
    ],
    '\u00f7': [
      { questionId: 'problems-q2', operation: '\u00f7', mode: 'problems', activityMode: null, digitLevel: null, numberSense: false, problemKind: 'complete', answerMode: 'write', table: null, a: 20, b: 4, dividend: null, question: 'Completa: 20 \u00f7 4', studentAnswer: null, expectedAnswer: 5, status: 'timeout', elapsedMs: 30000 },
    ],
  };
  const stepDetail = { operations: [{ questionNumber: 2, stepNumber: 1, entered: '8', expected: '8', correct: true }] };
  const problemResults = [{ questionId: 'problems-q1', answerMode: 'write', problemKind: 'complete', operation: '+', studentAnswer: { operation: '+', value: 12 }, expectedAnswer: 12, correct: false }, { questionId: 'problems-q2', answerMode: 'write', problemKind: 'complete', operation: '\u00f7', studentAnswer: null, expectedAnswer: 5, timeout: true }];
  const stepErrors = [{ operation: '\u00d7', questionMode: 'operations', questionNumber: 2, stepNumber: 1, stepType: 'partial', entered: '7', expected: '8', placeLabel: 'unidades' }];

  const recorded = testService.recordLiveExamResult({
    testId: ids.test,
    accountPlayerId: ids.student,
    studentSnapshot,
    message: {
      examStartedAt: startedAt,
      finished: true,
      total: 4,
      correct: 2,
      wrong: 1,
      timeout: 1,
      score: 80,
      durationMs: 45000,
      modeRemainingMs: { operations: 170000 },
      questionDetail,
      stepDetail,
      problemResults,
      stepErrors,
    },
  });
  assert.equal(recorded.ignored, undefined, 'El resultado sintético debe aceptarse para el alumno asignado');
  assert.equal(recorded.attempt.status, 'finished');
  assert.equal(recorded.result.complete, true);
  assert.equal(recorded.result.duration, 45000);
  assert.equal(recorded.result.total, 4);
  assert.equal(recorded.result.correct + recorded.result.incorrect + recorded.result.timeout, 4);
  assert.deepEqual(recorded.result.questionDetail, verifiedQuestionDetail, 'el detalle se reconstruye con las respuestas guardadas y verificadas por el servidor');
  const retried = testService.recordLiveExamResult({ testId: ids.test, accountPlayerId: ids.student, studentSnapshot, message: { examStartedAt: startedAt, finished: true, total: 4, correct: 2, wrong: 1, timeout: 1, score: 80, durationMs: 45000, questionDetail, stepDetail, problemResults, stepErrors } });
  assert.equal(retried.duplicate, true, 'Repetir el cierre no debe duplicar el resultado');
  assert.equal(store.load().results.length, 1);

  // La aprobación administrativa solo se habilita después de detener la prueba.
  const stoppedRoot = store.load();
  const stoppedTest = stoppedRoot.tests.find(item => item.testId === ids.test);
  stoppedTest.status = 'finished';
  store.save(stoppedRoot);

  const persistedRoot = store.load();
  const officialService = createOfficialAttemptService({
    root: persistedRoot,
    loadRanking: () => JSON.parse(fs.readFileSync(path.join(dir, 'ranking.json'), 'utf8')),
    saveRanking: ranking => fs.writeFileSync(path.join(dir, 'ranking.json'), JSON.stringify(ranking), 'utf8'),
    persist: () => store.save(persistedRoot),
  });
  fs.writeFileSync(path.join(dir, 'ranking.json'), '[]', 'utf8');
  const officialized = officialService.officialize({ testId: ids.test, attemptId: ids.attempt, accountPlayerId: ids.student, actor: 'admin', eventId: eventId(1), reason: 'synthetic regression' });
  assert(officialized.officialAttempt.officialAttemptId);
  const published = officialService.publish({ testId: ids.test, attemptId: ids.attempt, actor: 'admin', eventId: eventId(2), reason: 'synthetic regression' });
  assert.equal(published.duplicate, false);
  const publishedAgain = officialService.publish({ testId: ids.test, attemptId: ids.attempt, actor: 'admin', eventId: eventId(2), reason: 'synthetic regression' });
  assert.equal(publishedAgain.duplicate, true, 'Retrying publication must not create a second row');
  const ranking = JSON.parse(fs.readFileSync(path.join(dir, 'ranking.json'), 'utf8'));
  assert.equal(ranking.length, 1);
  const row = ranking[0];
  assert.equal(row.name, 'Alumna Ficticia');
  assert.equal(row.grade, '4°');
  assert.equal(row.group, 'Grupo Temporal');
  assert.equal(row.groups[0].schoolYear, '2026-2027');
  assert.equal(row.total, 4);
  assert.equal(row.correct, 2);
  assert.equal(row.wrong, 1);
  assert.equal(row.timeout, 1);
  assert.deepEqual(row.modeTiming, modeTiming, 'los tres tipos y valores configurados llegan al ranking');
  assert.equal(row.globalTimeLimitSeconds, 600, 'el limite global de la prueba se publica en el ranking');
  assert.deepEqual(row.modeTimeRemainingMs, { operations: 170000 }, 'el ranking conserva el saldo actualizado enviado al cerrar el intento');
  const lostMetadata = [];
  const checkMetadata = (label, actual, expected) => {
    try { assert.deepEqual(actual, expected); }
    catch (_) { lostMetadata.push(label); }
  };
  checkMetadata('duración total', row.duration, 45000);
  checkMetadata('questionDetail con modo/respuestas/tiempos', row.questionDetail, verifiedQuestionDetail);
  checkMetadata('stepDetail', row.stepDetail, stepDetail);
  checkMetadata('problemResults', row.problemResults, problemResults);
  checkMetadata('stepErrors', row.stepErrors, stepErrors);

  const reloadedRoot = store.load();
  const reloadedOfficialService = createOfficialAttemptService({ root: reloadedRoot, loadRanking: () => ranking, persist: () => {} });
  assert.equal(reloadedOfficialService.getPublication({ testId: ids.test, attemptId: ids.attempt }).rankingPublicationId, row.rankingPublicationId);
  assert.deepEqual(lostMetadata, [], `La publicación perdió metadatos del intento: ${lostMetadata.join(', ')}`);
  if (process.env.MATH_ATTACK_RANKING_PUBLISHED_FIXTURE) {
    fs.writeFileSync(path.resolve(process.env.MATH_ATTACK_RANKING_PUBLISHED_FIXTURE), JSON.stringify([row], null, 2), 'utf8');
  }
  console.log('OK: resultado sintético completo viaja desde el registro del examen hasta ranking.json y conserva los tres modos.');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
