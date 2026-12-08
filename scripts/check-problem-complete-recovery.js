'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRoot, createTest, createAssignment } = require('../src/server/exams/testModel');
const { createTestService } = require('../src/server/exams/testService');
const { createStudentAttemptView } = require('../src/server/exams/studentAttemptProjection');

const ids = {
  test: 'b1111111-1111-4111-8111-111111111111',
  creator: 'b2222222-2222-4222-8222-222222222222',
  student: 'b3333333-3333-4333-8333-333333333333',
};
const config = {
  version: 1,
  modes: ['problems'],
  total: 1,
  problemConfig: { kind: 'complete', count: 1, answerMode: 'write', operations: ['+'] },
  modeTiming: { problems: { type: 'none', questionSeconds: 0, modeSeconds: 0 } },
};
const test = createTest({ testId: ids.test, creator: ids.creator, status: 'active', title: 'Completa · recuperación', configuration: config });
const root = createRoot();
root.tests.push(test);
root.assignments.push(createAssignment({ testId: ids.test, targetType: 'student', accountPlayerId: ids.student }));
const service = createTestService({ store: { load: () => root, save: () => {} } });
const attempt = service.createStudentAttempt({ testId: ids.test, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumna ficticia' } });
service.startStudentAttempt(attempt.attemptId, ids.student);
const question = attempt.progress.questions[0];
assert.equal(question.problemKind, 'complete');
assert.equal(question.questionMode, 'problems');

const recovery = {
  questionId: question.questionId,
  problemId: question.problemId,
  phase: 'solve',
  chosenOperation: question.op,
  selectedOperation: question.op,
  operationCorrect: true,
  cursor: 1,
  entryValue: '7',
  stepHadError: [false, true],
  problemElapsedMs: 4300,
  savedAt: Date.now(),
};
const examStartedAt = Date.parse(attempt.startedAt);
const saved = service.recordLiveExamProgress({
  testId: ids.test,
  accountPlayerId: ids.student,
  studentSnapshot: { name: 'Alumna ficticia' },
  message: {
    examStartedAt,
    qIndex: 0,
    currentQuestionMode: 'problems',
    problemRecovery: recovery,
    examQuestions: [],
  },
});
assert.deepEqual(saved.attempt.progress.problemRecovery, recovery, 'el servidor conserva la fase de resolución y la elección anterior');
const incorrectSelectionRecovery={...recovery,selectedOperation:question.op==='+'?'×':'+',operationCorrect:false};
const savedIncorrectSelection=service.recordLiveExamProgress({testId:ids.test,accountPlayerId:ids.student,studentSnapshot:{name:'Alumna ficticia'},message:{examStartedAt,qIndex:0,currentQuestionMode:'problems',problemRecovery:incorrectSelectionRecovery,examQuestions:[]}});
assert.deepEqual(savedIncorrectSelection.attempt.progress.problemRecovery,incorrectSelectionRecovery,'el servidor conserva una elección incorrecta mientras el alumno resuelve la operación correcta');

const wrongChoice = service.recordLiveExamProgress({
  testId: ids.test,
  accountPlayerId: ids.student,
  studentSnapshot: { name: 'Alumna ficticia' },
  message: { examStartedAt, qIndex: 0, currentQuestionMode: 'problems', problemRecovery: { ...recovery, chosenOperation: question.op === '+' ? '×' : '+' }, examQuestions: [] },
});
assert.equal(wrongChoice.attempt.progress.problemRecovery, null, 'el servidor rechaza una elección que no coincide con el problema');
const restoredServerState = service.recordLiveExamProgress({
  testId: ids.test,
  accountPlayerId: ids.student,
  studentSnapshot: { name: 'Alumna ficticia' },
  message: { examStartedAt, qIndex: 0, currentQuestionMode: 'problems', problemRecovery: recovery, examQuestions: [] },
}).attempt.progress.problemRecovery;
assert.deepEqual(restoredServerState, recovery);
service.recoverAfterRestart();
service.reconnectStudentAttempt({ testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student });
const view = createStudentAttemptView(attempt, test);
assert.deepEqual(view.progress.problemRecovery, recovery, 'el mismo estado se entrega al alumno después del reinicio');

const html = fs.readFileSync('math-attack.html', 'utf8');
assert(html.includes('problemRecovery:attempt.progress?.problemRecovery||null'), 'el alumno recibe el estado guardado en el intento del servidor');
assert(html.includes('problemRecovery:getExamProblemRecovery()'), 'el cliente envía la fase actual junto al progreso');
assert(html.includes('if(resumeProblemRecovery)restoreExamProblemRecovery(questions[qIndex],resumeProblemRecovery)'), 'initGame restaura la fase antes de dibujar la pregunta');
assert(html.includes('_examProblemRecoveryReadyForQuestionId===q.questionId&&problemSolveIndex===qIndex&&problemPhase===\'solve\''), 'loadProblemQuestion conserva la fase de resolución recuperada');
const helperStart = html.indexOf('function getExamProblemRecovery()');
const helperEnd = html.indexOf('function _saveExamCheckpoint()', helperStart);
assert(helperStart >= 0 && helperEnd > helperStart, 'los helpers del estado de recuperación existen');
const now = 90000;
const restoredReviews = [];
const fakeClassList = { add() {}, remove() {}, toggle() {} };
const fakeElements = {
  gameWrap: { classList: fakeClassList }, questionText: { textContent: '' }, tableInd: { textContent: '' },
  progressEl: { textContent: '' }, tableLbl: { textContent: '' }, feedbackEl: { textContent: '', className: '' },
  writeInput: { value: '', type: '', inputMode: '', placeholder: '', setAttribute() {}, removeAttribute() {}, disabled: false },
  verticalInlineInput: { value: '', disabled: false, focus() {} }, verticalNotebook: { scrollTop: 0 },
};
const client = {
  _examPlaythrough: true,
  questions: [question], qIndex: 0, problemPhase: 'solve', problemSolveIndex: 0,
  problemChosenOperation: question.op,
  problemSelectionResponse: question.op,
  problemSelectionCorrect: true,
  verticalOpState: { op: question.op, cursor: 1, steps: [{ hadError: false }, { hadError: true }] },
  verticalEntryValue: '7',
  problemElapsedById: { [question.problemId]: 1200 },
  problemStartedAtById: { [question.problemId]: now - 3100 },
  problemReviewItems: restoredReviews,
  problemSolvedIds: new Set(), problemRetryCount: 0, problemTargetCount: 1,
  workspaceProblemState: { kind: 'complete' }, ansMode: 'write',
  verticalStepLock: true, verticalStepFeedback: 'wrong', verticalSolvedFlash: { value: 1 },
  _examProblemRecoveryReadyForQuestionId: null,
  PROBLEM_OPERATION_LABELS: { [question.op]: 'Suma' },
  Date: { now: () => now },
  $: id => fakeElements[id],
  setTimeout(callback) { callback(); return 1; },
  syncAnswerModeUI() {}, renderVerticalNotebook() { fakeElements.verticalInlineInput.value = client.verticalEntryValue; }, startTimer() {},
  buildVerticalOpState: q => ({ op: q.op, steps: [{ expected: 3 }, { expected: 4 }], cursor: 0 }),
  recordProblemReview(q, stage, response, correct, expected) { restoredReviews.push({ id: q.problemId, stage, response, correct, expected }); },
};
const problemQuestionStart = html.indexOf('function loadProblemQuestion()');
const problemQuestionEnd = html.indexOf('let problemSolveIndex=-1;', problemQuestionStart);
assert(problemQuestionStart >= 0 && problemQuestionEnd > problemQuestionStart, 'la pantalla de Problemas Completa se puede volver a cargar');
client.isProblemKeywordSelect = () => false;
vm.runInNewContext(`${html.slice(helperStart, helperEnd)}${html.slice(problemQuestionStart, problemQuestionEnd)};this.snapshot=getExamProblemRecovery;this.restore=restoreExamProblemRecovery;this.load=loadProblemQuestion;`, client);
const snapshot = client.snapshot();
assert.equal(snapshot.chosenOperation, question.op);
assert.equal(snapshot.cursor, 1);
assert.equal(snapshot.entryValue, '7');
assert.equal(snapshot.problemElapsedMs, 4300);
client.problemPhase = 'operation'; client.problemSolveIndex = -1; client.problemChosenOperation = null;
client.verticalOpState = null; client.verticalEntryValue = '';
assert.equal(client.restore(question, snapshot), true);
assert.equal(client.problemPhase, 'solve');
assert.equal(client.problemChosenOperation, question.op, 'la respuesta de identificación queda reconocida como correcta');
assert.equal(client.problemSelectionCorrect,true);
assert.equal(client.verticalOpState.cursor, 1, 'continúa en el paso donde se quedó');
assert.equal(client.verticalOpState.steps[1].hadError, true);
assert.equal(client.verticalEntryValue, '7');
assert.equal(client.problemReviewItems[0].response, question.op, 'el resumen conserva la respuesta anterior de identificación');
const wrongSelectionRecovery={...recovery,selectedOperation:question.op==='+'?'×':'+',operationCorrect:false};
client.problemReviewItems.length=0;client.problemSolvedIds.clear();
client.problemPhase='operation';client.problemSolveIndex=-1;client.problemChosenOperation=null;client.problemSelectionResponse=null;client.problemSelectionCorrect=true;
assert.equal(client.restore(question,wrongSelectionRecovery),true,'la recuperación admite continuar después de una selección incorrecta');
assert.equal(client.problemChosenOperation,question.op,'la cuenta vertical recuperada conserva la operación que resuelve el problema');
assert.equal(client.problemSelectionResponse,wrongSelectionRecovery.selectedOperation);
assert.equal(client.problemSelectionCorrect,false);
assert.equal(client.problemReviewItems.at(-1).correct,false,'el historial mantiene incorrecta la selección inicial');
client.load();
assert.equal(fakeElements.tableInd.textContent, 'Resuelve el problema paso a paso', 'la pantalla vuelve directo a la fase de resolución');
assert.equal(fakeElements.verticalInlineInput.value, '7', 'la entrada parcial continúa donde se quedó');
assert.equal(client.verticalOpState.cursor, 1, 'la pantalla no reinicia los pasos verticales');
assert.equal(client.restore({ ...question, op: question.op === '+' ? '×' : '+' }, snapshot), false, 'no se aplica el estado a otro problema u operación');

console.log('OK: Problemas Completa recupera el mismo problema, la operación identificada y el paso vertical después de reiniciar.');
