'use strict';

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

    const latestByTest = new Map();
    for (const result of results) {
      const attempt = attemptsById.get(result.attemptId);
      if (!attempt || result.testId !== attempt.testId) continue;
      const prior = latestByTest.get(result.testId);
      if (!prior || Date.parse(result.completedAt || '') > Date.parse(prior.result.completedAt || '')) {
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
        percent: total ? correct / total * 100 : null,
        score: Number(pair.result.score) || 0,
        scoreUnit: 'puntos',
        duration: Math.max(0, Number(pair.result.duration) || 0)
      };
    }).filter(row => row.percent !== null)
      .sort((left, right) => Date.parse(right.completedAt || '') - Date.parse(left.completedAt || ''))
      .slice(0, Math.max(1, Math.min(Number(limit) || 5, 5)));

    return {
      tests: rows,
      count: rows.length,
      averagePercent: rows.length ? rows.reduce((sum, row) => sum + row.percent, 0) / rows.length : null
    };
  }

  return { listRecentFinished };
}

module.exports = { createStudentTestStatsService };
