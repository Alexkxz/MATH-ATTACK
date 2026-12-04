'use strict';

const assert = require('node:assert/strict');
const { getMedalTier, getOperationDigitCounts, getRecentMedalProgress, getOperationsMedalProgress, getProblemMedalProgress, getCurrentMedalPoints, getMedalLevel, MEDAL_WINDOW_SIZE } = require('../src/client/shared/medalProgress.js');

function game(id, options = {}) {
  const operation = options.operation || '×';
  const total = options.total ?? 10;
  const correct = options.correct ?? 9;
  return {
    id,
    name: options.name || 'Ana',
    createdAt: new Date(1_800_000_000_000 + id * 1000).toISOString(),
    gameMode: options.gameMode || 'solo',
    setupMode: options.setupMode || 'solo',
    gameType: options.gameType || 'free',
    complete: options.complete ?? true,
    isExam: options.isExam ?? false,
    tableDetail: options.tableDetail || {},
    questionDetail: options.questionDetail || {},
    tblResults: options.tblResults || {
      [operation]: { correct, wrong: Math.max(0, total - correct), timeout: 0, total },
    },
  };
}

function problemGame(id, modality, correct = 9, total = 10, options = {}) {
  return {
    id,
    name: options.name || 'Ana',
    createdAt: new Date(1_800_100_000_000 + id * 1000).toISOString(),
    gameMode: 'solo',
    setupMode: 'problems',
    complete: options.complete ?? true,
    isExam: options.isExam ?? false,
    problemResults: { progressVersion: 2, modality, attemptedCount: total, firstTryCorrectCount: correct },
  };
}

assert.equal(MEDAL_WINDOW_SIZE, 3, 'la ventana de cálculo debe ser de tres partidas');
assert.equal(getMedalTier(79.99), null, 'por debajo de 80% no corresponde medalla');
assert.equal(getMedalTier(80).id, 'bronze', '80% debe ser bronce');
assert.equal(getMedalTier(85.99).id, 'bronze', 'hasta antes de 86% debe ser bronce');
assert.equal(getMedalTier(86).id, 'silver', '86% debe ser plata');
assert.equal(getMedalTier(89.99).id, 'silver', 'hasta antes de 90% debe ser plata');
assert.equal(getMedalTier(90).id, 'gold', '90% debe ser oro');

const twoGames = Array.from({ length: 2 }, (_, index) => game(index + 1));
const beforeThree = getRecentMedalProgress(twoGames, 'ana', 'free', '×');
assert.equal(beforeThree.gameCount, 2, 'debe contar partidas válidas de la operación y modo elegidos');
assert.equal(beforeThree.ready, false, 'no se otorga acabado antes de tres partidas');
assert.equal(beforeThree.tier, null, 'antes de tres partidas el acabado debe permanecer vacío');

const lastThree = Array.from({ length: 3 }, (_, index) => game(index + 1, { correct: 9, total: 10 }));
lastThree.push(game(-1, { correct: 0, total: 10 })); // La partida vieja debe quedar fuera de la ventana.
const currentGold = getRecentMedalProgress(lastThree, 'ana', 'free', '×');
assert.equal(currentGold.gameCount, 3, 'solo debe usar las tres partidas más recientes');
assert.equal(currentGold.correct, 27, 'no debe incluir el resultado antiguo');
assert.equal(currentGold.total, 30, 'debe ponderar por el número de preguntas respondidas');
assert.equal(currentGold.tier.id, 'gold', '90% combinado debe dar oro');

const recalculatedBronze = getRecentMedalProgress(
  [...lastThree, game(7, { correct: 7, total: 10 })], 'ana', 'free', '×',
);
assert.equal(recalculatedBronze.accuracy, 83.33333333333334, 'debe recalcular con la nueva ventana móvil de tres');
assert.equal(recalculatedBronze.tier.id, 'bronze', 'la medalla debe poder bajar de oro a bronce');

const filters = [
  game(1, { name: 'Luis' }),
  game(2, { gameType: 'timed' }),
  game(3, { gameMode: 'duel' }),
  game(4, { setupMode: 'operations' }),
  game(5, { isExam: true }),
  game(6, { complete: false }),
  game(7, { tblResults: { '+': { correct: 9, wrong: 1, timeout: 0, total: 10 } } }),
];
const filtered = getRecentMedalProgress(filters, 'Ana', 'free', '×');
assert.equal(filtered.gameCount, 0, 'debe excluir otros alumnos, modos, pruebas, checkpoints y operaciones');

