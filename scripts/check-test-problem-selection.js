'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-selected-test-problems-'));
const previousBank = process.env.MATH_ATTACK_PROBLEMS_FILE;
const bankPath = path.join(temp, 'problems.json');
const OP_MUL = '\u00d7';
const OP_SUB = '\u2212';
const bank = [
  { id: 'fake-sum', op: '+', a: 12, b: 5, problem: 'Maria tenia 12 canicas y recibio 5 mas. Cuantas tiene en total?', keywords: ['en total'], choices: ['en total', 'quedan', 'cada uno', 'producto'], difficulty: 2 },
  { id: 'fake-mult', op: OP_MUL, a: 4, b: 3, problem: 'Hay 4 grupos iguales con 3 fichas cada uno. Cuantas fichas hay?', keywords: ['grupos iguales'], choices: ['grupos iguales', 'en total', 'quedan', 'producto'], difficulty: 3 },
  { id: 'fake-sub', op: OP_SUB, a: 20, b: 6, problem: 'Habia 20 libros y se regalaron 6. Cuantos quedan?', keywords: ['quedan'], choices: ['quedan', 'en total', 'cada uno', 'producto'], difficulty: 4 },
];
fs.writeFileSync(bankPath, `${JSON.stringify(bank, null, 2)}\n`, 'utf8');
process.env.MATH_ATTACK_PROBLEMS_FILE = bankPath;

const creator = '11111111-1111-4111-8111-111111111111';
const studentA = '22222222-2222-4222-8222-222222222222';
const studentB = '33333333-3333-4333-8333-333333333333';
const selectedConfig = {
  version: 1, total: 2, order: 'ordered', allowedAttempts: 2,
  modes: ['problems'], answerMode: 'options',
  problemConfig: { kind: 'complete', selectionMode: 'selected', problemIds: ['fake-sum', 'fake-mult'], automaticCount: 3, count: 2, operations: ['+', OP_MUL], answerMode: 'options' },
};

