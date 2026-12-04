'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRoot, createTest, createAssignment } = require('../src/server/exams/testModel');
const { createTestService } = require('../src/server/exams/testService');
const { createTestSupervisionService } = require('../src/server/exams/testSupervisionService');
const {
  generateConfiguredQuestions,
  publicQuestion,
  answerQuestion,
  validateMathConfiguration,
  totalQuestionCount,
  MAX_QUESTIONS,
} = require('../src/server/exams/studentTestFlowService');
const { validateTestConfiguration } = require('../src/server/exams/testValidation');
const { createStudentAttemptView } = require('../src/server/exams/studentAttemptProjection');

const individual = { op: 'mult', tables: [2], total: 2, order: 'ordered' };
const operationsModeConfig = {
  enabledOperations: ['add'],
  opsConfig: { add: { qty: 2, digits: 1, simpleDigits: true, carryMode: 'both' } },
  order: 'ordered',
  repeat: false,
};
const problemConfig = { kind: 'complete', count: 2, answerMode: 'options', operations: ['+', '\u00d7'] };
const maestroConfigSource = fs.readFileSync(require.resolve('../src/client/maestro/react-app/src/components/TestsCenterTab.tsx'), 'utf8');
const maestroModeEditorSource = fs.readFileSync(require.resolve('../src/client/maestro/react-app/src/components/TestModesEditor.tsx'), 'utf8');
const maestroMathConfiguratorSource = fs.readFileSync(require.resolve('../src/client/maestro/react-app/src/components/MathTestConfigurator.tsx'), 'utf8');
const gameSource = fs.readFileSync('math-attack.html', 'utf8');
const timingHelperStart = gameSource.indexOf('function examTimingForQuestion(');
const timingHelperEnd = gameSource.indexOf('function startTimer()', timingHelperStart);
assert(timingHelperStart >= 0 && timingHelperEnd > timingHelperStart, 'El juego debe elegir el temporizador segÃºn el modo de la pregunta actual.');
const timingSandbox = { _pendingExamConfig: { modeTiming: { individual: { type: 'question', questionSeconds: 10, modeSeconds: 600 }, operations: { type: 'mode', questionSeconds: 20, modeSeconds: 240 }, problems: { type: 'none', questionSeconds: 30, modeSeconds: 900 } } }, examQuestionMode: 'individual' };
vm.runInNewContext(`${gameSource.slice(timingHelperStart, timingHelperEnd)};this.pick=examQuestionTimeLimit;this.modeLimit=examModeTimeLimit;`, timingSandbox);
assert.equal(timingSandbox.pick({ questionMode: 'individual' }), 10);
assert.equal(timingSandbox.pick({ questionMode: 'operations' }), 0, 'El reloj global de Operaciones no reinicia por pregunta.');
assert.equal(timingSandbox.modeLimit({ questionMode: 'operations' }), 240, 'Operaciones usa cuatro minutos globales.');
assert.equal(timingSandbox.pick({ questionMode: 'problems' }), 0, 'Problemas sin tiempo no impone lÃ­mite por pregunta.');
assert.equal(timingSandbox.modeLimit({ questionMode: 'problems' }), 0, 'Problemas sin tiempo tampoco tiene reloj global.');
const legacyTimingSandbox = { _pendingExamConfig: { enableTimePerQuestion: true, questionTimeSeconds: 12, totalTimeSeconds: 600 }, examQuestionMode: 'individual' };
vm.runInNewContext(`${gameSource.slice(timingHelperStart, timingHelperEnd)};this.pick=examQuestionTimeLimit;this.modeLimit=examModeTimeLimit;`, legacyTimingSandbox);
assert.equal(legacyTimingSandbox.pick({ questionMode: 'individual' }), 12, 'las configuraciones anteriores conservan su tiempo por pregunta');
assert.equal(legacyTimingSandbox.modeLimit({ questionMode: 'individual' }), 0, 'el tiempo global antiguo de la prueba no se interpreta como un tiempo global por modo');
const noTimerScriptEnd = gameSource.indexOf('function tickTimer()', timingHelperEnd);
const noTimerNow = 50000;
const hiddenTimerShell = { classList: { add() {}, remove() {} } };
const noTimerElements = { timerTrack: { closest: () => hiddenTimerShell, classList: { add() {}, remove() {} }, style: {} }, timerLbl: { textContent: '' } };
const noTimerSandbox = { _pendingExamConfig: { modeTiming: { problems: { type: 'none', questionSeconds: 30, modeSeconds: 600 } } }, _examPlaythrough: true, _examGlobalDeadline: 0, _examRecoveredQuestionElapsed: 1250, _examRecoveredTimeLeft: 0, _examModeTickAt: 0, timerIv: null, questions: [{ questionMode: 'problems', problemKind: 'complete' }], qIndex: 0, examQuestionMode: 'problems', gameType: 'timed', timeLimit: 30, timeLeft: 30, powerState: { panicActive: false, extraTimeActive: false }, Date: { now: () => noTimerNow }, clearInterval() {}, setInterval() { throw new Error('El modo sin tiempo no debe crear un intervalo.'); }, $: id => noTimerElements[id] };
vm.runInNewContext(`${gameSource.slice(timingHelperStart, timingHelperEnd)}${gameSource.slice(gameSource.indexOf('function startTimer()', timingHelperEnd), noTimerScriptEnd)};this.start=startTimer;`, noTimerSandbox);
noTimerSandbox.start();
assert.equal(noTimerSandbox.questionStartedAt, noTimerNow - 1250, 'Problemas sin tiempo inicia la mediciÃ³n de duraciÃ³n de respuesta y conserva el tiempo acumulado de Completa.');
assert.equal(noTimerNow - noTimerSandbox.questionStartedAt, 1250, 'el tiempo de respuesta de la fase Completa se mantiene finito para el detalle del ranking.');
assert.equal(noTimerSandbox._examRecoveredQuestionElapsed, 0, 'la fase de resoluciÃ³n consume el tiempo acumulado de la fase de identificaciÃ³n una sola vez.');
assert.equal(noTimerSandbox._examRecoveredTimeLeft, null, 'el modo sin tiempo limpia un saldo recuperado obsoleto.');
assert(maestroModeEditorSource.includes('Tiempo global del modo') && maestroModeEditorSource.includes('Sin tiempo') && maestroModeEditorSource.includes('Tiempo por pregunta'), 'La interfaz debe ofrecer las tres polÃ­ticas de tiempo para cada modo.');
assert(maestroMathConfiguratorSource.includes("scope==='individual'&&enabled.length>0&&<fieldset") && maestroMathConfiguratorSource.includes('data-individual-answer-mode') && maestroMathConfiguratorSource.includes('data-answer-mode'), 'Answer mode selector belongs to C\u00e1lculo Mental only when arithmetic operations are active.');
assert(maestroMathConfiguratorSource.includes('Forma de respuesta para las operaciones'), 'The answer mode label clarifies that it applies to arithmetic operations.');
assert(maestroMathConfiguratorSource.includes('Permitir repetir operaciones aritm') && maestroConfigSource.includes('Escritura/Lectura') && maestroConfigSource.includes('sin repetici'), 'Repetition is explicitly scoped to arithmetic and excludes number sense.');
assert(maestroMathConfiguratorSource.includes('Mezclar preguntas puede intercalar los modos') && maestroMathConfiguratorSource.includes('Por bloques de modo y'), 'Ordering explains its effect across C\u00e1lculo Mental and number sense.');
assert(maestroModeEditorSource.includes('data-number-sense-timing={activity}') && maestroModeEditorSource.includes('Avanzado: tiempo de esta actividad'), 'Writing and Reading timers remain independent inside a collapsed advanced section.');
assert(maestroModeEditorSource.includes('disabled={disabled||activities.length===0}') && maestroModeEditorSource.includes('cinco preguntas de 1 cifra'), 'Voice is enabled only for Writing or Reading and the five-question default is documented.');
assert(!maestroConfigSource.includes('Forma de respuesta<select') && !maestroConfigSource.includes("draft.answerMode==='write'?'respuesta escrita'"), 'Application must not expose a global answer mode.');
assert(maestroModeEditorSource.includes("problem.kind !== 'complete'") && maestroModeEditorSource.includes('data-problem-answer'), 'Problems keeps its own answer mode except for Complete.');
assert(maestroModeEditorSource.includes('data-complete-wrong-operation-behavior') && maestroModeEditorSource.includes("patchProblem({wrongOperationBehavior:value})"), 'Completa offers an explicit choice after a wrong operation.');
assert(maestroConfigSource.includes("wrongOperationBehavior:c.problemConfig?.wrongOperationBehavior==='skip'?'skip':'continue'"), 'The selected Complete behavior survives reopening a saved test.');
const timerScriptStart = gameSource.indexOf('function tickTimer()');
const timerScriptEnd = gameSource.indexOf('function updateTimerBar()', timerScriptStart);
let fakeNow = 1000;
const modeClock = { _pendingExamConfig: { modeTiming: { operations: { type: 'mode', modeSeconds: 240 } } }, _examPlaythrough: true, _examGlobalDeadline: 0, _examModeTickAt: 0, _examModeRemainingMs: { operations: 240000 }, questions: [{ questionMode: 'operations' }, { questionMode: 'problems' }], qIndex: 0, examQuestionMode: 'operations', timeLimit: 240, timeLeft: 240, gameType: 'timed', timerIv: 1, answered: false, paused: false, Date: { now: () => fakeNow }, Math, clearInterval: () => {}, updateTimerBar: () => {}, handleTimeout: () => { modeClock.timedOut = (modeClock.timedOut || 0) + 1; } };
vm.runInNewContext(`${gameSource.slice(timingHelperStart, timingHelperEnd)}${gameSource.slice(timerScriptStart, timerScriptEnd)};this.tick=tickTimer;`, modeClock);
modeClock._examModeTickAt = fakeNow;fakeNow += 1000;modeClock.tick();assert.equal(modeClock._examModeRemainingMs.operations, 239000);
modeClock.qIndex = 1;modeClock._examModeTickAt = fakeNow;fakeNow += 5000; // Problemas no tiene temporizador y no ejecuta tickTimer.
modeClock.qIndex = 0;modeClock._examModeTickAt = fakeNow;fakeNow += 1000;modeClock.tick();assert.equal(modeClock._examModeRemainingMs.operations, 238000, 'el reloj global de Operaciones se pausa en los otros modos');
modeClock._examModeRemainingMs.operations = 50;modeClock.timeLeft = 0.05;modeClock._examModeTickAt = fakeNow;fakeNow += 100;modeClock.tick();assert.equal(modeClock._examModeRemainingMs.operations, 0, 'el saldo del modo llega a cero sin recargarse');
modeClock.questions.push({ questionMode: 'operations' });modeClock.qIndex = 2;modeClock.answered = false;modeClock._examModeTickAt = fakeNow;fakeNow += 100;modeClock.tick();assert.equal(modeClock._examModeRemainingMs.operations, 0, 'el saldo agotado sigue en cero al avanzar a otra pregunta del mismo modo');assert.equal(modeClock.timedOut, 2, 'una pregunta posterior no recupera tiempo cuando el reloj del modo ya se agotÃ³');
assert(gameSource.includes('examQuestionTimeLimit(questions[qIndex])'), 'El reloj debe recalcular el lÃ­mite en cada cambio de pregunta y al recuperar el intento.');
assert(maestroModeEditorSource.includes('Modo C\u00e1lculo Mental'), 'La configuraciÃ³n debe llamar C\u00e1lculo Mental al modo individual interno.');
assert(maestroModeEditorSource.includes('C\u00e1lculo Mental, Operaciones y Problemas'), 'El orden mostrado de modos debe usar sus nombres visibles actuales.');
assert(maestroConfigSource.includes('C\u00e1lculo Mental:') && maestroConfigSource.includes("modes.map(testModeName)"), 'Los resÃºmenes de configuraciÃ³n deben mostrar C\u00e1lculo Mental.');
assert(gameSource.includes("individual:'C\u00e1lculo Mental'"), 'El resumen generado para el alumno debe usar C\u00e1lculo Mental.');
assert(gameSource.includes("examQuestionMode==='individual'?'C\u00e1lculo Mental'"), 'La pantalla de juego debe identificar como C\u00e1lculo Mental las preguntas de ese modo dentro de una prueba.');
assert(gameSource.includes('<span>Modo C\u00e1lculo Mental</span>') && gameSource.includes('data-mode="solo"'), 'La etiqueta cambia sin cambiar el identificador solo.');
assert(gameSource.includes("mode==='solo'?'Modo C\u00e1lculo Mental listo'"), 'El estado del modo solo debe mostrar C\u00e1lculo Mental.');
for (const [file, text] of [
  ['../src/client/ranking-ui/src/components/FilterBar.tsx', 'C\u00e1lculo Mental'],
  ['../src/client/ranking-ui/src/components/TabsNav.tsx', "label: 'C\u00e1lculo Mental'"],
  ['../src/client/ranking-ui/src/components/views/GraficasView.tsx', 'C\u00e1lculo Mental'],
  ['../src/client/ranking-ui/src/components/StudentModal.tsx', 'C\u00e1lculo Mental'],
]) assert(fs.readFileSync(require.resolve(file), 'utf8').includes(text), `${file} debe mostrar el nombre C\u00e1lculo Mental.`);
const validProblemOperations = `['+','${String.fromCharCode(0x2212)}','${String.fromCharCode(0x00d7)}','${String.fromCharCode(0x00f7)}']`;
assert.equal(maestroConfigSource.split(validProblemOperations).length - 1, 2, 'La validaciÃ³n y los valores iniciales de Problemas deben usar sÃ­mbolos de operaciÃ³n vÃ¡lidos.');
const combined = {
  modes: ['individual', 'operations', 'problems'],
  ...individual,
  operationsModeConfig,
  problemConfig,
  modeTiming: {
    individual: { type: 'question', questionSeconds: 10, modeSeconds: 600 },
    operations: { type: 'mode', questionSeconds: 20, modeSeconds: 240 },
    problems: { type: 'none', questionSeconds: 30, modeSeconds: 900 },
  },
  order: 'ordered',
};

