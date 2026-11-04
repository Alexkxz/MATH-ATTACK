'use strict';

const assert = require('node:assert/strict');
const { calculateMultiplayerPotSettlement } = require('../src/server/ws/multiplayerPotSettlement');

const players = [
  { idx: 0, role: 'host', name: 'Ana' },
  { idx: 1, role: 'guest', name: 'Beto' },
  { idx: 2, role: 'guest', name: 'Caro' },
];
const scores = new Map([[0, { score: 100 }], [1, { score: 50 }], [2, { score: 50 }]]);

const winner = calculateMultiplayerPotSettlement({ players, scores, betAmount: 10 });
assert.equal(winner.pot, 30);
assert.deepEqual([...winner.payouts], [[0, 30]]);

const tie = calculateMultiplayerPotSettlement({
  players,
  scores: new Map([[0, { score: 0 }], [1, { score: 50 }], [2, { score: 50 }]]),
  betAmount: 10,
});
assert.equal(tie.tie, true);
assert.deepEqual([...tie.payouts], [[1, 15], [2, 15]]);

const oddTie = calculateMultiplayerPotSettlement({
  players: [{ idx: 0 }, { idx: 1 }, { idx: 2 }],
  scores: new Map([[0, { score: 5 }], [1, { score: 5 }], [2, { score: 0 }]]),
  betAmount: 11,
});
assert.deepEqual([...oddTie.payouts], [[0, 17], [1, 16]], 'la moneda sobrante va al primero en entrar entre los empatados');

const hostAbandoned = calculateMultiplayerPotSettlement({
  players,
  scores,
  betAmount: 10,
  abandonedPlayerIdx: 0,
  abandonedHost: true,
});
assert.deepEqual([...hostAbandoned.payouts], [[1, 15], [2, 15]], 'el anfitrión que abandona no cobra y los siguientes empatados comparten el bote');
assert.equal(hostAbandoned.hostPenalty, 10, 'la penalización adicional equivale a la apuesta');

const guestAbandoned = calculateMultiplayerPotSettlement({
  players,
  scores,
  betAmount: 10,
  abandonedPlayerIdx: 1,
});
assert.equal(guestAbandoned.hostPenalty, 0, 'un invitado no paga penalización extra');
assert.equal(guestAbandoned.pot, 30, 'su apuesta perdida permanece en el bote');

const unpaidHostAbandoned = calculateMultiplayerPotSettlement({
  players,
  scores,
  betAmount: 10,
  paidPlayerIdxs: new Set(),
  abandonedPlayerIdx: 0,
  abandonedHost: true,
});
assert.equal(unpaidHostAbandoned.pot, 0);
assert.equal(unpaidHostAbandoned.hostPenalty, 20, 'si aún no se había descontado la apuesta, cobra apuesta y penalización');

console.log('check-multiplayer-pot-settlement: OK');
