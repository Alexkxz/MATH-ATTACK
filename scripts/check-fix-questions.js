'use strict';
// Verificacion (solo Node) de la calidad de preguntas de prueba: A4, M21-M26.
// No toca datos reales: el banco de problemas es un fixture temporal.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-fix-questions-'));
const bankFile = path.join(tmp, 'problemas.json');
const DIV = '÷', ADD = '+', MUL = '×', SUB = '−';
const bank = [];
for (let i = 0; i < 12; i++) {
  bank.push({ id: `s${i}`, op: ADD, a: 2 + i, b: 3, problem: `Ana tenia ${2 + i} manzanas y le dieron 3 mas.`, keywords: ['le dieron', 'mas'], choices: ['le dieron', 'mas', 'en total', 'quedan'], difficulty: 1 });
  bank.push({ id: `r${i}`, op: SUB, a: 20 + i, b: 3, problem: `Luis tenia ${20 + i} canicas y perdio 3.`, keywords: ['perdio'], choices: ['perdio', 'en total', 'quedan', 'cada uno'], difficulty: 1 });
  bank.push({ id: `m${i}`, op: MUL, a: 2 + i, b: 4, problem: `Hay ${2 + i} cajas con 4 lapices cada una.`, keywords: ['cada una', 'cajas', 'lapices', 'hay'], choices: ['cada una', 'cajas', 'lapices', 'hay'], difficulty: 2 });
  bank.push({ id: `d${i}`, op: DIV, a: 4 * (i + 2), b: 4, problem: `Se reparten ${4 * (i + 2)} dulces entre 4 ninos.`, keywords: ['reparten'], choices: ['reparten', 'en total', 'quedan', 'cada uno'], difficulty: 2 });
}
fs.writeFileSync(bankFile, JSON.stringify(bank));
process.env.MATH_ATTACK_PROBLEMS_FILE = bankFile;

const flow = require('../src/server/exams/studentTestFlowService');
const { createProblemBankService } = require('../src/server/exams/problemBankService');
const { normalize } = require('../src/server/exams/problemBankValidation');
const { generateConfiguredQuestions, validateMathConfiguration, publicQuestion, answerQuestion } = flow;

const seeded = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const results = [];
const check = (name, fn) => { try { fn(); results.push(['OK', name]); console.log(`OK   ${name}`); } catch (error) { results.push(['ERROR', name]); console.error(`ERROR ${name}: ${error.message}`); process.exitCode = 1; } };
const mathConfig = (op, cfg, extra = {}) => ({ enabledOperations: [op], opsConfig: { [op]: cfg }, ...extra });

check('M21: division con residuo nunca tiene dividendo menor que el divisor (cientos de semillas)', () => {
  const shapes = [
    { dividendDigits: 1, divisorDigits: 1, divisorMode: 'digits', remainderMode: 'remainder', qty: 10 },
    { dividendDigits: 2, divisorDigits: 1, divisorMode: 'digits', remainderMode: 'mixed', qty: 30 },
    { dividendDigits: 2, divisorDigits: 2, divisorMode: 'digits', remainderMode: 'remainder', qty: 40 },
    { dividendDigits: 2, divisors: [7, 9, 12], divisorMode: 'specific', remainderMode: 'remainder', qty: 20 },
    { dividendDigits: 3, divisors: [2, 5, 11], divisorMode: 'specific', remainderMode: 'mixed', qty: 25 },
    { dividendDigits: 2, divisors: [3, 4], divisorMode: 'specific', remainderMode: 'exact', qty: 20 },
  ];
  let total = 0;
  for (let seed = 1; seed <= 60; seed++) for (const shape of shapes) {
    const cfg = mathConfig('div', shape);
    const questions = generateConfiguredQuestions(cfg, seeded(seed));
    const keys = new Set();
    for (const q of questions) {
      total++;
      assert.ok(q.a >= q.b, `dividendo ${q.a} < divisor ${q.b}`);
      assert.ok(q.answer >= 1, `cociente ${q.answer} < 1`);
      assert.equal(q.a, q.answer * q.b + q.remainder);
      if (shape.remainderMode === 'remainder') assert.ok(q.remainder > 0);
      if (shape.remainderMode === 'exact') assert.equal(q.remainder, 0);
      const key = `${q.a}/${q.b}`; assert.ok(!keys.has(key), `repetido ${key}`); keys.add(key);
    }
  }
  assert.ok(total > 5000);
  // El maestro puede permitir cociente 0 de forma explicita.
  const zero = generateConfiguredQuestions(mathConfig('div', { dividendDigits: 1, divisorDigits: 1, divisorMode: 'digits', remainderMode: 'remainder', qty: 36, allowZeroQuotient: true }), seeded(3));
  assert.ok(zero.some(q => q.a < q.b), 'allowZeroQuotient debe permitir dividendo menor');
});