assert.equal(totalQuestionCount(combined), 6);
assert.equal(validateMathConfiguration(combined), true);
assert.throws(() => validateMathConfiguration({ ...combined, problemConfig: { ...problemConfig, wrongOperationBehavior: 'invalid' } }), /comportamiento inv/i);
assert.equal(validateTestConfiguration({ version: 1, ...combined }), true);
assert.throws(() => validateTestConfiguration({ version: 1, ...combined, modeTiming: { ...combined.modeTiming, operations: { type: 'mode', questionSeconds: 20, modeSeconds: 0 } } }), /modeTiming\.operations\.modeSeconds/);
assert.throws(() => validateTestConfiguration({ version: 1, ...combined, modeTiming: { ...combined.modeTiming, individual: { type: 'question', questionSeconds: 3601, modeSeconds: 600 } } }), /modeTiming\.individual\.questionSeconds/);
assert.throws(() => validateTestConfiguration({ version: 1, ...combined, modeTiming: { unknown: { type: 'none', questionSeconds: 0, modeSeconds: 0 } } }), /modeTiming\.unknown/);
let seed = 0x6d2b79f5;
const random = () => { seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0; seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed); return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296; };
const generated = generateConfiguredQuestions(combined, random);
assert.equal(generated.length, 6);
assert.equal(generated.filter(question => question.questionMode === 'individual').length, 2);
assert.equal(generated.filter(question => question.questionMode === 'operations').length, 2);
assert.equal(generated.filter(question => question.questionMode === 'problems').length, 2);
assert(generated.slice(0, 2).every(question => question.op === '\u00d7'));
assert(generated.slice(2, 4).every(question => question.op === '+'));

