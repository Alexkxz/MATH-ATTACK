'use strict';

const { percentOf } = require('../../game/ranking');

// Orden reciente: completedAt, luego finishedAt del intento; valores faltantes/NaN cuentan como 0
// y el empate se resuelve por posicion en root.attempts (mayor indice = mas reciente).
const timeOf = (...values) => { for (const value of values) { const ms = Date.parse(value || ''); if (Number.isFinite(ms)) return ms; } return 0; };

function createStudentTestStatsService({ loadRoot } = {}) {
  if (typeof loadRoot !== 'function') throw Error('loadRoot obligatorio');

  function listRecentFinished(accountPlayerId, limit = 5) {
    if (typeof accountPlayerId !== 'string' || !accountPlayerId) throw Error('alumno invalido');
    const root = loadRoot() || {};
    const tests = new Map((root.tests || []).map(test => [test.testId, test]));
    const attempts = (root.attempts || []).filter(attempt =>
      attempt.accountPlayerId === accountPlayerId && attempt.status === 'finished' &&
      !attempt.deletedAt && !['deleted', 'restarted'].includes(attempt.status)
    );
    const attemptsById = new Map(attempts.map(attempt => [attempt.attemptId, attempt]));
    const results = (root.results || []).filter(result =>
      result.accountPlayerId === accountPlayerId && result.complete === true &&
      attemptsById.has(result.attemptId)
    );

    const order = new Map((root.attempts || []).map((attempt, index) => [attempt.attemptId, index]));
    const rank = (result, attempt) => [timeOf(result.completedAt, attempt.finishedAt), timeOf(attempt.finishedAt), order.get(attempt.attemptId) ?? -1];
    const isNewer = (result, attempt, priorResult, priorAttempt) => {
      const a = rank(result, attempt), b = rank(priorResult, priorAttempt);
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
      return false;
    };
    const latestByTest = new Map();
    for (const result of results) {
      const attempt = attemptsById.get(result.attemptId);
      if (!attempt || result.testId !== attempt.testId) continue;
      const prior = latestByTest.get(result.testId);
      if (!prior || isNewer(result, attempt, prior.result, prior.attempt)) {
        latestByTest.set(result.testId, { result, attempt });
      }
    }

    const rows = [...latestByTest.entries()].map(([testId, pair]) => {
      const test = tests.get(testId);
      const ordered = (root.attempts || [])
        .filter(attempt => attempt.testId === testId && attempt.accountPlayerId === accountPlayerId)
        .sort((left, right) => String(left.startedAt || left.updatedAt || '').localeCompare(String(right.startedAt || right.updatedAt || '')));
      const correct = Math.max(0, Number(pair.result.correct) || 0);
      const total = Math.max(0, Number(pair.result.total) || 0);
      return {
        testId,
        title: String(test?.title || 'Prueba sin título'),
        folio: String(test?.folio || ''),
        completedAt: pair.result.completedAt || pair.attempt.finishedAt || pair.attempt.updatedAt || null,
        attemptNumber: Math.max(1, ordered.findIndex(attempt => attempt.attemptId === pair.attempt.attemptId) + 1),
        correct,
        total,
        incorrect: Math.max(0, Number(pair.result.incorrect) || 0),
        timeout: Math.max(0, Number(pair.result.timeout) || 0),
        percent: total ? percentOf(correct, total) : null,
        score: Number(pair.result.score) || 0,
        scoreUnit: 'puntos',
        duration: Math.max(0, Number(pair.result.duration) || 0),
        _order: order.get(pair.attempt.attemptId) ?? -1
      };
    }).filter(row => row.percent !== null)
      .sort((left, right) => (timeOf(right.completedAt) - timeOf(left.completedAt)) || (right._order - left._order))
      .slice(0, Math.max(1, Math.min(Number(limit) || 5, 5)));

    rows.forEach(row => { delete row._order; });
    return {
      tests: rows,
      count: rows.length,
      averagePercent: rows.length ? rows.reduce((sum, row) => sum + row.percent, 0) / rows.length : null
    };
  }

  return { listRecentFinished };
}

module.exports = { createStudentTestStatsService };