check('M22: sentido numerico sin repetidos y cantidad > dominio rechazada al guardar', () => {
  const cfgFor = (activity, digits, count) => ({ modes: ['individual'], ...mathConfig('add', { qty: 1, digits: 1 }), numberSenseConfig: { activities: [activity], digitQuantities: { [activity]: { [digits]: count } } } });
  for (let seed = 1; seed <= 200; seed++) for (const [digits, count] of [[1, 10], [2, 50], [2, 90], [3, 120], [6, 40]]) for (const activity of ['number-writing', 'number-reading']) {
    const questions = flow.generateNumberSenseQuestions(cfgFor(activity, digits, count).numberSenseConfig, seeded(seed));
    assert.equal(questions.length, count);
    assert.equal(new Set(questions.map(q => q.numberValue)).size, count, `repetidos en ${digits} cifras con semilla ${seed}`);
  }
  assert.throws(() => validateMathConfiguration(cfgFor('number-writing', 2, 91)), /solo tiene 90 n/);
  assert.throws(() => validateMathConfiguration(cfgFor('number-reading', 1, 11)), /solo tiene 10 n/);
  validateMathConfiguration(cfgFor('number-writing', 2, 90));
});

const keywordConfig = (kind, answerMode, extra = {}) => ({ modes: ['problems'], problemConfig: { kind, selectionMode: 'automatic', count: 12, operations: [ADD, SUB, MUL, DIV], answerMode, ...extra } });
const sha = (questionId, keyword) => crypto.createHash('sha256').update(`${questionId}|${keyword}`).digest('hex');

check('A4/M23: publicQuestion no filtra keywords/remainder/respuesta y las opciones tienen una sola correcta', () => {
  const secretKeys = ['keywords', 'remainder', '_remainder', 'answer', '_divA', 'keyword'];
  let seen = 0;
  for (let seed = 1; seed <= 120; seed++) for (const kind of ['keywords', 'operation', 'complete']) {
    const questions = generateConfiguredQuestions(keywordConfig(kind, 'options', { count: 24, operations: [ADD, SUB, MUL, DIV] }), seeded(seed));
    for (const q of questions) {
      const view = publicQuestion(q);
      for (const key of secretKeys) assert.ok(!(key in view), `publicQuestion expone ${key}`);
      if (kind === 'keywords') {
        assert.equal(view.choices.length, 4);
        assert.equal(new Set(view.choices.map(normalize)).size, 4);
        const accepted = view.choices.filter(choice => answerQuestion(q, choice));
        assert.equal(accepted.length, 1, `opciones correctas: ${accepted.length} (${view.choices.join(' | ')})`);
        const text = normalize(q.problem);
        for (const choice of view.choices) if (!answerQuestion(q, choice)) assert.ok(!` ${text} `.includes(` ${normalize(choice)} `), `distractor "${choice}" aparece en el texto`);
        assert.ok(Array.isArray(view.keywordProofs) && view.keywordProofs.length >= 1);
        assert.ok(view.keywordProofs.includes(sha(q.questionId, normalize(accepted[0]))));
        for (const keyword of q.keywords) assert.ok(!JSON.stringify(view).includes(`"${keyword}"`) || view.choices.includes(keyword), 'la lista de palabras clave no viaja');
      } else {
        assert.ok(!('choices' in view) && !('keywordProofs' in view));
      }
      seen++;
    }
  }
  assert.ok(seen > 5000);
});

check('A4: el cliente (math-attack.html) calcula el mismo SHA-256 que el servidor', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'math-attack.html'), 'utf8');
  const match = html.match(/function mathAttackSha256\(text\)\{[\s\S]*?\nfunction problemKeywordMatches/);
  assert.ok(match, 'no se encontro mathAttackSha256 en el cliente');
  const clientSha = new Function(`${match[0].replace(/\nfunction problemKeywordMatches$/, '')}\nreturn mathAttackSha256;`)();
  for (const text of ['', 'abc', 'uuid|en total', 'x'.repeat(200)]) assert.equal(clientSha(text), crypto.createHash('sha256').update(text).digest('hex'));
  const q = generateConfiguredQuestions(keywordConfig('keywords', 'write', { count: 1, operations: [ADD] }), seeded(4))[0];
  const view = publicQuestion(q);
  assert.ok(q.keywords.some(keyword => view.keywordProofs.includes(clientSha(`${q.questionId}|${normalize(keyword)}`))));
});

check('M23: seleccion automatica con pocos problemas falla con error claro', () => {
  assert.throws(() => generateConfiguredQuestions(keywordConfig('keywords', 'options', { count: 40, operations: [ADD] }), seeded(1)), /solo hay 12 enunciados|pide 40/);
});