for (const question of generated.filter(item => item.questionMode !== 'problems')) {
  assert.equal(answerQuestion(question, question.answer), true);
  assert.equal(publicQuestion(question).questionMode, question.questionMode);
}
for (const question of generated.filter(item => item.questionMode === 'problems')) {
  assert.equal(answerQuestion(question, { operation: question.op, value: question.answer }), true);
  assert.equal(answerQuestion(question, { operation: '+', value: question.answer }), question.op === '+');
  const exposed = publicQuestion(question);
  assert.equal(exposed.problemId, question.problemId);
  assert.equal(exposed.problemKind, 'complete');
  assert.equal(exposed.text, question.problem);
}
const completeSubtraction = { questionMode: 'problems', problemKind: 'complete', op: '\u2212', answer: 5 };
assert.equal(answerQuestion(completeSubtraction, { operation: '\u2212', value: 5 }), true);
assert.equal(answerQuestion(completeSubtraction, { operation: '+', value: 5 }), false, 'una operaciÃ³n elegida mal sigue siendo incorrecta aunque se resuelva bien la cuenta vertical');

const reviewStart = gameSource.indexOf('function mergeExamResumeAnswers(');
const reviewEnd = gameSource.indexOf('function buildProblemResultSummary()', reviewStart);
assert(reviewStart >= 0 && reviewEnd > reviewStart, 'La restauraciÃ³n del resumen de Problemas debe estar disponible.');
const restoredReview = [];
const restoredSolved = new Set();
const reviewSandbox = {
  problemReviewItems: restoredReview,
  problemSolvedIds: restoredSolved,
  workspaceProblemState: { kind: 'complete' },
  problemExpectedKeywordsText: question => Array.isArray(question?.keywords) ? question.keywords.filter(Boolean).join(' / ') : '',
  PROBLEM_OPERATION_LABELS: { '+': 'Suma', '\u00d7': 'MultiplicaciÃ³n' },
  recordProblemReview: null,
  problemOperationMatches: (value, op) => value === op,
};
reviewSandbox.recordProblemReview = (question, stage, response, correct, expected) => reviewSandbox.problemReviewItems.push({ id: question.problemId, stage, response: String(response ?? ''), correct: !!correct, expected: String(expected ?? '') });
vm.runInNewContext(`${gameSource.slice(reviewStart, reviewEnd)}
this.merge = mergeExamResumeAnswers;
this.restore = restoreExamProblemReview;`, reviewSandbox);
const mergedRecoveryAnswers = reviewSandbox.merge(
  [{ questionId: 'q-server', answer: 'new', corrected: true }],
  [{ questionId: 'q-server', answer: 'stale', corrected: false }, { questionId: 'q-local', answer: 8, corrected: true }, { questionId: 'q-other-attempt', answer: 2 }],
  [{ questionId: 'q-server' }, { questionId: 'q-local' }],
);
assert.deepEqual(Array.from(mergedRecoveryAnswers, answer => answer.questionId).sort(), ['q-local', 'q-server']);
assert.equal(mergedRecoveryAnswers.find(answer => answer.questionId === 'q-server').answer, 'new');
assert.equal(mergedRecoveryAnswers.find(answer => answer.questionId === 'q-local').answer, 8);
reviewSandbox.restore([
  { questionMode: 'problems', questionId: 'k1', problemId: 'p-keyword', problemKind: 'keywords', keywords: ['sumar'], op: '+' },
  { questionMode: 'problems', questionId: 'o1', problemId: 'p-operation', problemKind: 'operation', op: '+' },
  { questionMode: 'problems', questionId: 'c1', problemId: 'p-complete', problemKind: 'complete', op: '\u00d7', answer: 12 },
  { questionMode: 'problems', questionId: 'c2', problemId: 'p-operation-only', problemKind: 'complete', op: '\u00d7', answer: 12 },
], [
  { questionId: 'k1', answer: 'sumar', corrected: true },
  { questionId: 'o1', answer: '+', corrected: true },
  { questionId: 'c1', answer: { operation: '\u00d7', value: 12 }, corrected: true },
  { questionId: 'c2', answer: { operation: '\u00d7', value: null }, corrected: true },
]);
assert.deepEqual([...reviewSandbox.problemSolvedIds].sort(), ['p-complete', 'p-keyword', 'p-operation']);
assert(reviewSandbox.problemReviewItems.some(item => item.id === 'p-complete' && item.stage === 'solve' && item.correct));
assert(!reviewSandbox.problemReviewItems.some(item => item.id === 'p-operation-only' && item.stage === 'solve'));

