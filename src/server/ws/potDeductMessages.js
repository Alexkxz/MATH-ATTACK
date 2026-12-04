'use strict';

function createPotDeductMessages({ wsContext, findPlayerByName, findPlayerById, findPlayerByAccountId, ensurePlayerExperience, logAureosTx, L, onDeduct }) {
  const economy = wsContext.economy;
  const { loadPlayers, savePlayers } = economy.persistence;
  const idempotency = economy.idempotency;

  function handlePotDeduct(ws, message) {
    const resultType=message.resultType==='arcade_game_start_result'?'arcade_game_start_result':'pot_deduct_result';
    const resultExtra=message.requestId?{requestId:String(message.requestId)}:{};
    const getArcadeExtra=()=>{
      if(resultType!=='arcade_game_start_result')return {};
      const extra=typeof message.getResultExtra==='function'?message.getResultExtra():message.gameToken?{gameToken:String(message.gameToken)}:{};
      return extra&&typeof extra==='object'?extra:{};
    };
    const playerName = ws.playerName || String(message.name||'').trim();
    if (!playerName || !message.amount) return false;
    if (message.id && idempotency?.hasPotDeductId?.(message.id)) {
      const players=loadPlayers();
      const accountPlayerId=message.accountPlayerId||ws._studentAccountPlayerId;
      const player=accountPlayerId
        ?((findPlayerByAccountId&&findPlayerByAccountId(players,accountPlayerId))||(findPlayerById&&findPlayerById(players,accountPlayerId)))
        :findPlayerByName(players,playerName);
      economy.send(ws,{type:resultType,...resultExtra,...(player?getArcadeExtra():{}),ok:!!player,duplicate:true,aureos:Number(player?.aureos)||0,amount:Math.max(0,Math.floor(Number(message.amount)||0))});
      return true;
    }
    const players = loadPlayers();
    const accountPlayerId=message.accountPlayerId||ws._studentAccountPlayerId;
    const player = accountPlayerId
      ?((findPlayerByAccountId&&findPlayerByAccountId(players,accountPlayerId))||(findPlayerById&&findPlayerById(players,accountPlayerId)))
      :findPlayerByName(players, playerName);
    if (!player) {
      economy.send(ws, { type: resultType,...resultExtra,ok: false, error: 'Jugador no encontrado' });
      return true;
    }
    ensurePlayerExperience(player);
    const cost = Math.max(0, Math.floor(message.amount));
    if ((player.aureos || 0) < cost) {
      economy.send(ws, { type: resultType,...resultExtra,ok: false, error: 'Áureos insuficientes', aureos: player.aureos || 0 });
      return true;
    }
    const before = { ...player };
    player.aureos = (player.aureos || 0) - cost;
    try {
      savePlayers(players);
    } catch (error) {
      Object.keys(player).forEach(key => delete player[key]);
      Object.assign(player, before);
      throw error;
    }
    const reason=message.reason==='juego_arcade'?'juego_arcade':'apuesta_jugada';
    logAureosTx(player, -cost, reason);
    if (message.id && idempotency?.markPotDeductId) idempotency.markPotDeductId(message.id);
    onDeduct?.(ws, message, player, cost);
    L.game(`${playerName} ${reason==='juego_arcade'?'pagó un juego arcade':'apostó'} ${cost} Áureos — quedan ${player.aureos}`);
    economy.send(ws, { type: resultType,...resultExtra,...getArcadeExtra(),ok: true, aureos: player.aureos, amount: cost });
    return true;
  }

  return Object.freeze({ handlePotDeduct });
}

module.exports = { createPotDeductMessages };
