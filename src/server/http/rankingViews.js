'use strict';

const { buildLegacyIdentityMap, resolveAccountPlayerId } = require('../exams/legacyIdentityAdapter');

// Campos pesados que no viajan en el resumen; se piden aparte en /api/ranking/details.
const DETAIL_FIELDS = ['questionDetail', 'stepErrors'];

function toRankingSummary(row) {
  const summary = { ...row };
  // Si faltan totales por operación se calculan aquí, para que el resumen no dependa del detalle.
  for (const [operation, questions] of Object.entries(row.questionDetail || {})) {
    if (!Array.isArray(questions) || !questions.length || Number(summary.tblResults?.[operation]?.total) > 0) continue;
    const count = status => questions.filter(item => item.status === status).length;
    summary.tblResults = { ...summary.tblResults, [operation]: { correct: count('correct'), wrong: count('wrong'), timeout: count('timeout'), total: questions.length } };
  }
  DETAIL_FIELDS.forEach(field => delete summary[field]);
  return summary;
}

function toRankingDetails(rows) {
  const details = {};
  for (const row of rows) {
    const entry = {};
    DETAIL_FIELDS.forEach(field => { if (row[field]) entry[field] = row[field]; });
    if (Object.keys(entry).length) details[row.id] = entry;
  }
  return details;
}

const normalize = value => String(value ?? '').trim().toLocaleLowerCase();

function filterStudentRows(rows, players, accountPlayerId) {
  const identityMap = buildLegacyIdentityMap(players);
  const accountOf = player => { try { return resolveAccountPlayerId(player, identityMap); } catch (_) { return null; } };
  const player = players.find(item => accountOf(item) === accountPlayerId || item.id === accountPlayerId);
  const otherIds = new Set(players.filter(item => item !== player).map(item => String(item.id)));
  return rows.filter(row => {
    if (row.accountPlayerId) return row.accountPlayerId === accountPlayerId;
    if (!player) return false;
    if (row.playerId != null && String(row.playerId) === String(player.id)) return true;
    // Registros antiguos sin identificador estable: se reconocen por nombre.
    return !otherIds.has(String(row.playerId)) && normalize(row.name) === normalize(player.name);
  });
}

module.exports = { toRankingSummary, toRankingDetails, filterStudentRows };