async function main() {
  try {
    const { createTestStore } = require('../src/server/exams/testStore');
    const { createTestService } = require('../src/server/exams/testService');
    const { createProblemBankService } = require('../src/server/exams/problemBankService');
    const { createStudentAttemptView } = require('../src/server/exams/studentAttemptProjection');
    const { validateMathConfiguration, totalQuestionCount, publicQuestions, answerQuestion } = require('../src/server/exams/studentTestFlowService');
    const makeStore = () => { const baseDir = path.join(temp, 'tests'); fs.mkdirSync(baseDir, { recursive: true }); return createTestStore({ baseDir, logger: { error() {} } }); };
    const store = makeStore();
    const problems = createProblemBankService({ filename: bankPath });
    const service = createTestService({ store, problemBankService: problems });

    assert.equal(totalQuestionCount(selectedConfig), 2, 'el total manual deriva de IDs concretos');
    validateMathConfiguration(selectedConfig);
    assert.throws(() => validateMathConfiguration({ ...selectedConfig, problemConfig: { ...selectedConfig.problemConfig, problemIds: ['missing-id'] } }), /ya no est.n en el banco/);
    assert.throws(() => validateMathConfiguration({ ...selectedConfig, problemConfig: { ...selectedConfig.problemConfig, operations: ['+'] } }), /no coinciden/);

    const draft = service.create({ creator, title: 'Fixture seleccion concreta', configuration: { ...selectedConfig, total: 0, problemConfig: { ...selectedConfig.problemConfig, problemIds: [], count: 0 } } });
    service.update(draft.testId, draft.revision + 1, { configuration: { ...selectedConfig, total: 0, problemConfig: { ...selectedConfig.problemConfig, problemIds: [], count: 0 } } });
    const reopenedEmpty = createTestService({ store: makeStore(), problemBankService: problems }).get(draft.testId);
    assert.deepEqual(reopenedEmpty.configuration.problemConfig.problemIds, [], 'un borrador vacio se puede guardar y reabrir');

    const test = service.create({ creator, title: 'Fixture seleccion concreta', configuration: selectedConfig });
    service.replaceAssignments(test.testId, [{ targetType: 'student', accountPlayerId: studentA }, { targetType: 'student', accountPlayerId: studentB }]);
    const reloadedDraft = createTestService({ store: makeStore(), problemBankService: problems }).get(test.testId);
    assert.deepEqual(reloadedDraft.configuration.problemConfig.problemIds, ['fake-sum', 'fake-mult'], 'el borrador conserva los IDs al reabrirse');

    service.start(test.testId, test.revision + 1);
    const active = service.get(test.testId);
    assert.deepEqual(active.configurationSnapshot.problemConfig.frozenProblems.map(item => item.id), ['fake-sum', 'fake-mult']);
    const projection = service.examProjection(test.testId);
    assert.equal(Object.hasOwn(projection.problemConfig, 'frozenProblems'), false, 'la copia con respuestas no se envia en la proyeccion del alumno');

    problems.update('fake-sum', { problem: 'Maria tenia 12 libros y recibio 5 mas. Cuantos libros tiene en total?', keyword: 'en total', op: '+', a: 12, b: 5, difficulty: 2 });
    problems.remove('fake-mult');

    const firstAttempt = service.createStudentAttempt({ testId: test.testId, accountPlayerId: studentA, studentSnapshot: { name: 'Alumno ficticio A', grade: '4o Grado' } });
    const studentView = createStudentAttemptView(firstAttempt, active);
    assert.equal(Object.hasOwn(studentView.configurationSnapshot.problemConfig, 'frozenProblems'), false, 'la respuesta real del intento no incluye la copia congelada del banco');
    assert.equal(Object.hasOwn(studentView.configurationSnapshot, 'rewards'), false, 'la proyeccion del alumno omite la configuracion de recompensas');
    assert.equal(studentView.progress.questions.some(row => Object.hasOwn(row, 'answer')), false, 'la proyeccion del alumno omite la respuesta numerica correcta');
    const secondAttempt = service.createStudentAttempt({ testId: test.testId, accountPlayerId: studentB, studentSnapshot: { name: 'Alumno ficticio B', grade: '4o Grado' } });
    const firstRows = firstAttempt.progress.questions.map(row => ({ id: row.problemId, statement: row.problem, answer: row.answer, difficulty: row.difficulty }));
    const secondRows = secondAttempt.progress.questions.map(row => ({ id: row.problemId, statement: row.problem, answer: row.answer, difficulty: row.difficulty }));
    assert.deepEqual(firstRows, [
      { id: 'fake-sum', statement: bank[0].problem, answer: 17, difficulty: 2 },
      { id: 'fake-mult', statement: bank[1].problem, answer: 12, difficulty: 3 },
    ]);
    assert.deepEqual(secondRows, firstRows, 'todos los alumnos reciben el conjunto y contenido fijados al activar');
    assert.equal(publicQuestions(firstAttempt.progress.questions).some(row => Object.hasOwn(row, 'answer')), false, 'la proyeccion de preguntas no expone respuestas correctas');
    assert.equal(answerQuestion(firstAttempt.progress.questions[0], { operation: '+', value: 17 }), true, 'se corrige la respuesta correcta del problema elegido');
    assert.equal(answerQuestion(firstAttempt.progress.questions[1], { operation: OP_MUL, value: 12 }), true, 'se corrige la operacion vertical seleccionada');
    assert.equal(answerQuestion(firstAttempt.progress.questions[1], { operation: '+', value: 12 }), false, 'se rechaza una operacion distinta aunque coincida el resultado');

    const automaticConfig = { ...selectedConfig, total: 1, allowedAttempts: 1, problemConfig: { kind: 'operation', count: 1, operations: [OP_SUB], answerMode: 'options' } };
    const automatic = service.create({ creator, title: 'Fixture seleccion automatica', configuration: automaticConfig });
    service.replaceAssignments(automatic.testId, [{ targetType: 'student', accountPlayerId: studentA }]);
    service.start(automatic.testId, automatic.revision + 1);
    const randomAttempt = service.createStudentAttempt({ testId: automatic.testId, accountPlayerId: studentA, studentSnapshot: { name: 'Alumno ficticio A', grade: '4o Grado' } });
    assert.equal(randomAttempt.progress.questions.length, 1);
    assert.equal(randomAttempt.progress.questions[0].problemId, 'fake-sub', 'el modo automatico conserva filtro por operacion y cantidad');
    assert.equal(randomAttempt.progress.questions[0].answer, 14);

    const scheduleTest = service.create({ creator, title: 'Fixture programacion seleccionada', configuration: { ...selectedConfig, total: 1, allowedAttempts: 1, problemConfig: { ...selectedConfig.problemConfig, problemIds: ['fake-sub'], count: 1, operations: [OP_SUB] } } });
    service.replaceAssignments(scheduleTest.testId, [{ targetType: 'student', accountPlayerId: studentA }]);
    const opensAt = new Date(Date.now() + 60_000).toISOString();
    service.schedule(scheduleTest.testId, scheduleTest.revision + 1, { startsAt: opensAt });
    service.evaluateAvailability(opensAt);
    assert.equal(service.get(scheduleTest.testId).status, 'active');
    assert.deepEqual(service.get(scheduleTest.testId).configurationSnapshot.problemConfig.frozenProblems.map(item => item.id), ['fake-sub']);

    console.log('OK: seleccion concreta, borrador incompleto reabierto, validacion de banco y congelacion al activar/programar.');
    console.log('OK: todos los alumnos reciben los mismos problemas; la seleccion automatica conserva su sorteo configurado.');
  } finally {
    if (previousBank === undefined) delete process.env.MATH_ATTACK_PROBLEMS_FILE;
    else process.env.MATH_ATTACK_PROBLEMS_FILE = previousBank;
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

