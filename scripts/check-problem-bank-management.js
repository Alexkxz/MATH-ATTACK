'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { createProblemBankService } = require('../src/server/exams/problemBankService');
const { analyzeProblemDraft, numberToSpanish } = require('../src/server/exams/problemBankValidation');
const { getFreePort } = require('./server-test-utils');

const originalBankPath = process.env.MATH_ATTACK_PROBLEMS_FILE;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-problem-bank-'));
const bankPath = path.join(scratch, 'fixture-problems.json');
const fixture = [{ id: 'fixture-seed', op: '+', a: 1, b: 1, problem: 'Suma ficticia: 1 más 1.', keywords: ['más'], choices: ['más', 'en total', 'quedan', 'cada uno'], difficulty: 1 }];
fs.writeFileSync(bankPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
process.env.MATH_ATTACK_PROBLEMS_FILE = bankPath;

function validDraft(overrides = {}) {
  return {
    problem: 'María reunió 12 canicas y recibió 5 más. ¿Cuántas tiene en total?',
    keyword: 'en total', op: '+', a: 12, b: 5, difficulty: 2,
    ...overrides,
  };
}

async function checkGameQueue(item) {
  const port = await getFreePort();
  const html = fs.readFileSync(path.join(__dirname, '..', 'math-attack.html'), 'utf8');
  const server = http.createServer((req, res) => {
    if (req.url === '/data/problemas.json') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(bankPath));
      return;
    }
    if (req.url === '/' || req.url === '/math-attack.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('fixture only');
  });
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}/math-attack.html`, { waitUntil: 'domcontentloaded' });
    const result = await page.evaluate(async wantedId => {
      await ensureProblemBankLoaded();
      problemTargetCount = 1;
      problemExcludedIds = new Set(PROBLEM_BANK.filter(row => row.id !== wantedId).map(row => row.id));
      const questions = buildProblemQueue();
      return questions.map(row => ({ id: row.id, problemId: row.problemId, op: row.op, a: row.a, b: row.b, answer: row.answer, difficulty: row.difficulty }));
    }, item.id);
    assert.equal(result.length, 1, 'el juego debe construir una pregunta del banco');
    const expectedAnswer = item.op === '+' ? item.a + item.b : item.op === '−' ? item.a - item.b : item.op === '×' ? item.a * item.b : item.a / item.b;
    assert.deepEqual(result[0], { id: item.id, problemId: item.id, op: item.op, a: item.a, b: item.b, answer: expectedAnswer, difficulty: item.difficulty });
    assert.deepEqual(errors, [], `errores del navegador: ${errors.join('; ')}`);
    console.log('OK: math-attack.html carga y coloca en su cola el problema nuevo con su nivel.');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

async function main() {
  try {
    const service = createProblemBankService({ filename: bankPath });
    const initialHash = require('node:crypto').createHash('sha256').update(fs.readFileSync(bankPath)).digest('hex');
    const valid = analyzeProblemDraft(validDraft());
    assert.equal(valid.errors.length, 0, valid.errors.join('\n'));
    assert.equal(analyzeProblemDraft(validDraft({ problem: 'María juntó doce canicas y recibió cinco más. ¿Cuántas tiene en total?', a: 12, b: 5 })).errors.length, 0, 'reconoce operandos escritos con palabras');
    assert.ok(analyzeProblemDraft(validDraft({ keyword: 'en tota' })).errors.some(message => message.includes('palabra clave')));
    assert.ok(analyzeProblemDraft(validDraft({ problem: 'María reunió 12 canicas.', b: 5 })).errors.some(message => message.includes('número 5')));
    assert.ok(analyzeProblemDraft(validDraft({ op: '−', problem: 'María reunió 12 canicas y recibió 5 más. ¿Cuántas tiene en total?' })).warnings.length, 'advierte si las pistas no coinciden con la operación elegida');
    assert.ok(analyzeProblemDraft(validDraft({ difficulty: 6 })).errors.some(message => message.includes('nivel')));
    assert.ok(analyzeProblemDraft(validDraft({ op: '÷', a: 12, b: 5, problem: 'María reparte 12 canicas entre 5 personas. ¿Cuántas recibe cada persona?', keyword: 'reparte' })).errors.some(message => message.includes('exacta')));
    assert.ok(analyzeProblemDraft(validDraft({ op: '÷', a: 12, b: 0, problem: 'María reparte 12 canicas entre cero personas. ¿Cuántas recibe cada persona?', keyword: 'reparte' })).errors.some(message => message.includes('divisor')));
    assert.equal(numberToSpanish(1234), 'mil doscientos treinta y cuatro');

    const added = service.add(validDraft());
    assert.equal(added.problem.difficulty, 2);
    assert.equal(added.answer, 17);
    const snapshotBeforeEdit = JSON.stringify(added.problem);
    const edited = service.update(added.problem.id, {
      problem: 'Hay 12 libros en cada grupo y 5 grupos iguales. ¿Cuántos libros hay?',
      keyword: 'grupos iguales', op: '×', a: 12, b: 5, difficulty: 5,
    });
    assert.equal(edited.problem.id, added.problem.id, 'editar debe conservar el identificador');
    assert.equal(edited.problem.difficulty, 5, 'editar debe conservar el nivel elegido');
    assert.equal(edited.answer, 60);
    assert.equal(JSON.parse(snapshotBeforeEdit).difficulty, 2, 'el snapshot anterior no se muta al editar');

    const { generateConfiguredQuestions, publicQuestions, answerQuestion } = require('../src/server/exams/studentTestFlowService');
    const generated = generateConfiguredQuestions({ modes: ['problems'], problemConfig: { kind: 'complete', count: 1, answerMode: 'write', operations: ['×'] } }, () => 0.5);
    assert.equal(generated.length, 1);
    assert.equal(generated[0].problemId, added.problem.id);
    assert.equal(generated[0].difficulty, 5);
    assert.equal(generated[0].answer, 60);
    assert.equal(publicQuestions(generated)[0].difficulty, 5, 'el nivel queda en el contrato de preguntas de la prueba');
    assert.equal(answerQuestion(generated[0], { operation: '×', value: 60 }), true, 'la pregunta del banco corrige con su operación y resultado');
    assert.equal(answerQuestion(generated[0], { operation: '+', value: 60 }), false, 'la validación rechaza una operación distinta');
    await checkGameQueue(edited.problem);

    const removed = service.remove(added.problem.id);
    assert.equal(removed.remaining, 1);
    assert.equal(service.read().some(row => row.id === added.problem.id), false);
    assert.throws(() => service.remove('fixture-seed'), /permanecer al menos un problema/);
    assert.equal(service.read().length, 1, 'no se borra el último registro');
    assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(bankPath)).digest('hex'), initialHash, 'la fixture temporal vuelve a su estado inicial tras borrar el añadido');
    console.log('OK: validar, crear, editar, generar para prueba/juego, borrar y preservar nivel/snapshot.');
  } finally {
    if (originalBankPath === undefined) delete process.env.MATH_ATTACK_PROBLEMS_FILE;
    else process.env.MATH_ATTACK_PROBLEMS_FILE = originalBankPath;
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
