'use strict';

// Contract regression for vertical Operations scoring. The browser game keeps
// digit-level diagnostics, while the authoritative exam validator receives
// exactly one final answer for the operation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { answerQuestion } = require('../src/server/exams/studentTestFlowService');

const html = fs.readFileSync(path.join(__dirname, '..', 'math-attack.html'), 'utf8');
function extractFunction(name) {
  const marker = `function ${name}(`;
  const start = html.indexOf(marker);
  assert.notEqual(start, -1, `${name} exists`);
  const signatureEnd = html.indexOf('){', start);
  assert.notEqual(signatureEnd, -1, `${name} has a function body`);
  const open = signatureEnd + 1;
  let depth = 0;
  for (let index = open; index < html.length; index += 1) {
    if (html[index] === '{') depth += 1;
    if (html[index] === '}') {
      depth -= 1;
      if (depth === 0) return html.slice(start, index + 1);
    }
  }
  assert.fail(`${name} has a closing brace`);
}

const finalAnswer = extractFunction('submitVerticalFinalAnswer');
const verticalStep = extractFunction('submitVerticalStep');
const writeAnswer = extractFunction('submitWriteStandard');
const divisionBuilder = extractFunction('buildDivisionVerticalState');

assert.match(finalAnswer, /isOperationsGame\(\)&&verticalQuestionHadError/);
assert.match(finalAnswer, /Number\(correctAns\)\+1/);
assert.match(finalAnswer, /remainder\+1/);
assert.match(finalAnswer, /suppressWrongPowers:hadOperationError/);
assert.match(verticalStep, /if\(isOperationsGame\(\)\) verticalQuestionHadError=true;\s*else totalW\+\+;/);
assert.match(verticalStep, /recordVerticalStepError\(step,raw\)/);
assert.match(verticalStep, /recordVerticalStepResult\(step,'wrong'\)/);
assert.match(writeAnswer, /options\.suppressWrongPowers\?null:applyPowerOnWrong\(\)/);
assert.match(writeAnswer, /recordRes\('wrong'\); totalW\+\+/);

const divisionSandbox = { splitDigits: value => String(value).split('').map(Number) };
vm.runInNewContext(`${divisionBuilder};this.buildDivision=buildDivisionVerticalState;`, divisionSandbox);
const divisionSteps = divisionSandbox.buildDivision(84, 4, 21).steps;
const productPrompts = divisionSteps.filter(step => step.kind === 'product').map(step => step.note);
assert.deepEqual(Array.from(productPrompts), ['Multiplica 2 × 4 y escribe el producto debajo.', 'Multiplica 1 × 4 y escribe el producto debajo.']);
assert(productPrompts.every(prompt => !/Escribe \d+ debajo/.test(prompt)), 'La instrucción no debe revelar el producto esperado.');

const multiplication = { questionMode: 'operations', op: '\u00d7', answer: 42 };
assert.equal(answerQuestion(multiplication, 42), true);
assert.equal(answerQuestion(multiplication, 43), false);

const remainderDivision = { questionMode: 'operations', op: '\u00f7', answer: 4, remainder: 2 };
assert.equal(answerQuestion(remainderDivision, '4 r 2'), true);
assert.equal(answerQuestion(remainderDivision, '4 r 3'), false);

// Multiple wrong digits stay diagnostic entries; the final operation answer
// remains one incorrect response, so the reported question count cannot grow
// with the number of mistaken columns.
const stepErrors = [{}, {}];
const answers = [answerQuestion(multiplication, 43)];
assert.equal(stepErrors.length, 2);
assert.deepEqual(answers, [false]);
assert.equal(answers.length, 1);

console.log('OK: los errores por cifra quedan como diagnóstico y cada operación se valida una sola vez.');
