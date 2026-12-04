'use strict';

// Focused, read-only regression for division in the Operations mode.
// Uses synthetic in-memory configuration and never loads or writes project JSON.
const assert = require('node:assert/strict');
const { generateConfiguredQuestions, validateMathConfiguration, answerQuestion } = require('../src/server/exams/studentTestFlowService');

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (1664525 * value + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function config({ divisorDigits = 1, dividendDigits = 2, condition = 'exact', qty = 10 } = {}) {
  return {
    modes: ['operations'],
    answerMode: 'write',
    operationsModeConfig: {
      enabledOperations: ['div'],
      opsConfig: { div: { qty, divisorMode: 'digits', divisorDigits, dividendDigits, remainderMode: condition } },
    },
  };
}

function checkRows(rows, digits, condition) {
  assert(rows.length > 0);
  for (const q of rows) {
    assert.equal(q.op, '÷');
    assert(q.b >= 10 ** (digits.divisor - 1) && q.b <= 10 ** digits.divisor - 1, `divisor ${q.b} digit width`);
    assert(q.a >= 10 ** (digits.dividend - 1) && q.a <= 10 ** digits.dividend - 1, `dividend ${q.a} digit width`);
    assert(q.b > 0, 'division by zero must never be generated');
    assert.equal(q.answer, Math.floor(q.a / q.b));
    const remainder = q.a % q.b;
    assert.equal(q.remainder, remainder);
    if (condition === 'exact') assert.equal(remainder, 0, `${q.a} / ${q.b} should be exact`);
    if (condition === 'remainder') assert(remainder > 0 && remainder < q.b, 'remainder mode must have a nonzero proper remainder');
    // The response validator receives the authoritative attempt question, not
    // the public catalogue projection (which intentionally omits the answer).
    const view = q;
    if (remainder > 0) {
      assert.equal(answerQuestion(view, `${q.answer} r ${remainder}`), true, 'written quotient + remainder should be accepted');
      assert.equal(answerQuestion(view, String(q.answer)), false, 'quotient alone must not be accepted for remainder question');
    } else {
      assert.equal(answerQuestion(view, String(q.answer)), true, 'exact written quotient should be accepted');
    }
  }
}

function expectInvalid(cfg, pattern) {
  assert.throws(() => validateMathConfiguration(cfg), pattern);
}

// All divisor widths supported by Operations, including two-digit divisor
// with the minimum compatible dividend width.
for (const digits of [
  { divisor: 1, dividend: 1 },
  { divisor: 1, dividend: 2 },
  { divisor: 1, dividend: 3 },
  { divisor: 1, dividend: 4 },
  { divisor: 2, dividend: 2 },
  { divisor: 2, dividend: 3 },
  { divisor: 2, dividend: 4 },
]) {
  const rows = generateConfiguredQuestions(config({ divisorDigits: digits.divisor, dividendDigits: digits.dividend, condition: 'exact', qty: 8 }), seeded(digits.divisor * 100 + digits.dividend));
  checkRows(rows, digits, 'exact');
}

for (const condition of ['exact', 'remainder']) {
  const rows = generateConfiguredQuestions(config({ divisorDigits: 2, dividendDigits: 3, condition, qty: 16 }), seeded(condition.length * 71));
  checkRows(rows, { divisor: 2, dividend: 3 }, condition);
}
for (const qty of [80, 81]) {
  const rows = generateConfiguredQuestions(config({ divisorDigits: 2, dividendDigits: 3, condition: 'mixed', qty }), seeded(qty * 71));
  checkRows(rows, { divisor: 2, dividend: 3 }, 'mixed');
  const exact = rows.filter(q => q.remainder === 0).length;
  const withRemainder = rows.filter(q => q.remainder > 0).length;
  assert.equal(rows.length, qty);
  assert(Math.abs(exact - withRemainder) <= 1, `mixed quantity ${qty} should be balanced; got ${exact} exact and ${withRemainder} with remainder`);
}

// Written final answer semantics and key impossible configurations.
expectInvalid(config({ divisorDigits: 3, dividendDigits: 3 }), /divisor.*1 o 2 cifras/i);
expectInvalid(config({ divisorDigits: 2, dividendDigits: 1 }), /al menos tantas cifras/i);
expectInvalid(config({ divisorDigits: 1, dividendDigits: 2, condition: 'unknown' }), /condici.*residuo.*inv/i);
expectInvalid(config({ divisorDigits: 2, dividendDigits: 2, condition: 'remainder', qty: 10000 }), /cantidad|total|preguntas|distintas/i);

console.log('PASS: Operations division constraints (divisor 1–2, dividend 1–4, divisor width <= dividend width)');
console.log('PASS: exact, remainder, and mixed generation plus written quotient/remainder answer semantics');
console.log('PASS: rejected invalid digit widths, incompatible widths, invalid condition, and over-limit quantity');
console.log('NOTE: this server-level check does not exercise the student vertical-entry UI.');
