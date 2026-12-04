'use strict';
// Verifica (solo Node, almacen en memoria) que el servidor es autoritativo sobre intentos y resultados:
// A1 puntaje/conteos, A5 reloj, M9, M10, M11, M13, M14. Nada toca datos reales.
const assert = require('assert');
const { createRoot } = require('../src/server/exams/testModel');
const { createTestService } = require('../src/server/exams/testService');

const creator = '11111111-1111-4111-8111-111111111111';
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let nowMs = Date.parse('2026-11-19T12:00:00.000Z');
const root = createRoot();
const service = createTestService({ store: { load: () => root, save: v => Object.assign(root, v) }, clock: () => nowMs });
let studentSeq = 100;

function setup(extra = {}) {
  const student = uuid(++studentSeq);
  const test = service.create({ creator, configuration: { version: 1, multiplier: 2, total: 10, ...extra,
    opsConfig: { mult: { tables: [2], qty: 10, ranges: [{ table: 2, from: 2, to: 4 }], repeat: true, manner: 'ordered' } } } });
  service.replaceAssignments(test.testId, [{ targetType: 'student', accountPlayerId: student }]);
  service.start(test.testId, 2, { force: true });
  return { testId: test.testId, student };
}
function begin(ctx) {
  const created = service.createStudentAttempt({ testId: ctx.testId, accountPlayerId: ctx.student, studentSnapshot: { name: 'Alumno', grade: '' } });
  return service.startStudentAttempt(created.attemptId, ctx.student);
}
const rows = (attempt, from, to, ok) => attempt.progress.questions.slice(from, to).map(q => ({ questionId: q.questionId, answer: ok ? q.answer : Number(q.answer) + 1000, status: ok ? 'correct' : 'wrong', elapsedMs: 1000 }));
const finalMessage = (extra = {}) => ({ total: 10, finished: true, ...extra });

