'use strict';

function calculateMultiplayerPotSettlement({ players, scores, betAmount, paidPlayerIdxs, abandonedPlayerIdx = null, abandonedHost = false }) {
  const stake = Math.floor(Number(betAmount) || 0);
  if (stake <= 0 || !Array.isArray(players) || players.length < 2) return null;
  const paid = paidPlayerIdxs instanceof Set ? paidPlayerIdxs : new Set(paidPlayerIdxs || players.map(player => player.idx));
  const contributors = players.filter(player => paid.has(player.idx));
  if (!contributors.length && !abandonedHost) return null;

  const excludedIdx = abandonedPlayerIdx == null ? null : Number(abandonedPlayerIdx);
  const eligible = (contributors.length ? contributors : players).filter(player => player.idx !== excludedIdx);
  const ranking = eligible.map(player => ({
    player,
    score: Math.max(0, Number(scores?.get?.(player.idx)?.score ?? scores?.[player.idx]?.score ?? 0) || 0),
  })).sort((a, b) => b.score - a.score || a.player.idx - b.player.idx);
  if (!ranking.length) return null;

  const topScore = ranking[0].score;
  const winners = ranking.filter(entry => entry.score === topScore);
  const pot = contributors.length * stake;
  const baseShare = Math.floor(pot / winners.length);
  let remainder = pot - baseShare * winners.length;
  const payouts = new Map(winners.map(entry => [entry.player.idx, baseShare]));
  for (const entry of winners) {
    if (remainder <= 0) break;
    payouts.set(entry.player.idx, payouts.get(entry.player.idx) + 1);
    remainder -= 1;
  }

  return Object.freeze({
    pot,
    winners: winners.map(entry => entry.player.idx),
    payouts,
    tie: winners.length > 1,
    abandonedPlayerIdx: excludedIdx,
    hostPenalty: abandonedHost ? stake * (paid.has(excludedIdx) ? 1 : 2) : 0,
  });
}

module.exports = { calculateMultiplayerPotSettlement };