const mixed = game(10, {
  tblResults: {
    '+': { correct: 9, wrong: 1, timeout: 0, total: 10 },
    '×': { correct: 8, wrong: 2, timeout: 0, total: 10 },
  },
});
assert.equal(getRecentMedalProgress([mixed], 'Ana', 'free', '+').gameCount, 1, 'una partida mixta cuenta para cada operación presente');

const digitGames = [
  ...Array.from({ length: 3 }, (_, index) => game(index + 1, {
    tableDetail: { '+': { [String(index + 1)]: { correct: 9, wrong: 1, total: 10 } } },
  })),
  ...Array.from({ length: 7 }, (_, index) => game(index + 6, {
    tableDetail: { '+': { [String(index + 10)]: { correct: index < 2 ? 0 : 8, wrong: index < 2 ? 10 : 2, total: 10 } } },
  })),
];
const oneDigit = getRecentMedalProgress(digitGames, 'Ana', 'free', '+', 1);
assert.equal(oneDigit.gameCount, 3, 'la medalla de una cifra debe contar solo partidas con operandos de una cifra');
assert.equal(oneDigit.tier.id, 'gold', 'una cifra debe conservar su propio promedio oro');
const twoDigits = getRecentMedalProgress(digitGames, 'Ana', 'free', '+', 2);
assert.equal(twoDigits.gameCount, 3, 'la medalla de dos cifras debe usar tres partidas que sí practicaron dos cifras');
assert.equal(twoDigits.accuracy, 80, 'el promedio de dos cifras debe excluir sus partidas antiguas fuera de ventana');
assert.equal(twoDigits.tier.id, 'bronze', 'dos cifras puede tener un acabado distinto de una cifra');
assert.equal(getOperationDigitCounts(game(20, {
  questionDetail: { '+': [
    { a: 1234, status: 'correct' },
    { a: 12, status: 'wrong' },
    { a: 999, status: 'timeout' },
  ] },
}), '+', 4).correct, 1, 'questionDetail permite recuperar el nivel de cuatro cifras sin tableDetail');
assert.equal(getOperationDigitCounts(game(21), '+', 3), null, 'no debe inferir cifras cuando la partida no guardó desglose');

