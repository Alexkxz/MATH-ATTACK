'use strict';

const { publicQuestion } = require('./studentTestFlowService');

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function createStudentAttemptView(attempt, test, now = Date.now) {
  const configurationSnapshot = attempt.configurationSnapshot ? clone(attempt.configurationSnapshot) : null;
  if (configurationSnapshot) {
    delete configurationSnapshot.rewards;
    if (configurationSnapshot.problemConfig) delete configurationSnapshot.problemConfig.frozenProblems;
    if (configurationSnapshot.numberSenseConfig) delete configurationSnapshot.numberSenseConfig.frozenQuestions;
  }
  const progress = { ...(attempt.progress || {}) };
  progress.questions = Array.isArray(attempt.progress?.questions)
    ? attempt.progress.questions.map(publicQuestion)
    : [];
  if (attempt.status === 'in_progress' && attempt.progress?.timeSavedAt) {
    const elapsed = Math.max(0, (now() - Date.parse(attempt.progress.timeSavedAt)) / 1000);
    progress.timeLeft = Math.max(0, (Number(attempt.progress.timeLeft) || 0) - elapsed);
    progress.questionElapsedMs = Math.max(0, (Number(attempt.progress.questionElapsedMs) || 0) + elapsed * 1000);
    progress.globalRemainingMs = Math.max(0, (Number(attempt.progress.globalRemainingMs) || 0) - elapsed * 1000);
    const mode=progress.currentActivityMode||progress.currentQuestionMode,setting=configurationSnapshot?.modeTiming?.[mode];
    if(setting?.type==='mode'&&progress.modeRemainingMs&&Number.isFinite(Number(progress.modeRemainingMs[mode])))progress.modeRemainingMs[mode]=Math.max(0,Number(progress.modeRemainingMs[mode])-elapsed*1000);
  }
  return {
    ...attempt,
    configurationSnapshot,
    progress,
    test: { testId: test.testId, title: test.title, description: test.description, status: test.status },
  };
}

module.exports = { createStudentAttemptView };
