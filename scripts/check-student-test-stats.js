'use strict';
const assert = require('node:assert/strict');
const { createStudentTestStatsService } = require('../src/server/exams/studentTestStatsService');

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const root = { tests: [], attempts: [], results: [] };
for (let index = 0; index < 7; index++) {
  const testId = `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
  root.tests.push({ testId, title: `Evaluación ${index + 1}`, folio: String(index + 1).padStart(4, '0') });
  const oldId = `10000000-0000-4000-8000-${String(index * 2 + 1).padStart(12, '0')}`;
  const lastId = `10000000-0000-4000-8000-${String(index * 2 + 2).padStart(12, '0')}`;
  root.attempts.push(
    { attemptId: oldId, testId, accountPlayerId: owner, status: 'finished', startedAt: `2026-01-0${index + 1}T10:00:00.000Z` },
    { attemptId: lastId, testId, accountPlayerId: owner, status: 'finished', startedAt: `2026-01-0${index + 2}T10:00:00.000Z` }
  );
  root.results.push(
    { attemptId: oldId, testId, accountPlayerId: owner, complete: true, correct: 9, incorrect: 1, timeout: 0, total: 10, score: 900, completedAt: `2026-01-0${index + 1}T10:01:00.000Z` },
    { attemptId: lastId, testId, accountPlayerId: owner, complete: true, correct: 4, incorrect: 5, timeout: 1, total: 10, score: 400, duration: 60000, completedAt: `2026-01-0${index + 2}T10:01:00.000Z` }
  );
}
root.tests.push({ testId: '00000000-0000-4000-8000-000000000099', title: 'No mostrar futuro' });
root.attempts.push({ attemptId: '10000000-0000-4000-8000-000000000099', testId: '00000000-0000-4000-8000-000000000099', accountPlayerId: owner, status: 'incomplete' });
root.results.push({ attemptId: '10000000-0000-4000-8000-000000000099', testId: '00000000-0000-4000-8000-000000000099', accountPlayerId: owner, complete: true, correct: 10, total: 10, completedAt: '2026-02-01T00:00:00.000Z' });
root.attempts.push({ attemptId: '20000000-0000-4000-8000-000000000001', testId: root.tests[0].testId, accountPlayerId: other, status: 'finished' });
root.results.push({ attemptId: '20000000-0000-4000-8000-000000000001', testId: root.tests[0].testId, accountPlayerId: other, complete: true, correct: 10, total: 10, completedAt: '2026-03-01T00:00:00.000Z' });
const result = createStudentTestStatsService({ loadRoot: () => root }).listRecentFinished(owner);
assert.equal(result.tests.length, 5);
assert.equal(result.count, 5);
assert.ok(result.tests.every(item => item.correct === 4 && item.attemptNumber === 2));
assert.ok(result.tests.every(item => item.score === 400 && item.scoreUnit === 'puntos'));
assert.equal(result.averagePercent, 40);
assert.ok(result.tests.every(item => item.testId !== root.tests.at(-1).testId));
assert.ok(result.tests.every(item => !('questions' in item) && !('answers' in item)));
console.log('check-student-test-stats: 7 assertions aprobadas.');