assert.deepEqual([0, 4, 5, 9, 10, 15].map(getMedalLevel), [0, 0, 1, 1, 2, 3], 'cada cinco puntos actuales suben un nivel, comenzando en nivel cero');
const pointsGames = Array.from({ length: 5 }, (_, index) => game(index + 30, {
  gameType: 'free', op: '×', correct: 9, wrong: 1, total: 10,
}));
assert.equal(getCurrentMedalPoints(pointsGames, 'Ana'), 3, 'tres partidas al 90% otorgan oro solo en el modo y operación logrados');
const lowerRecent = Array.from({ length: 5 }, (_, index) => game(index + 31, {
  gameType: 'free', operation: '×', correct: 8, total: 10,
}));
assert.equal(getCurrentMedalPoints(lowerRecent, 'Ana'), 1, 'la medalla vigente se recalcula con la ventana móvil, sin acumular medallas anteriores');
assert.equal(getCurrentMedalPoints([], 'Ana'), 0, 'sin medallas vigentes el nivel comienza en cero');
const testBank = ["p1", "p2", "p3", "p4", "p5", "p6"];
function savedProblem(id, modality, items, options = {}) {
  return { id: "problem-" + id, name: options.name || "Ana", setupMode: "problems", complete: options.complete ?? true, isExam: options.isExam ?? false, problemResults: { progressVersion: 2, modality, items } };
}
function solvedItems(ids, modality, options = {}) {
  return ids.map(id => ({ problemId: id, completed: options.completed ?? true, identificationCorrect: options.identificationCorrect ?? true, solvingAttempted: modality === "complete" ? (options.solvingAttempted ?? true) : false, solvingCorrect: modality === "complete" ? (options.solvingCorrect ?? true) : false }));
}
const keywordGames = [savedProblem(1, "keywords", solvedItems(["p1", "p2"], "keywords")), savedProblem(2, "keywords", solvedItems(["p1", "p2"], "keywords"))];
const bronzeProblems = getProblemMedalProgress(keywordGames, "Ana", "keywords", testBank);
assert.equal(bronzeProblems.correct, 2, "cuenta IDs unicos, no partidas repetidas");
assert.equal(bronzeProblems.bronzeThreshold, 2, "un tercio de seis son dos problemas");
assert.equal(bronzeProblems.tier.id, "bronze", "2/6 concede bronce");
const silverProblems = getProblemMedalProgress([...keywordGames, savedProblem(3, "keywords", solvedItems(["p3", "p4"], "keywords"))], "Ana", "keywords", testBank);
assert.equal(silverProblems.tier.id, "silver", "4/6 concede plata");
const goldProblems = getProblemMedalProgress([...keywordGames, savedProblem(4, "keywords", solvedItems(["p3", "p4", "p5", "p6"], "keywords"))], "Ana", "keywords", testBank);
assert.equal(goldProblems.tier.id, "gold", "6/6 concede oro");
assert.equal(getProblemMedalProgress([...keywordGames, savedProblem(5, "operation", solvedItems(["p1", "p2"], "operation"))], "Ana", "operation", testBank).correct, 2, "las modalidades guardan progreso independiente");
assert.equal(getProblemMedalProgress([savedProblem(6, "complete", solvedItems(["p1", "p2"], "complete", { solvingAttempted: false }))], "Ana", "complete", testBank).correct, 0, "Completo exige resolver ambas etapas");
assert.equal(getProblemMedalProgress([savedProblem(61, "complete", solvedItems(["p1"], "complete", { solvingCorrect: false }))], "Ana", "complete", testBank).correct, 1, "Completo cuenta la respuesta resuelta aunque haya requerido corregir intentos");
assert.equal(getProblemMedalProgress([savedProblem(7, "keywords", solvedItems(["p1", "old-id"], "keywords"))], "Ana", "keywords", testBank).correct, 1, "IDs que ya no est�n en el banco no cuentan");
assert.equal(getProblemMedalProgress([savedProblem(8, "keywords", solvedItems(["p1"], "keywords"), { complete: false })], "Ana", "keywords", testBank).correct, 0, "partidas incompletas no cuentan");
function operationGame(id, correct, operation = "\u00d7", options = {}) {
  return { id, name: options.name || "Ana", setupMode: "operations", complete: options.complete ?? true, isExam: options.isExam ?? false, tblResults: { [operation]: { correct, wrong: 0, timeout: 0, total: correct } } };
}
assert.equal(getOperationsMedalProgress([operationGame(1, 19)], "Ana", "\u00d7").tier, null, "19 no da bronce");
assert.equal(getOperationsMedalProgress([operationGame(2, 20)], "Ana", "\u00d7").tier.id, "bronze", "20 da bronce");
assert.equal(getOperationsMedalProgress([operationGame(3, 40)], "Ana", "\u00d7").tier.id, "silver", "40 da plata");
assert.equal(getOperationsMedalProgress([operationGame(4, 80)], "Ana", "\u00d7").tier.id, "gold", "80 da oro");
assert.equal(getOperationsMedalProgress([operationGame(5, 80, "\u00d7", { isExam: true })], "Ana", "\u00d7").correct, 0, "examenes no aportan medallas");
assert.equal(getOperationsMedalProgress([operationGame(6, 80, "\u00d7", { complete: false })], "Ana", "\u00d7").correct, 0, "partidas incompletas no cuentan");
const medalsForLevel = [...["+", "\u2212", "\u00d7"].map((op, index) => operationGame(100 + index, 80, op)), savedProblem(100, "keywords", solvedItems(testBank, "keywords"))];
assert.equal(getCurrentMedalPoints(medalsForLevel, "Ana", testBank), 12, "Operaciones y Problemas suman puntos vigentes");
assert.equal(getMedalLevel(getCurrentMedalPoints(medalsForLevel, "Ana", testBank)), 2, "12 puntos equivalen a nivel 2");
console.log("OK: medallas de Operaciones por 20/40/80 aciertos y Problemas por fracciones del banco.");