const keywords = generateConfiguredQuestions({ modes: ['problems'], problemConfig: { ...problemConfig, kind: 'keywords', count: 1 } })[0];
assert.equal(answerQuestion(keywords, keywords.keywords[0]), true);
const operation = generateConfiguredQuestions({ modes: ['problems'], problemConfig: { ...problemConfig, kind: 'operation', count: 1 } })[0];
assert.equal(answerQuestion(operation, operation.op), true);

const ids = {
  test: '11111111-1111-4111-8111-111111111111',
  creator: '66666666-6666-4666-8666-666666666666',
  student: '22222222-2222-4222-8222-222222222222',
  event: '33333333-3333-4333-8333-333333333333',
};
const root = createRoot();
root.tests.push(createTest({ testId: ids.test, creator: ids.creator, status: 'active', title: 'Modos combinados', configuration: {
  version: 1,
  multiplier: 1,
  total: 1,
  modes: ['problems'],
  problemConfig: { ...problemConfig, count: 1, wrongOperationBehavior: 'skip' },
} }));
root.assignments.push(createAssignment({ testId: ids.test, targetType: 'student', accountPlayerId: ids.student }));
const service = createTestService({ store: { load: () => root, save: () => {} } });
assert.equal(service.examProjection(ids.test).problemConfig.wrongOperationBehavior, 'skip', 'la prueba activa entrega la regla de Completa al juego del alumno.');
const attempt = service.createStudentAttempt({ testId: ids.test, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' } });
assert.equal(attempt.configurationSnapshot.problemConfig.wrongOperationBehavior, 'skip', 'la polÃ­tica de Completa queda guardada en el snapshot del intento.');
service.startStudentAttempt(attempt.attemptId, ids.student);
const problemQuestion = attempt.progress.questions[0];
const completeAnswer = { operation: problemQuestion.op, value: problemQuestion.answer };
assert.equal(service.answerStudentQuestion({ testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student, questionId: problemQuestion.questionId, answer: completeAnswer, eventId: ids.event }).correct, true);
assert.equal(service.answerStudentQuestion({ testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student, questionId: problemQuestion.questionId, answer: { ...completeAnswer }, eventId: ids.event }).duplicate, true);
assert.throws(() => service.answerStudentQuestion({ testId: ids.test, attemptId: attempt.attemptId, accountPlayerId: ids.student, questionId: problemQuestion.questionId, answer: { operation: problemQuestion.op === '+' ? '\u00d7' : '+', value: problemQuestion.answer }, eventId: ids.event }), /eventId contradictorio/);

const combinedTestId = '44444444-4444-4444-8444-444444444444';
root.tests.push(createTest({ testId: combinedTestId, creator: ids.creator, status: 'active', title: 'Todos los modos', configuration: { version: 1, ...combined } }));
root.assignments.push(createAssignment({ testId: combinedTestId, targetType: 'student', accountPlayerId: ids.student }));
assert.deepEqual(service.examProjection(combinedTestId).modeTiming, combined.modeTiming, 'el aviso del servidor transporta los tres temporizadores');
const combinedAttempt = service.createStudentAttempt({ testId: combinedTestId, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' } });
assert.deepEqual(combinedAttempt.configurationSnapshot.modeTiming, combined.modeTiming, 'el snapshot de cada intento conserva los temporizadores');
service.startStudentAttempt(combinedAttempt.attemptId, ids.student);
const supervision = createTestSupervisionService({ root });
assert.equal(supervision.getTestAttempt(combinedTestId, combinedAttempt.attemptId).currentQuestionMode, 'individual');
const combinedQuestions = combinedAttempt.progress.questions;
assert.equal(combinedQuestions.length, 6);
assert.deepEqual(combinedQuestions.map(question => question.questionMode), ['individual', 'individual', 'operations', 'operations', 'problems', 'problems']);
combinedQuestions.forEach((question, index) => {
  const answer = question.questionMode !== 'problems'
    ? question.answer
    : question.problemKind === 'complete'
      ? { operation: question.op, value: question.answer }
      : question.problemKind === 'operation' ? question.op : question.keywords[0];
  const result = service.answerStudentQuestion({ testId: combinedTestId, attemptId: combinedAttempt.attemptId, accountPlayerId: ids.student, questionId: question.questionId, answer, eventId: `55555555-5555-4555-8555-${String(index + 1).padStart(12, '0')}` });
  assert.equal(result.correct, true, `La respuesta del modo ${question.questionMode} debe calificarse correctamente.`);
});
assert.equal(supervision.getTestAttempt(combinedTestId, combinedAttempt.attemptId).currentQuestionMode, 'problems', 'supervision identifica el modo de la pregunta actual');
assert.equal(combinedAttempt.progress.answers.length, 6);
const combinedFinished = service.finishStudentAttempt({
  testId: combinedTestId,
  attemptId: combinedAttempt.attemptId,
  accountPlayerId: ids.student,
  eventId: '77777777-7777-4777-8777-777777777777',
});
assert.equal(combinedFinished.result.complete, true);
assert.equal(combinedFinished.result.total, 6, 'el resultado conserva las preguntas de los tres modos');
assert.equal(combinedFinished.result.correct, 6, 'el resultado suma las respuestas correctas de los tres modos');
const combinedClosed = service.close(combinedTestId, service.get(combinedTestId).revision + 1);
assert.equal(combinedClosed.status, 'closed', 'la prueba combinada se puede cerrar despuÃ©s de terminar el intento');
assert.equal(service.studentCanAccess(combinedTestId, ids.student), false, 'el alumno no puede abrir un nuevo intento tras cerrar la prueba');

const timerTestId = '88888888-8888-4888-8888-888888888888';
const timerTest = createTest({ testId: timerTestId, creator: ids.creator, status: 'active', title: 'Reloj global por modo', configuration: { version: 1, ...combined } });
root.tests.push(timerTest);
root.assignments.push(createAssignment({ testId: timerTestId, targetType: 'student', accountPlayerId: ids.student }));
const timerAttempt = service.createStudentAttempt({ testId: timerTestId, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' } });
service.startStudentAttempt(timerAttempt.attemptId, ids.student);
const timerExamStartedAt = Date.now();
service.recordLiveExamProgress({ testId: timerTestId, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' }, message: { examStartedAt: timerExamStartedAt, qIndex: 2, currentQuestionMode: 'operations', modeRemainingMs: { operations: 240000 }, examQuestions: [] } });
assert.equal(timerAttempt.progress.modeRemainingMs.operations, 240000, 'el servidor persiste el reloj global del modo');
service.recordLiveExamProgress({ testId: timerTestId, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' }, message: { examStartedAt: timerExamStartedAt, qIndex: 2, currentQuestionMode: 'operations', modeRemainingMs: { operations: 180000 }, examQuestions: [] } });
assert.equal(timerAttempt.progress.modeRemainingMs.operations, 180000, 'el saldo del modo puede disminuir con el tiempo activo');
service.recordLiveExamProgress({ testId: timerTestId, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' }, message: { examStartedAt: timerExamStartedAt, qIndex: 2, currentQuestionMode: 'operations', modeRemainingMs: { operations: 220000 }, examQuestions: [] } });
assert.equal(timerAttempt.progress.modeRemainingMs.operations, 180000, 'una actualizaciÃ³n atrasada no repone tiempo consumido');
const timerProjection = createStudentAttemptView(timerAttempt, timerTest, () => Date.parse(timerAttempt.progress.timeSavedAt) + 5000);
assert.equal(timerProjection.progress.modeRemainingMs.operations, 175000, 'la proyecciÃ³n descuenta solo el tiempo activo del modo actual');
assert.equal(timerProjection.progress.modeRemainingMs.individual, undefined, 'el temporizador por pregunta no crea un reloj global ficticio');
service.recordLiveExamProgress({ testId: timerTestId, accountPlayerId: ids.student, studentSnapshot: { name: 'Alumno ficticio' }, message: { examStartedAt: timerExamStartedAt, qIndex: 2, currentQuestionMode: 'operations', modeRemainingMs: { operations: 0 }, examQuestions: [] } });
assert.equal(timerAttempt.progress.modeRemainingMs.operations, 0, 'el servidor persiste que el reloj global del modo ya se agotÃ³');
assert.equal(createStudentAttemptView(timerAttempt, timerTest, () => Date.parse(timerAttempt.progress.timeSavedAt) + 5000).progress.modeRemainingMs.operations, 0, 'la recuperaciÃ³n no repone el reloj agotado');

assert.throws(() => validateMathConfiguration({ modes: [], ...individual }), /al menos un modo/i);
assert.throws(() => validateMathConfiguration({ modes: ['operations'], operationsModeConfig: {} }), /operaci/i);
assert.throws(() => validateMathConfiguration({ modes: ['operations'], operationsModeConfig: { enabledOperations: [], opsConfig: {} } }), /operaci/i);
assert.throws(() => validateMathConfiguration({ ...combined, problemConfig: { ...problemConfig, count: 0 } }), /cantidad/i);
assert.throws(() => validateMathConfiguration({ ...combined, problemConfig: { ...problemConfig, operations: [] } }), /operaciones/i);

const atLimit = {
  modes: ['individual', 'operations', 'problems'],
  ...individual,
  total: 80,
  repeat: true,
  operationsModeConfig: { ...operationsModeConfig, repeat: true, opsConfig: { add: { ...operationsModeConfig.opsConfig.add, qty: 130 } } },
  problemConfig: { ...problemConfig, count: 40 },
};
assert.equal(totalQuestionCount(atLimit), MAX_QUESTIONS);
assert.equal(validateMathConfiguration(atLimit), true);
assert.throws(() => validateMathConfiguration({ ...atLimit, operationsModeConfig: { ...atLimit.operationsModeConfig, opsConfig: { add: { ...atLimit.operationsModeConfig.opsConfig.add, qty: 131 } } } }), /250/);

console.log('Modos de prueba: configuraciÃ³n combinada, generaciÃ³n, calificaciÃ³n y lÃ­mite global aprobados.');
