'use strict';

function settleStealPenalty(players, scores, playerIdx) {
  const slots = Array.isArray(players) ? players : [];
  const scoreMap = scores instanceof Map ? scores : new Map();
  const score = Math.max(0, Math.floor(Number(scoreMap.get(playerIdx)?.score) || 0));
  const stolen = Math.floor(score / 4);
  const rivals = slots.filter(slot => Number(slot.idx) !== Number(playerIdx)).sort((a, b) => Number(a.idx) - Number(b.idx));
  const shares = {};
  const updatedScores = { [playerIdx]: score - stolen };
  rivals.forEach((slot, index) => {
    const idx = Number(slot.idx);
    const share = rivals.length ? Math.floor(stolen / rivals.length) + (index < stolen % rivals.length ? 1 : 0) : 0;
    shares[idx] = share;
    updatedScores[idx] = Math.max(0, Math.floor(Number(scoreMap.get(idx)?.score) || 0)) + share;
  });
  return { stolen, scores: updatedScores, shares };
}

module.exports = { settleStealPenalty };
