'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createTestStore } = require('../src/server/exams/testStore');
const { createTestService } = require('../src/server/exams/testService');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-live-link-'));
try {
  const store = createTestStore({ baseDir: dir });
  store.initialize();
  const service = createTestService({ store });
  const accountPlayerId = '22222222-2222-4222-8222-222222222222';
  const testId = service.create({ creator: '33333333-3333-4333-8333-333333333333', configuration: { total: 3 } }).testId; // el servicio genera el testId (M2)
  const resumedAccountId = '44444444-4444-4444-8444-444444444444';
  service.replaceAssignments(testId, [{ targetType: 'student', accountPlayerId: resumedAccountId }, { targetType: 'student', accountPlayerId }]);
  service.start(testId, 2);
  const resumedStartedAt = Date.now() - 5000;
  const created = service.createStudentAttempt({ testId, accountPlayerId: resumedAccountId, studentSnapshot: { name: 'Beto', grade: '6A' } });
  const progress = service.startStudentAttempt(created.attemptId, resumedAccountId, '6A', testId);
  const earlyFinish = service.recordLiveExamResult({ testId, accountPlayerId: resumedAccountId, studentSnapshot: { name: 'Beto', grade: '6A' }, message: { examStartedAt: resumedStartedAt, total: 1, correct: 1, wrong: 0, score: 10 } });
  assert.equal(earlyFinish.ignored, true);
  assert.equal(earlyFinish.premature, true);
  assert.equal(earlyFinish.expectedTotal, 3);
  assert.equal(progress.status, 'in_progress');
  assert.equal(store.load().results.length, 0);
  const resumedFinish = service.recordLiveExamResult({ testId, accountPlayerId: resumedAccountId, studentSnapshot: { name: 'Beto', grade: '6A' }, message: { examStartedAt: resumedStartedAt, total: 3, correct: 2, wrong: 1, score: 20 } });
  assert.equal(resumedFinish.attempt.attemptId, progress.attemptId);
  assert.equal(resumedFinish.attempt.status, 'finished');
  assert.equal(store.load().results.length, 1);
  const message = { examStartedAt: Date.now() - 12000, total: 3, correct: 2, wrong: 1, score: 20, durationMs: 12000 };
  // M13: el servidor exige un intento previo con preguntas generadas por el; sin el, el resultado se ignora.
  const anaAttempt = service.createStudentAttempt({ testId, accountPlayerId, studentSnapshot: { name: 'Ana', grade: '6A' } });
  service.startStudentAttempt(anaAttempt.attemptId, accountPlayerId, '6A', testId);
  // El progreso en vivo fija examStartedAt en el intento; el resultado final (y su reenvio idempotente) se localiza por ese valor.
  service.recordLiveExamProgress({ testId, accountPlayerId, studentSnapshot: { name: 'Ana', grade: '6A' }, message: { examStartedAt: message.examStartedAt, total: 3, current: 1, correct: 0, wrong: 0 } });
  const first = service.recordLiveExamResult({ testId, accountPlayerId, studentSnapshot: { name: 'Ana', grade: '6A' }, message });
  assert.equal(first.duplicate, false);
  assert.equal(first.attempt.attemptId, anaAttempt.attemptId); // el resultado se vincula al intento previo (su origin ya no es live_exam)
  assert.equal(first.attempt.status, 'finished');
  assert.equal(first.attempt.testId, testId);
  assert.equal(first.result.total, 3);
  assert.equal(service.listAttempts(testId).length, 2);
  const repeated = service.recordLiveExamResult({ testId, accountPlayerId, studentSnapshot: { name: 'Ana', grade: '6A' }, message });
  assert.equal(repeated.duplicate, true);
  assert.equal(service.listAttempts(testId).length, 2);
  console.log('OK enlace modo examen en vivo: testId, intento terminado, resultado e idempotencia.');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
