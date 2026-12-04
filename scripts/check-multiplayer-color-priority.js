'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('ws');
const { startTestServer } = require('./server-test-utils');

const roomConfig = {
  mpGameMode: 'rounds', difficulty: 'easy', ansMode: 'options', qpt: 3,
  qptPerTable: 3, ops: ['×'], tblSelMode: 'all',
  tables: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
};

function connectPeer(url) {
  const socket = new WebSocket(url);
  const queued = [];
  const waiters = [];
  socket.on('message', raw => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    const index = waiters.findIndex(waiter => waiter.match(message));
    if (index >= 0) waiters.splice(index, 1)[0].resolve(message);
    else queued.push(message);
  });
  return {
    socket,
    opened: new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    }),
    send(message) { socket.send(JSON.stringify(message)); },
    waitFor(match, timeoutMs = 5000) {
      const existing = queued.findIndex(match);
      if (existing >= 0) return Promise.resolve(queued.splice(existing, 1)[0]);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const index = waiters.findIndex(waiter => waiter.resolve === wrappedResolve);
          if (index >= 0) waiters.splice(index, 1);
          reject(new Error('Tiempo agotado esperando mensaje del servidor'));
        }, timeoutMs);
        const wrappedResolve = message => { clearTimeout(timer); resolve(message); };
        waiters.push({ match, resolve: wrappedResolve });
      });
    },
    close() { if (socket.readyState < WebSocket.CLOSING) socket.close(); },
  };
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-color-priority-'));
  const envKeys = ['MATH_ATTACK_DATA_PATH', 'MATH_ATTACK_TESTS_PATH', 'MATH_ATTACK_GROUPS_PATH', 'MATH_ATTACK_LOG_PATH'];
  const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  for (const file of ['players.json', 'ranking.json', 'aureosLog.json', 'devices.json', 'config.json']) {
    fs.writeFileSync(path.join(tempDir, file), file === 'config.json' ? '{}' : '[]');
  }
  process.env.MATH_ATTACK_DATA_PATH = tempDir;
  process.env.MATH_ATTACK_TESTS_PATH = path.join(tempDir, 'pruebas.json');
  process.env.MATH_ATTACK_GROUPS_PATH = path.join(tempDir, 'groups.json');
  process.env.MATH_ATTACK_LOG_PATH = path.join(tempDir, 'server.log');
  let server;
  let host;
  let guest;
  try {
    server = await startTestServer({ waitPath: '/api/ranking/avatars' });
    host = connectPeer(`ws://127.0.0.1:${server.port}/ws`);
    guest = connectPeer(`ws://127.0.0.1:${server.port}/ws`);
    await Promise.all([host.opened, guest.opened]);
    host.send({ type: 'create_room', playerName: 'Host', roomName: 'Sala de prueba', maxPlayers: 2, color: '#a78bfa', config: roomConfig });
    const created = await host.waitFor(message => message.type === 'room_created');
    const roomId = created.roomId;
    assert.equal(created.colorList[0].color, '#a78bfa', 'El servidor reserva el color del anfitrión desde que crea la sala');

    guest.send({ type: 'join_room', roomId, playerName: 'Invitado' });
    const joined = await guest.waitFor(message => message.type === 'joined');
    assert.equal(joined.colorList[0].playerId, '0');
    assert.equal(joined.colorList[0].color, '#a78bfa', 'El invitado recibe la reserva del anfitrión');

    guest.send({ type: 'game_msg', data: { type: 'color_update', playerId: '1', color: '#a78bfa', name: 'Invitado' } });
    const [hostAssignment, guestAssignment] = await Promise.all([
      host.waitFor(message => message.type === 'game_msg' && message.data?.type === 'color_update' && message.data.playerId === '1'),
      guest.waitFor(message => message.type === 'game_msg' && message.data?.type === 'color_update' && message.data.playerId === '1'),
    ]);
    assert.equal(hostAssignment.data.color, '#60a5fa', 'El color en conflicto se asigna al color libre siguiente');
    assert.equal(guestAssignment.data.color, hostAssignment.data.color, 'El jugador nuevo recibe la misma asignación autoritativa');
    assert.equal(hostAssignment.data.assigned, true);

    const retryAssignments = Promise.all([
      host.waitFor(message => message.type === 'game_msg' && message.data?.type === 'color_update' && message.data.playerId === '1'),
      guest.waitFor(message => message.type === 'game_msg' && message.data?.type === 'color_update' && message.data.playerId === '1'),
    ]);
    guest.send({ type: 'game_msg', data: { type: 'color_update', playerId: '1', color: '#a78bfa', name: 'Invitado' } });
    const [hostRetry, guestRetry] = await retryAssignments;
    assert.equal(hostRetry.data.color, '#60a5fa', 'El anfitrión observa que el invitado no puede tomar su color');
    assert.equal(guestRetry.data.color, '#60a5fa', 'El invitado no puede quitar el color al anfitrión al volver a intentarlo');
    for (const color of ['#6366f1', '#14b8a6', '#fb7185', '#a16207', '#94a3b8', '#d946ef']) {
      const assignments = Promise.all([
        host.waitFor(message => message.type === 'game_msg' && message.data?.type === 'color_update' && message.data.playerId === '1'),
        guest.waitFor(message => message.type === 'game_msg' && message.data?.type === 'color_update' && message.data.playerId === '1'),
      ]);
      guest.send({ type: 'game_msg', data: { type: 'color_update', playerId: '1', color, name: 'Invitado' } });
      const [hostUpdate, guestUpdate] = await assignments;
      assert.equal(hostUpdate.data.color, color, `El servidor debe aceptar el color ${color} de la tercera fila`);
      assert.equal(guestUpdate.data.color, color, `El invitado debe conservar la selección ${color}`);
    }
    console.log('APROBADO: el anfitrión conserva prioridad y el jugador nuevo puede elegir los 18 colores.');
    const guestStart = guest.waitFor(message => message.type === 'game_msg' && message.data?.type === 'start');
    host.send({ type: 'game_msg', data: { type: 'start', cfg: { ...roomConfig, seed: 'color-priority-test' } } });
    assert.equal((await guestStart).data.cfg.mpGameMode, 'rounds', 'El anfitrión inicia usando la configuración publicada');
  } finally {
    host?.close();
    guest?.close();
    server?.server.kill('SIGINT');
    for (const key of envKeys) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error('FALLÓ:', error.message);
  process.exitCode = 1;
});