check('M24: capacidad rechazada al guardar (suma, resta, division, multiplicacion)', () => {
  assert.throws(() => validateMathConfiguration(mathConfig('add', { qty: 100, digits: 1, carryMode: 'both' })), /solo existen 81/);
  assert.throws(() => validateMathConfiguration(mathConfig('sub', { qty: 100, digits: 1, borrowMode: 'both' })), /solo existen 45/);
  assert.throws(() => validateMathConfiguration(mathConfig('div', { qty: 2, dividendDigits: 1, divisors: [10, 11], divisorMode: 'specific', remainderMode: 'exact' })), /mayores que el dividendo/);
  assert.throws(() => validateMathConfiguration(mathConfig('div', { qty: 50, dividendDigits: 1, divisors: [2], divisorMode: 'specific', remainderMode: 'exact' })), /solo existen 4/);
  assert.throws(() => validateMathConfiguration(mathConfig('mult', { qty: 100, tables: [2], ranges: [{ table: 2, from: 1, to: 5 }] })), /solo existen 5/);
  validateMathConfiguration(mathConfig('add', { qty: 81, digits: 1, carryMode: 'both' }));
  validateMathConfiguration(mathConfig('add', { qty: 100, digits: 1, carryMode: 'both', repeat: true }));
  validateMathConfiguration(mathConfig('div', { qty: 4, dividendDigits: 1, divisors: [2], divisorMode: 'specific', remainderMode: 'exact' }));
});

check('M25: multiplicacion rapida valida la union y la clasica exige rango por tabla y reparte equilibrado', () => {
  // 1x10 (scaleLeft 10 de la tabla 1) coincide con la tabla 10: la union no alcanza aunque cada tabla sola si.
  assert.throws(() => validateMathConfiguration(mathConfig('mult', { mode: 'quick', tables: [1, 10], perTableQty: 8, range: { from: 1, to: 2 }, expansionLimit: 10 })), /comparten ejercicios|distintos/);
  validateMathConfiguration(mathConfig('mult', { mode: 'quick', tables: [2, 3], perTableQty: 4, range: { from: 1, to: 12 }, expansionLimit: 1 }));
  assert.throws(() => validateMathConfiguration(mathConfig('mult', { tables: [2, 3], qty: 4, ranges: [{ table: 2, from: 1, to: 12 }] })), /falta el rango.*3/);
  for (let seed = 1; seed <= 150; seed++) {
    const questions = generateConfiguredQuestions(mathConfig('mult', { tables: [2, 3, 4], qty: 10, quantityMode: 'total', ranges: [2, 3, 4].map(table => ({ table, from: 1, to: 12 })) }), seeded(seed));
    assert.equal(questions.length, 10);
    const counts = [2, 3, 4].map(table => questions.filter(q => q.baseTable === table).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `reparto desequilibrado ${counts}`);
    assert.equal(new Set(questions.map(q => `${q.a}x${q.b}`)).size, 10);
  }
});

check('M26: borrar un problema en uso se bloquea (con ids) salvo force; seleccion cuyo banco quedo corto', () => {
  const tests = [
    { testId: 't-selected', title: 'Prueba A', status: 'draft', configuration: { modes: ['problems'], problemConfig: { selectionMode: 'selected', problemIds: ['s1'], operations: [ADD] } } },
    { testId: 't-auto', title: 'Prueba B', status: 'active', configuration: { modes: ['problems'], problemConfig: { selectionMode: 'automatic', count: 12, operations: [ADD] } } },
    { testId: 't-done', title: 'Prueba C', status: 'finished', configuration: { modes: ['problems'], problemConfig: { selectionMode: 'selected', problemIds: ['s1'], operations: [ADD] } } },
  ];
  const service = createProblemBankService({ filename: bankFile, testsProvider: () => tests });
  assert.deepEqual(service.usage('s1').map(item => item.testId).sort(), ['t-auto', 't-selected']);
  assert.throws(() => service.remove('s1'), error => error.code === 'PROBLEM_IN_USE' && error.usedBy.length === 2 && /Prueba A/.test(error.message));
  assert.equal(service.read().length, bank.length);
  assert.equal(service.remove('s2', { force: true }).usedBy.length, 1); // s2 solo afecta a la automatica (12 -> 11 < 12)
  const free = createProblemBankService({ filename: bankFile, testsProvider: () => [] });
  assert.equal(free.remove('m1').usedBy.length, 0);
});

fs.rmSync(tmp, { recursive: true, force: true });
const failed = results.filter(([status]) => status !== 'OK');
console.log(failed.length ? `\nFALLO: ${failed.length} verificacion(es).` : '\nOK: invariantes de calidad de preguntas (A4, M21-M26).');
