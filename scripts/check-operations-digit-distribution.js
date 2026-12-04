'use strict';

const assert = require('node:assert/strict');
const { generateConfiguredQuestions, validateMathConfiguration } = require('../src/server/exams/studentTestFlowService');

function seededRandom(seed) {
  let state = seed;
  return () => { state = state * 16807 % 2147483647; return (state - 1) / 2147483646; };
}
const countBy = (questions, aDigits, bDigits) => questions.filter(question => String(question.a).length === aDigits && String(question.b).length === bDigits).length;
const make = (operations, seed = 17, repeat = false) => generateConfiguredQuestions({
  modes: ['operations'], answerMode: 'write', repeat, order: 'ordered',
  operationsModeConfig: { enabledOperations: Object.keys(operations), operationOrder: Object.keys(operations), order: 'ordered', repeat, answerMode: 'write', opsConfig: operations },
}, seededRandom(seed));

const addition = { qty: 10, digitQuantities: { '2x2': 2, '3x3': 4, '4x4': 3 }, carryMode: 'both' };
const subtraction = { qty: 1, digitQuantities: { '1x1': 4, '3x3': 4 }, borrowMode: 'both' };
const sumAndDifference = make({ add: addition, sub: subtraction });
assert.equal(sumAndDifference.length, 17, 'las cantidades de suma y resta deben totalizar 17');
assert.equal(countBy(sumAndDifference.filter(question => question.op === '+'), 2, 2), 2);
assert.equal(countBy(sumAndDifference.filter(question => question.op === '+'), 3, 3), 4);
assert.equal(countBy(sumAndDifference.filter(question => question.op === '+'), 4, 4), 3);
assert.equal(countBy(sumAndDifference.filter(question => question.op === '\u2212'), 1, 1), 4);
assert.equal(countBy(sumAndDifference.filter(question => question.op === '\u2212'), 3, 3), 4);
assert(sumAndDifference.filter(question => question.op === '\u2212').every(question => question.a >= question.b), 'las restas deben seguir siendo no negativas');

const multiplication = make({ mult: { mode: 'vertical', digitQuantities: { '2x1': 2, '3x2': 3 }, multiplicandDigits: 1, multiplierDigits: 1 } });
assert.equal(multiplication.length, 5);
assert(multiplication.every(question => question.op === '\u00d7'), 'multiplicaci\u00f3n vertical debe publicar el operador correcto');
assert.equal(countBy(multiplication, 2, 1), 2);
assert.equal(countBy(multiplication, 3, 2), 3);
assert(multiplication.every(question => question.answer === question.a * question.b));

const division = make({ div: { divisorMode: 'digits', digitQuantities: { '2x1': 3, '3x2': 2 }, dividendDigits: 2, divisorDigits: 1, remainderMode: 'exact' } });
assert.equal(division.length, 5);
assert.equal(countBy(division, 2, 1), 3);
assert.equal(countBy(division, 3, 2), 2);
assert(division.every(question => question.b !== 0 && question.a % question.b === 0), 'divisiones exactas deben conservar divisor no nulo y residuo cero');
const remainderDivision = make({ div: { divisorMode: 'digits', digitQuantities: { '2x1': 8 }, remainderMode: 'remainder' } }, 29);
assert.equal(remainderDivision.length, 8);
assert(remainderDivision.every(question => question.b !== 0 && question.a % question.b !== 0), 'la condiciÃ³n con residuo debe respetarse en cada par de cifras');
const mixedDivision = make({ div: { divisorMode: 'digits', digitQuantities: { '3x1': 40 }, remainderMode: 'mixed' } }, 31);
assert.equal(mixedDivision.length, 40);
assert.equal(mixedDivision.filter(question => question.remainder === 0).length, 20, 'las divisiones mixtas pares se reparten exactamente por mitad');
assert.equal(mixedDivision.filter(question => question.remainder > 0).length, 20, 'las divisiones mixtas pares se reparten exactamente por mitad');
const mixedOddDivision = make({ div: { divisorMode: 'digits', digitQuantities: { '3x1': 41 }, remainderMode: 'mixed' } }, 32);
assert.equal(mixedOddDivision.length, 41);
assert(Math.abs(mixedOddDivision.filter(question => question.remainder === 0).length - mixedOddDivision.filter(question => question.remainder > 0).length) <= 1, 'las cantidades impares se reparten con diferencia mÃ¡xima de uno');
const mixedRepeatedDivision = make({ div: { divisorMode: 'digits', digitQuantities: { '1x1': 41 }, remainderMode: 'mixed' } }, 33, true);
assert.equal(mixedRepeatedDivision.length, 41);
assert(Math.abs(mixedRepeatedDivision.filter(question => question.remainder === 0).length - mixedRepeatedDivision.filter(question => question.remainder > 0).length) <= 1, 'la repeticiÃ³n permitida conserva el reparto equilibrado');
const mixedCapacityLimitedDivision = make({ div: { qty: 250, divisorMode: 'specific', divisors: [99], dividendDigits: 3, remainderMode: 'mixed' } }, 34);
const exactMixedCapacity = mixedCapacityLimitedDivision.filter(question => question.remainder === 0).length;
assert.equal(mixedCapacityLimitedDivision.length, 250);
assert.equal(exactMixedCapacity, 9, 'el grupo exacto se limita a las combinaciones exactas disponibles');
assert.equal(mixedCapacityLimitedDivision.filter(question => question.remainder > 0).length, 250 - exactMixedCapacity, 'la capacidad restante se asigna al grupo con residuo');

assert.throws(() => make({ sub: { digitQuantities: { '1x2': 1 }, borrowMode: 'both' } }), /distribuci.*de cifras inv.*lida/i, 'la resta no acepta minuendo de menos cifras');
assert.throws(() => make({ div: { divisorMode: 'digits', digitQuantities: { '1x2': 1 }, remainderMode: 'exact' } }), /distribuci.*de cifras inv.*lida/i, 'la divisiÃ³n no acepta divisor con mÃ¡s cifras que el dividendo');
assert.throws(() => make({ mult: { mode: 'vertical', digitQuantities: { '2x4': 1 } } }), /distribuciÃ³n de cifras invÃ¡lida/i, 'multiplicador admite hasta tres cifras');
assert.throws(() => make({ add: { digitQuantities: { '2x2': -1 }, carryMode: 'both' } }), /distribuciÃ³n de cifras invÃ¡lida|cantidad activa/i, 'las cantidades no pueden ser negativas');
assert.throws(() => validateMathConfiguration({ modes: ['operations'], operationsModeConfig: { enabledOperations: ['add'], opsConfig: { add: { digitQuantities: { '2x2': 251 }, carryMode: 'both' } } } }), /distribuciÃ³n de cifras invÃ¡lida|250/i, 'la distribuciÃ³n respeta el lÃ­mite del sistema');

console.log('DistribuciÃ³n por cifras exactas: suma/resta totalizan 17 y las cuatro operaciones generan cada combinaciÃ³n solicitada.');
