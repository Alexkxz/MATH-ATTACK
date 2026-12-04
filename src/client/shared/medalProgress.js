/** @typedef {import('../ranking-ui/src/types/ranking').RankingRow} RankingRow */

(function installMedalProgress(root) {
const MEDAL_MODES = [
  { id: 'free', label: 'Libre', sheetKey: 'free' },
  { id: 'timed', label: 'Tiempo', sheetKey: 'timed' },
  { id: 'lives', label: 'Vida', sheetKey: 'lives' },
  { id: 'countdown', label: 'Contrarreloj', sheetKey: 'countdown' },
  { id: 'streak', label: 'Racha', sheetKey: 'streak' },
  { id: 'survival', label: 'Supervivencia', sheetKey: 'survival' },
  { id: 'bot', label: 'Bot', sheetKey: 'bot' },
  { id: 'operations', label: 'Operaciones' },
  { id: 'problems', label: 'Problemas', sheetKey: 'problems' },
];

const MEDAL_PROBLEM_MODALITIES = [
  { id: 'keywords', label: 'Palabras clave' },
  { id: 'operation', label: 'Operaciones' },
  { id: 'complete', label: 'Completo' },
];

const MEDAL_TIERS = [
  { id: 'bronze', name: 'Bronce', range: '80–85.9 %', min: 80, row: 0 },
  { id: 'silver', name: 'Plata', range: '86–89.9 %', min: 86, row: 1 },
  { id: 'gold', name: 'Oro', range: '90 % o más', min: 90, row: 2 },
];

const MEDAL_WINDOW_SIZE = 3;
const MEDAL_POINTS = { bronze: 1, silver: 2, gold: 3 };
const MEDAL_OPERATION_THRESHOLDS = { bronze: 20, silver: 40, gold: 80 };
function getDefaultProblemBankIds() {
  if (typeof module === 'undefined' || !module.exports || typeof require !== 'function') return [];
  try {
    const fs = require('node:fs');
    const path = require('node:path');
    const file = process.env.MATH_ATTACK_PROBLEMS_FILE || path.resolve(__dirname, '../../../data/problemas.json');
    const bank = JSON.parse(fs.readFileSync(file, 'utf8'));
    return [...new Set((Array.isArray(bank) ? bank : []).map(item => String(item?.id || '').trim()).filter(Boolean))];
  } catch {
    return [];
  }
}

/** @param {RankingRow} row */
function getMedalRankingTimestamp(row) {
  const explicit = Date.parse(row.publishedAt || row.createdAt || '');
  if (Number.isFinite(explicit)) return explicit;

  const date = String(row.date || '').match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (date) {
    const time = String(row.time || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?$/i);
    let hour = time ? Number(time[1]) : 0;
    if (time?.[4]) {
      hour %= 12;
      if (/^p/i.test(time[4])) hour += 12;
    }
    return new Date(
      Number(date[3]), Number(date[2]) - 1, Number(date[1]), hour,
      Number(time?.[2] || 0), Number(time?.[3] || 0),
    ).getTime();
  }

  const parsedDate = Date.parse(row.date || '');
  if (Number.isFinite(parsedDate)) return parsedDate;
  const numericId = Number(row.id);
  return Number.isFinite(numericId) ? numericId : 0;
}

/** @param {RankingRow} row @param {string} operation */
function getOperationCounts(row, operation) {
  const stat = row.tblResults?.[operation];
  let correct = Math.max(0, Number(stat?.correct) || 0);
  let wrong = Math.max(0, Number(stat?.wrong) || 0);
  let timeout = Math.max(0, Number(stat?.timeout) || 0);
  let total = Math.max(0, Number(stat?.total) || 0);

  if (!total || (!correct && !wrong && !timeout)) {
    const details = Array.isArray(row.questionDetail?.[operation]) ? row.questionDetail[operation] : [];
    if (details.length) {
      correct = details.filter((item) => item.status === 'correct').length;
      wrong = details.filter((item) => item.status === 'wrong').length;
      timeout = details.filter((item) => item.status === 'timeout').length;
      total = details.length;
    }
  }

  total = Math.max(total, correct + wrong + timeout);
  return total > 0 ? { correct: Math.min(correct, total), total } : null;
}

/**
 * Get add/subtract results for the configured operand digit count.
 * tableDetail is keyed by the first operand, whose digit count matches selectedCifras.
 * questionDetail provides a fallback for rows without aggregated table details.
 * @param {RankingRow} row
 * @param {string} operation
 * @param {number} digits
 */
function getOperationDigitCounts(row, operation, digits) {
  const tableDetails = row.tableDetail?.[operation];
  const grouped = { correct: 0, wrong: 0, timeout: 0, total: 0 };
  if (tableDetails && typeof tableDetails === 'object') {
    Object.entries(tableDetails).forEach(([operand, value]) => {
      const number = Math.abs(Number(operand));
      if (!Number.isFinite(number) || String(Math.trunc(number)).length !== digits) return;
      const correct = Math.max(0, Number(value?.correct) || 0);
      const wrong = Math.max(0, Number(value?.wrong) || 0);
      const timeout = Math.max(0, Number(value?.timeout) || 0);
      grouped.correct += correct;
      grouped.wrong += wrong;
      grouped.timeout += timeout;
      grouped.total += Math.max(Number(value?.total) || 0, correct + wrong + timeout);
    });
  }

  if (grouped.total > 0) {
    return { correct: Math.min(grouped.correct, grouped.total), total: grouped.total };
  }

  const details = Array.isArray(row.questionDetail?.[operation]) ? row.questionDetail[operation] : [];
  const matching = details.filter((item) => {
    const operand = Math.abs(Number(item.a ?? item.table));
    return Number.isFinite(operand) && String(Math.trunc(operand)).length === digits;
  });
  if (!matching.length) return null;

  const correct = matching.filter((item) => item.status === 'correct').length;
  return { correct, total: matching.length };
}

/** @param {number} accuracy */
function getMedalTier(accuracy) {
  if (!Number.isFinite(accuracy) || accuracy < 80) return null;
  for (let index = MEDAL_TIERS.length - 1; index >= 0; index -= 1) {
    if (accuracy >= MEDAL_TIERS[index].min) return MEDAL_TIERS[index];
  }
  return null;
}

/**
 * Calculate the current medal for one student's operation and game type.
 * A mixed-operation match contributes once to each operation it contains.
 * Timeouts count as questions in the denominator and therefore are not correct answers.
 *
 * @param {RankingRow[]} games
 * @param {string} studentName
 * @param {string} gameType
 * @param {string} operation
 */
function getRecentMedalProgress(games, studentName, gameType, operation, digits = null) {
  const normalizedName = String(studentName || '').trim().toLocaleLowerCase();
  const getCounts = digits === null ? row => getOperationCounts(row, operation) : row => getOperationDigitCounts(row, operation, digits);
  const recentGames = (Array.isArray(games) ? games : [])
    .filter((row) => {
      if (String(row.name || '').trim().toLocaleLowerCase() !== normalizedName) return false;
      if (row.isExam || row.publicationType === 'official_exam' || row.rankingPublicationId || row.complete === false || row.gameMode !== 'solo' || row.gameType !== gameType) return false;
      if (row.setupMode && !['solo', 'individual'].includes(row.setupMode)) return false;
      return !!getCounts(row);
    })
    .sort((a, b) => getMedalRankingTimestamp(b) - getMedalRankingTimestamp(a))
    .slice(0, MEDAL_WINDOW_SIZE)
    .map((row) => getCounts(row))
    .filter(Boolean);

  const correct = recentGames.reduce((sum, counts) => sum + counts.correct, 0);
  const total = recentGames.reduce((sum, counts) => sum + counts.total, 0);
  const accuracy = total ? (correct / total) * 100 : null;
  const gameCount = recentGames.length;
  const ready = gameCount >= MEDAL_WINDOW_SIZE;

  return {
    gameCount,
    gamesRequired: MEDAL_WINDOW_SIZE,
    correct,
    total,
    accuracy,
    tier: ready && accuracy !== null ? getMedalTier(accuracy) : null,
    ready,
  };
}

function getOperationsMedalProgress(games, studentName, operation) {
  const normalizedName = String(studentName || '').trim().toLocaleLowerCase();
  const seen = new Set();
  let correct = 0;
  (Array.isArray(games) ? games : []).forEach(row => {
    if (String(row.name || '').trim().toLocaleLowerCase() !== normalizedName) return;
    if (row.isExam || row.publicationType === 'official_exam' || row.rankingPublicationId || row.complete === false || row.setupMode !== 'operations') return;
    const id = row.id == null ? null : String(row.id);
    if (id && seen.has(id)) return;
    const counts = getOperationCounts(row, operation);
    if (!counts) return;
    if (id) seen.add(id);
    correct += counts.correct;
  });
  const tier = correct >= MEDAL_OPERATION_THRESHOLDS.gold ? MEDAL_TIERS[2]
    : correct >= MEDAL_OPERATION_THRESHOLDS.silver ? MEDAL_TIERS[1]
      : correct >= MEDAL_OPERATION_THRESHOLDS.bronze ? MEDAL_TIERS[0] : null;
  const nextThreshold = tier?.id === 'gold' ? MEDAL_OPERATION_THRESHOLDS.gold
    : tier?.id === 'silver' ? MEDAL_OPERATION_THRESHOLDS.gold
      : tier?.id === 'bronze' ? MEDAL_OPERATION_THRESHOLDS.silver : MEDAL_OPERATION_THRESHOLDS.bronze;
  return { correct, tier, nextThreshold, totalThreshold: MEDAL_OPERATION_THRESHOLDS.gold };
}

function getProblemMedalProgress(games, studentName, modality, problemBankIds = null) {
  const normalizedName = String(studentName || '').trim().toLocaleLowerCase();
  const sourceIds = Array.isArray(problemBankIds) ? problemBankIds : getDefaultProblemBankIds();
  const bankIds = [...new Set(sourceIds.map(item => String(typeof item === 'object' ? item?.id : item || '').trim()).filter(Boolean))];
  const bank = new Set(bankIds);
  const correctIds = new Set();
  (Array.isArray(games) ? games : []).forEach(row => {
    if (String(row.name || '').trim().toLocaleLowerCase() !== normalizedName) return;
    if (row.isExam || row.publicationType === 'official_exam' || row.rankingPublicationId || row.complete === false || row.setupMode !== 'problems') return;
    const result = row.problemResults;
    if (!result || Number(result.progressVersion) < 2 || result.modality !== modality) return;
    for (const item of Array.isArray(result.items) ? result.items : []) {
      const id = String(item?.problemId || '').trim();
      if (!id || !bank.has(id)) continue;
      const correct = modality === 'complete'
        ? item.completed === true && item.identificationCorrect === true && item.solvingAttempted === true
        : item.identificationCorrect === true;
      if (correct) correctIds.add(id);
    }
  });
  const correct = correctIds.size;
  const total = bankIds.length;
  const bronzeThreshold = total ? Math.ceil(total / 3) : 0;
  const silverThreshold = total ? Math.ceil((total * 2) / 3) : 0;
  const tier = !total ? null : correct >= total ? MEDAL_TIERS[2]
    : correct >= silverThreshold ? MEDAL_TIERS[1]
      : correct >= bronzeThreshold ? MEDAL_TIERS[0] : null;
  const nextThreshold = tier?.id === 'gold' ? total
    : tier?.id === 'silver' ? total
      : tier?.id === 'bronze' ? silverThreshold : bronzeThreshold;
  return {
    correct,
    total,
    bronzeThreshold,
    silverThreshold,
    nextThreshold,
    tier,
    accuracy: total ? (correct / total) * 100 : null,
    gameCount: correct,
    gamesRequired: total,
    ready: !!tier,
  };
}

function getCurrentMedalPoints(games, studentName, problemBankIds = null) {
  let points = 0;
  for (const mode of MEDAL_MODES.filter(item => !['operations', 'problems'].includes(item.id))) for (const operation of ['+', '\u2212', '\u00d7', '\u00f7']) {
    const sections = operation === '+' || operation === '\u2212' ? [1, 2, 3, 4] : [null];
    for (const digits of sections) {
      const { tier } = getRecentMedalProgress(games, studentName, mode.id, operation, digits);
      points += MEDAL_POINTS[tier?.id] || 0;
    }
  }
  for (const operation of ['+', '\u2212', '\u00d7', '\u00f7']) {
    const { tier } = getOperationsMedalProgress(games, studentName, operation);
    points += MEDAL_POINTS[tier?.id] || 0;
  }
  for (const modality of MEDAL_PROBLEM_MODALITIES) {
    const { tier } = getProblemMedalProgress(games, studentName, modality.id, problemBankIds);
    points += MEDAL_POINTS[tier?.id] || 0;
  }
  return points;
}

function getMedalLevel(points) { return Math.floor(Math.max(0, Number(points) || 0) / 5); }

const api = { MEDAL_MODES, MEDAL_PROBLEM_MODALITIES, MEDAL_TIERS, MEDAL_WINDOW_SIZE, MEDAL_POINTS, MEDAL_OPERATION_THRESHOLDS, getMedalRankingTimestamp, getMedalTier, getOperationDigitCounts, getRecentMedalProgress, getOperationsMedalProgress, getProblemMedalProgress, getRecentProblemMedalProgress: getProblemMedalProgress, getDefaultProblemBankIds, getCurrentMedalPoints, getMedalLevel };
if (root) root.MATH_ATTACK_MEDAL_PROGRESS = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
