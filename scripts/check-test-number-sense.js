'use strict';

const assert = require('node:assert/strict');
const {
  generateConfiguredQuestions,
  answerQuestion,
  validateMathConfiguration,
  totalQuestionCount,
  publicQuestion,
  MAX_QUESTIONS,
} = require('../src/server/exams/studentTestFlowService');
const { validateTestConfiguration } = require('../src/server/exams/testValidation');
const { numberToSpanish } = require('../src/server/exams/problemBankValidation');
const { createRoot, createTest, createAssignment } = require('../src/server/exams/testModel');
const { createTestService } = require('../src/server/exams/testService');
const { createStudentAttemptView } = require('../src/server/exams/studentAttemptProjection');

const emptyArithmetic = { enabledOperations: [], opsConfig: {} };
const numberSenseConfig = {
  activities: ['number-writing', 'number-reading'],
  digitQuantities: {
    'number-writing': { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
    'number-reading': { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
  },
};
const config = {
  version: 1,
  modes: ['individual'],
  ...emptyArithmetic,
  numberSenseConfig,
  order: 'ordered',
  modeTiming: {
    'number-writing': { type: 'question', questionSeconds: 12 },
    'number-reading': { type: 'mode', modeSeconds: 300 },
  },
};

// Determinista y acotado: las cifras elegidas siempre caen dentro del rango configurado.
let seed = 17;
const random = () => { seed = (seed * 37 + 11) % 997; return seed / 997; };

assert.equal(validateMathConfiguration(config), true, 'Cálculo Mental acepta actividades numéricas válidas sin operaciones aritméticas');
assert.equal(validateTestConfiguration(config), true, 'la configuración completa de prueba acepta el sentido numérico');
assert.equal(totalQuestionCount(config), 12, 'el total suma ambos tipos y los seis niveles');

const questions = generateConfiguredQuestions(config, random);
assert.equal(questions.length, 12, 'se generan todas las preguntas solicitadas');
assert.deepEqual(
  [...new Set(questions.map(question => question.activityMode))].sort(),
  ['number-reading', 'number-writing'],
  'cada pregunta conserva su actividad para identificarla en el intento y sus resultados',
);

for (const activity of ['number-writing', 'number-reading']) {
  const rows = questions.filter(question => question.activityMode === activity);
  assert.equal(rows.length, 6, `${activity} genera una pregunta de cada nivel`);
  assert.deepEqual(rows.map(question => question.digitLevel).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
  for (const question of rows) {
    const expectedDigits = String(question.numberValue).length;
    assert.equal(expectedDigits, question.digitLevel, `${activity} nivel ${question.digitLevel} genera un número con esa cantidad exacta de cifras`);
    assert.equal(question.numberSense, true, `${activity} queda identificada como pregunta de sentido numérico`);

    if (activity === 'number-writing') {
      assert.equal(question.prompt, numberToSpanish(question.numberValue), 'Escritura presenta el número en palabras');
      assert.equal(answerQuestion(question, String(question.numberValue)), true, 'Escritura acepta la respuesta correcta en cifras');
      assert.equal(answerQuestion(question, String(question.numberValue + 1)), false, 'Escritura rechaza una cifra incorrecta');
      assert.equal(answerQuestion(question, numberToSpanish(question.numberValue)), false, 'Escritura no acepta palabras en vez de cifras');
    } else {
      assert.equal(Number(String(question.prompt).replace(/\D/g, '')), question.numberValue, 'Lectura presenta las cifras del valor generado');
      assert.equal(answerQuestion(question, numberToSpanish(question.numberValue)), true, 'Lectura acepta la forma escrita correcta');
      const unaccented = numberToSpanish(question.numberValue).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      assert.equal(answerQuestion(question, unaccented), true, 'Lectura acepta la misma respuesta sin acentos, según el normalizador del juego');
      assert.equal(answerQuestion(question, 'respuesta incorrecta'), false, 'Lectura rechaza una respuesta en palabras incorrecta');
      assert.equal(answerQuestion(question, String(question.numberValue)), false, 'Lectura no acepta cifras en vez de palabras');
    }

    const publicView = publicQuestion(question);
    assert.equal(publicView.activityMode, activity, 'el contrato público conserva la actividad');
    assert.equal(publicView.digitLevel, question.digitLevel, 'el contrato público conserva el nivel');
    assert.equal(publicView.numberValue, undefined, 'el contrato público no revela el valor correcto de Escritura');
    assert.equal(publicView.answer, undefined, 'el contrato público no expone la respuesta correcta');
    assert.equal(publicView.prompt, question.prompt, 'el contrato público conserva el enunciado para el alumno');
  }
}

const writingOnly = { ...config, numberSenseConfig: { activities: ['number-writing'], digitQuantities: { 'number-writing': { 3: 4 } } } };
assert.equal(totalQuestionCount(writingOnly), 4, 'una actividad individual cuenta solo sus cantidades');
assert.equal(generateConfiguredQuestions(writingOnly, random).length, 4, 'una sola actividad genera únicamente sus preguntas');

const ids={test:'abababab-abab-4bab-8bab-abababababab',creator:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',first:'11111111-1111-4111-8111-111111111111',second:'22222222-2222-4222-8222-222222222222'};
const root=createRoot(),activationConfig={version:1,multiplier:1,modes:['individual'],enabledOperations:[],opsConfig:{},numberSenseConfig:{activities:['number-writing','number-reading'],digitQuantities:{'number-writing':{2:2},'number-reading':{3:2}}},modeTiming:{individual:{type:'none'},'number-writing':{type:'question',questionSeconds:12},'number-reading':{type:'mode',modeSeconds:180}}};
root.tests.push(createTest({testId:ids.test,creator:ids.creator,title:'Sentido numérico temporal',configuration:activationConfig}));
root.assignments.push(createAssignment({testId:ids.test,targetType:'student',accountPlayerId:ids.first}),createAssignment({testId:ids.test,targetType:'student',accountPlayerId:ids.second}));
const service=createTestService({store:{load:()=>root,save:()=>{}}});
const started=service.start(ids.test,2,{now:'2026-11-18T18:00:00.000Z'});
const frozen=started.configurationSnapshot.numberSenseConfig.frozenQuestions;
assert.equal(frozen.length,4,'al activar se fijan todos los enunciados de sentido numérico');
const attemptA=service.createStudentAttempt({testId:ids.test,accountPlayerId:ids.first,studentSnapshot:{name:'Alumna ficticia A'}});
const attemptB=service.createStudentAttempt({testId:ids.test,accountPlayerId:ids.second,studentSnapshot:{name:'Alumno ficticio B'}});
service.startStudentAttempt(attemptA.attemptId,ids.first);
service.startStudentAttempt(attemptB.attemptId,ids.second);
const answerSet=attempt=>attempt.progress.questions.map(question=>`${question.activityMode}:${question.digitLevel}:${question.prompt}`);
assert.deepEqual(answerSet(attemptA),answerSet(attemptB),'los alumnos reciben los mismos enunciados fijados');
assert.notEqual(attemptA.progress.questions[0].questionId,attemptB.progress.questions[0].questionId,'cada intento conserva identificadores propios');
const view=createStudentAttemptView(attemptA,started);
assert.equal(view.configurationSnapshot.numberSenseConfig.frozenQuestions,undefined,'la proyección para el alumno oculta la copia completa de soluciones');
assert.equal(view.progress.questions[0].numberValue,undefined,'el alumno no recibe el valor correcto interno');
const studentQuestion=view.progress.questions[0];
assert.equal(studentQuestion.prompt||studentQuestion.text,attemptA.progress.questions[0].prompt,'el alumno recibe el enunciado visible');
assert.equal(service.answerStudentQuestion({testId:ids.test,attemptId:attemptA.attemptId,accountPlayerId:ids.first,questionId:attemptA.progress.questions[0].questionId,answer:attemptA.progress.questions[0].answer}).correct,true,'el servidor corrige usando la respuesta interna fijada');

const legacy = { op: 'mult', tables: [2], total: 2, order: 'ordered' };
assert.equal(totalQuestionCount(legacy), 2, 'el conteo heredado de Cálculo Mental sigue funcionando sin numberSenseConfig');
assert.equal(generateConfiguredQuestions(legacy, random).length, 2, 'la generación heredada no cambia sin numberSenseConfig');
const operationsOnlyWithInactiveSense = { modes: ['operations'], operationsModeConfig: { enabledOperations: ['add'], opsConfig: { add: { qty: 2, digits: 1, carryMode: 'direct' } } }, numberSenseConfig };
assert.equal(validateMathConfiguration(operationsOnlyWithInactiveSense), true, 'la configuración inactiva de Sentido Numérico se conserva sin contarse en otros modos');
assert.equal(totalQuestionCount(operationsOnlyWithInactiveSense), 2, 'los contadores ignoran actividades de Sentido Numérico no seleccionadas');
assert.throws(() => validateMathConfiguration({ ...config, numberSenseConfig: { ...numberSenseConfig, activities: ['number-writing', 'number-writing'] } }), /sin duplicados/i, 'rechaza actividades repetidas');
assert.throws(() => validateMathConfiguration({ ...config, numberSenseConfig: { activities: ['unknown'], digitQuantities: {} } }), /actividades (?:válidas|vÃ¡lidas)/i, 'rechaza actividades desconocidas');
assert.throws(() => validateMathConfiguration({ ...config, numberSenseConfig: { activities: ['number-reading'], digitQuantities: { 'number-reading': { 7: 1 } } } }), /nivel o cantidad inv(?:álidos|Ã¡lidos)/i, 'rechaza niveles fuera de 1–6');
assert.throws(() => validateMathConfiguration({ ...config, numberSenseConfig: { activities: ['number-reading'], digitQuantities: { 'number-reading': { 4: 1.5 } } } }), /nivel o cantidad inv(?:álidos|Ã¡lidos)/i, 'rechaza cantidades fraccionarias');
assert.throws(() => validateMathConfiguration({ ...config, numberSenseConfig: { activities: ['number-reading'], digitQuantities: { 'number-reading': { 4: -1 } } } }), /nivel o cantidad inv(?:álidos|Ã¡lidos)/i, 'rechaza cantidades negativas');
assert.equal(MAX_QUESTIONS, 250, 'el límite de preguntas vigente se conserva');
const tooMany = { ...config, numberSenseConfig: { activities: ['number-writing','number-reading'], digitQuantities: { 'number-writing': { 3: 126 }, 'number-reading': { 3: 125 } } } };
assert.equal(totalQuestionCount(tooMany), 251, 'el conteo detecta el exceso antes de guardar');
assert.throws(() => validateMathConfiguration(tooMany), /250/, 'el servidor rechaza superar el límite global');

console.log('OK pruebas de sentido numérico en exámenes: actividades, niveles 1–6, respuestas, conteos, restricciones y compatibilidad heredada.');
