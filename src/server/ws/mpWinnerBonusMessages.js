'use strict';

function createMpWinnerBonusMessages({ wsContext, findPlayerByName, ensurePlayerExperience, logAureosTx, L, onReward }) {
  const economy = wsContext.economy;
  const { _mpEarnedByGame, _awardedBonusGames, persistence, sendOrQueueMsg } = economy;
  const { loadPlayers, savePlayers } = persistence;

  function handleMpWinnerBonus(ws, message) {
    const winners = Array.isArray(message.winners) ? message.winners : [];
    if (!winners.length || !message.gameId) return false;
    const gameKey = `${ws.roomId || '?'}_${message.gameId}_bonus`;
    if (_awardedBonusGames.has(gameKey)) return false;
    const players = loadPlayers();
    const bonuses = winners.map(name => {
      const earnedKey = `${ws.roomId || '?'}_${message.gameId}_${(name || '').toLowerCase()}`;
      const baseEarned = _mpEarnedByGame.get(earnedKey);
      if (!baseEarned) return null;
      const player = findPlayerByName(players, name || '');
      if (!player) return null;
      const alreadyCredited = Math.round(baseEarned * 1.5);
      const finalEarned = baseEarned * 3;
      return { name, earnedKey, baseEarned, bonus: finalEarned - alreadyCredited, player };
    });
    if (bonuses.some(bonus => !bonus)) return false;
    if (new Set(bonuses.map(bonus => bonus.player)).size !== bonuses.length) return false;
    const before = bonuses.map(({ player }) => ({ player, value: { ...player } }));
    bonuses.forEach(({ baseEarned, bonus, player }) => {
      const baseExperience = ensurePlayerExperience(player);
      player.aureos = (player.aureos || 0) + bonus;
      // Se conserva el bono de experiencia que ya recibían los ganadores.
      player.experiencia = baseExperience + baseEarned;
    });
    try {
      savePlayers(players);
    } catch (error) {
      before.forEach(({ player, value }) => {
        Object.keys(player).forEach(key => delete player[key]);
        Object.assign(player, value);
      });
      throw error;
    }
    bonuses.forEach(({ name, earnedKey, baseEarned, bonus, player }) => {
      logAureosTx(player, bonus, 'bono_ganador_mp');
      _mpEarnedByGame.delete(earnedKey);
      onReward?.(ws,message,name,{winnerBonus:bonus});
      sendOrQueueMsg(name, { type: 'coin_bonus', amount: bonus, total: player.aureos, experiencia: player.experiencia, experience: player.experiencia, gameId: message.gameId });
    });
    _awardedBonusGames.add(gameKey);
    L.game(`Recompensa de ganador (x3 total) completada para [${winners.join(', ')}] en sala [${ws.roomId || '?'}]`);
    return true;
  }

  function handleMpDrawSettlement(ws, message) {
    if (!message.gameId) return false;
    const roomId = String(ws.roomId || '?');
    const room = wsContext.rooms?.get(String(ws.roomId || ''));
    if (!room || room.mpGameMode === 'apuestas') return false;
    const gameKey = `${roomId}_${message.gameId}_bonus`;
    if (_awardedBonusGames.has(gameKey)) return false;
    const slots = room.players || [];
    const players = loadPlayers();
    const adjustments = slots.map(slot => {
      const earnedKey = `${roomId}_${message.gameId}_${String(slot.name || '').toLowerCase()}`;
      const baseEarned = _mpEarnedByGame.get(earnedKey);
      const player = findPlayerByName(players, slot.name || '');
      if (!Number.isFinite(baseEarned) || !player) return null;
      const credited = Math.round(baseEarned * 1.5);
      return { slot, earnedKey, player, delta: baseEarned - credited };
    });
    const payable = adjustments.filter(Boolean);
    if (!payable.length) return false;
    if (new Set(payable.map(item => item.player)).size !== payable.length) return false;
    const before = payable.map(({ player }) => ({ player, value: { ...player } }));
    payable.forEach(({ player, delta }) => { player.aureos = (Number(player.aureos) || 0) + delta; });
    try { savePlayers(players); } catch (error) {
      before.forEach(({ player, value }) => { Object.keys(player).forEach(key => delete player[key]); Object.assign(player, value); });
      throw error;
    }
    payable.forEach(({ slot, earnedKey, player, delta }) => {
      if (delta) logAureosTx(player, delta, 'empate_multijugador');
      _mpEarnedByGame.delete(earnedKey);
      onReward?.(ws, message, slot.name, { winnerBonus: delta, draw: true });
      sendOrQueueMsg(slot.name, { type: 'coin_bonus', amount: delta, total: player.aureos, experiencia: player.experiencia, experience: player.experiencia, gameId: message.gameId, draw: true });
    });
    _awardedBonusGames.add(gameKey);
    L.game(`Empate multijugador: recompensas base restauradas para [${slots.map(slot => slot.name).join(', ')}] en sala [${roomId}]`);
    return true;
  }

  return Object.freeze({ handleMpWinnerBonus, handleMpDrawSettlement });
}

module.exports = { createMpWinnerBonusMessages };