// ---- A1: alumno tramposo (no respondio nada, manda contadores y score inflados) ----
{
  const ctx = setup(); const attempt = begin(ctx);
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: finalMessage({ correct: 10, wrong: 0, timeout: 0, score: 999999, durationMs: 1 }) });
  assert.strictEqual(out.result.correct, 0, 'A1: sin respuestas verificadas correct debe ser 0');
  assert.strictEqual(out.result.score, 0, 'A1: el score del cliente se ignora');
  assert.strictEqual(out.result.timeout, 10);
  assert.strictEqual(out.result.total, 10);
  assert.strictEqual(attempt.progress.correct, 0);
}
// ---- A1: alumno honesto: 7 correctas reales, 3 incorrectas ----
{
  const ctx = setup(); const attempt = begin(ctx);
  const examQuestions = [...rows(attempt, 0, 7, true), ...rows(attempt, 7, 10, false)];
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: finalMessage({ correct: 7, wrong: 3, score: 500, examQuestions }) });
  assert.strictEqual(out.result.correct, 7);
  assert.strictEqual(out.result.incorrect, 3);
  assert.strictEqual(out.result.timeout, 0);
  assert.strictEqual(out.result.score, 14, 'score del servidor = correctas x multiplicador (misma formula que el resto del sistema)');
  assert.strictEqual(out.attempt.status, 'finished');
}
// ---- A1: acotado y negativos ----
{
  const ctx = setup(); begin(ctx);
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: finalMessage({ correct: 15, wrong: -3, timeout: -9, score: -50 }) });
  assert(out.result.correct >= 0 && out.result.correct <= out.result.total && out.result.incorrect >= 0 && out.result.timeout >= 0 && out.result.score >= 0);
  assert.strictEqual(out.result.correct, 0);
  const ctx2 = setup(); const attempt2 = begin(ctx2);
  // Banderas del cliente no cuentan: una respuesta mala marcada como correct por el cliente sigue siendo incorrecta.
  const forged = attempt2.progress.questions.slice(0, 10).map(q => ({ questionId: q.questionId, answer: Number(q.answer) + 1, status: 'correct', corrected: true, correct: true }));
  const out2 = service.recordLiveExamResult({ testId: ctx2.testId, accountPlayerId: ctx2.student, message: finalMessage({ examQuestions: forged, correct: 10 }) });
  assert.strictEqual(out2.result.correct, 0); assert.strictEqual(out2.result.incorrect, 10);
}
// ---- A1: progreso en vivo no infla el puntaje ----
{
  const ctx = setup(); const attempt = begin(ctx);
  const progress = service.recordLiveExamProgress({ testId: ctx.testId, accountPlayerId: ctx.student, message: { examStartedAt: nowMs, score: 99999, correct: 9, examQuestions: rows(attempt, 0, 2, true) } });
  assert.strictEqual(progress.attempt.progress.correct, 2);
  assert.strictEqual(progress.attempt.progress.score, 4);
}
// ---- M13: resultado sin intento previo ----
{
  const ctx = setup();
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: { examStartedAt: nowMs, finished: true, total: 1, correct: 1, score: 100 } });
  assert.strictEqual(out.ignored, true); assert.strictEqual(out.reason, 'no_attempt');
  assert.strictEqual(root.results.filter(r => r.testId === ctx.testId).length, 0);
  assert.strictEqual(root.attempts.filter(a => a.testId === ctx.testId).length, 0);
}
// ---- A5: respuesta fuera de plazo global (descontando pausas) ----
{
  const ctx = setup({ enableTotalTime: true, totalTimeSeconds: 60 }); const attempt = begin(ctx);
  nowMs += 30000;
  service.recordLiveExamProgress({ testId: ctx.testId, accountPlayerId: ctx.student, message: { examStartedAt: nowMs, examQuestions: rows(attempt, 0, 3, true) } });
  nowMs += 120000; // 2.5 min de reloj del servidor: fuera de plazo (60 s + 10 s de tolerancia)
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: finalMessage({ examQuestions: rows(attempt, 3, 10, true) }) });
  assert.strictEqual(out.result.correct, 3, 'A5: lo recibido fuera de plazo cuenta como timeout');
  assert.strictEqual(out.result.timeout, 7);
  // Pausa del maestro: el tiempo en pausa no cuenta y la entrega a tiempo se acepta.
  const ctx2 = setup({ enableTotalTime: true, totalTimeSeconds: 60 }); const attempt2 = begin(ctx2);
  nowMs += 40000;
  const t2 = service.get(ctx2.testId);
  service.pause(ctx2.testId, t2.revision + 1);
  assert.strictEqual(attempt2.status, 'paused');
  nowMs += 3600000;
  const blocked = service.recordLiveExamResult({ testId: ctx2.testId, accountPlayerId: ctx2.student, message: finalMessage({ examQuestions: rows(attempt2, 0, 10, true) }) });
  assert.strictEqual(blocked.ignored, true); assert.strictEqual(blocked.reason, 'paused', 'M11: la pausa se informa de forma explicita');
  service.resume(ctx2.testId, service.get(ctx2.testId).revision + 1);
  nowMs += 15000; // 55 s activos en total: dentro de plazo
  const ok = service.recordLiveExamResult({ testId: ctx2.testId, accountPlayerId: ctx2.student, message: finalMessage({ examQuestions: rows(attempt2, 0, 10, true) }) });
  assert.strictEqual(ok.result.correct, 10, 'A5: la pausa no debe penalizar al alumno');
}
// ---- A5: plazo por pregunta en la API directa ----
{
  const ctx = setup({ enableTimePerQuestion: true, questionTimeSeconds: 10 }); const attempt = begin(ctx);
  const [q1, q2] = attempt.progress.questions;
  nowMs += 5000;
  assert.strictEqual(service.answerStudentQuestion({ testId: ctx.testId, attemptId: attempt.attemptId, accountPlayerId: ctx.student, questionId: q1.questionId, answer: q1.answer }).correct, true);
  nowMs += 60000;
  const late = service.answerStudentQuestion({ testId: ctx.testId, attemptId: attempt.attemptId, accountPlayerId: ctx.student, questionId: q2.questionId, answer: q2.answer });
  assert.strictEqual(late.correct, false); assert.strictEqual(late.timeout, true);
  assert.strictEqual(attempt.progress.correct, 1);
}
// ---- M10: entregar sin responder todo ----
{
  const ctx = setup(); const attempt = begin(ctx); const q = attempt.progress.questions[0];
  service.answerStudentQuestion({ testId: ctx.testId, attemptId: attempt.attemptId, accountPlayerId: ctx.student, questionId: q.questionId, answer: q.answer });
  const eventId = uuid(9001);
  const done = service.finishStudentAttempt({ testId: ctx.testId, attemptId: attempt.attemptId, accountPlayerId: ctx.student, eventId });
  assert.strictEqual(done.result.correct, 1); assert.strictEqual(done.result.incorrect, 0); assert.strictEqual(done.result.timeout, 9);
  assert.strictEqual(done.result.total, 10); assert.strictEqual(done.result.score, 2);
  const again = service.finishStudentAttempt({ testId: ctx.testId, attemptId: attempt.attemptId, accountPlayerId: ctx.student, eventId });
  assert.strictEqual(again.duplicate, true); assert.strictEqual(root.results.filter(r => r.attemptId === attempt.attemptId).length, 1);
  // ---- M9: allowedAttempts=1 ----
  const open = setup(); const first = service.createStudentAttempt({ testId: open.testId, accountPlayerId: open.student, studentSnapshot: {} });
  const second = service.createStudentAttempt({ testId: open.testId, accountPlayerId: open.student, studentSnapshot: {} });
  assert.strictEqual(second.attemptId, first.attemptId, 'M9: devuelve el intento abierto');
  service.startStudentAttempt(first.attemptId, open.student);
  assert.strictEqual(service.createStudentAttempt({ testId: open.testId, accountPlayerId: open.student, studentSnapshot: {} }).attemptId, first.attemptId);
  assert.strictEqual(root.attempts.filter(a => a.testId === open.testId).length, 1, 'M9: sin intentos huerfanos');
  service.finishStudentAttempt({ testId: open.testId, attemptId: first.attemptId, accountPlayerId: open.student });
  assert.throws(() => service.createStudentAttempt({ testId: open.testId, accountPlayerId: open.student, studentSnapshot: {} }), e => e.status === 409 && /se agotaron/.test(e.message));
  assert.strictEqual(root.attempts.filter(a => a.testId === open.testId).length, 1);
}
// ---- M11: intento desconectado del mismo alumno que ya volvio ----
{
  const ctx = setup(); const attempt = begin(ctx);
  service.disconnectStudentAttempt({ testId: ctx.testId, attemptId: attempt.attemptId, accountPlayerId: ctx.student });
  assert.strictEqual(attempt.status, 'disconnected');
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: finalMessage({ examQuestions: rows(attempt, 0, 10, true) }) });
  assert.strictEqual(out.attempt.status, 'finished'); assert.strictEqual(out.result.correct, 10);
  const closed = service.recordLiveExamProgress({ testId: ctx.testId, accountPlayerId: ctx.student, message: { examStartedAt: nowMs } });
  assert.strictEqual(closed.ignored, true); assert.strictEqual(closed.reason, 'closed');
}
// ---- M14: barrido de intentos huerfanos ----
{
  const over = setup(); const overAttempt = begin(over);
  service.finish(over.testId, service.get(over.testId).revision + 1);
  const stale = setup(); const staleAttempt = begin(stale);
  const fresh = setup(); const freshAttempt = begin(fresh);
  const paused = setup(); const pausedAttempt = begin(paused);
  service.pause(paused.testId, service.get(paused.testId).revision + 1);
  nowMs += 8 * 24 * 3600 * 1000;
  service.recordLiveExamProgress({ testId: fresh.testId, accountPlayerId: fresh.student, message: { examStartedAt: nowMs } }); // actividad reciente del alumno "fresh"
  const swept = service.sweepOrphanAttempts();
  assert(swept >= 2);
  assert.strictEqual(overAttempt.status, 'incomplete', 'prueba finalizada: intento cerrado');
  assert.strictEqual(staleAttempt.status, 'incomplete', 'intento vencido por mas de 7 dias');
  assert.strictEqual(freshAttempt.status, 'in_progress', 'actividad reciente se conserva');
  assert.strictEqual(pausedAttempt.status, 'paused', 'pausa del maestro se conserva');
  assert.strictEqual(service.sweepOrphanAttempts(), 0, 'idempotente');
}
// ---- A5 por respuesta: filas con answeredAt a tiempo no se pierden por un mensaje tardio ----
{
  const ctx = setup({ enableTotalTime: true, totalTimeSeconds: 60 }); const attempt = begin(ctx);
  const startedAt = nowMs; nowMs += 5000;
  service.recordLiveExamProgress({ testId: ctx.testId, accountPlayerId: ctx.student, message: { examStartedAt: nowMs } }); nowMs += 95000;
  const early = rows(attempt, 0, 8, true).map(r => ({ ...r, answeredAt: startedAt + 20000 }));
  const lateRows = rows(attempt, 8, 10, true).map(r => ({ ...r, answeredAt: nowMs - 1000 }));
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: finalMessage({ examQuestions: [...early, ...lateRows] }) });
  assert.strictEqual(out.result.correct, 8, 'las 8 a tiempo se conservan'); assert.strictEqual(out.result.timeout, 2, 'solo las tardias son timeout');
}
// ---- incomplete: unanswered separado de timeout ----
{
  const ctx = setup(); const attempt = begin(ctx);
  const out = service.recordLiveExamResult({ testId: ctx.testId, accountPlayerId: ctx.student, message: { total: 10, finished: false, examQuestions: [...rows(attempt, 0, 3, true), { questionId: attempt.progress.questions[3].questionId, status: 'timeout', elapsedMs: 5 }] } });
  assert.strictEqual(out.attempt.status, 'incomplete');
  assert.strictEqual(out.result.correct, 3); assert.strictEqual(out.result.timeout, 1); assert.strictEqual(out.result.unanswered, 6);
}
// ---- rollback profundo: si persist lanza, el intento mutado in situ se restaura ----
{
  const ctx = setup(); const attempt = begin(ctx);
  const realSave = service; void realSave;
  const failRoot = createRoot(); let fail = false;
  const svc = createTestService({ store: { load: () => failRoot, save: () => { if (fail) throw new Error('disco'); } }, clock: () => nowMs });
  const st = uuid(500), t = svc.create({ creator, configuration: { version: 1, multiplier: 2, total: 10, opsConfig: { mult: { tables: [2], qty: 10, ranges: [{ table: 2, from: 2, to: 4 }], repeat: true, manner: 'ordered' } } } });
  svc.replaceAssignments(t.testId, [{ targetType: 'student', accountPlayerId: st }]); svc.start(t.testId, 2, { force: true });
  const c = svc.createStudentAttempt({ testId: t.testId, accountPlayerId: st, studentSnapshot: { name: 'A', grade: '' } });
  const a = svc.startStudentAttempt(c.attemptId, st); const before = a.status;
  fail = true;
  assert.throws(() => svc.pause(t.testId, svc.get(t.testId).revision + 1), /disco/);
  fail = false;
  assert.strictEqual(a.status, before, 'el intento vuelve a su estado previo (misma referencia)');
  assert.strictEqual(svc.get(t.testId).status, 'active');
}
console.log('OK check-fix-attempts: A1 (tramposo y honesto), acotado/negativos, M13, A5 (global, pausa, por pregunta), M10, M9, M11 y M14.');
