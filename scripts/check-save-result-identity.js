'use strict';

// Verifica que un resultado guardado solo acredita Áureos y logros a la cuenta
// del socket autenticado, nunca a una cuenta elegida por el nombre que escribe el cliente.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const WebSocket = require(path.join(process.cwd(), 'node_modules', 'ws'));

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(error => (error ? reject(error) : resolve(port)));
    });
  });
}

function openSocket(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { headers });
    const inbox = [];
    socket.on('message', raw => { try { inbox.push(JSON.parse(raw.toString())); } catch (_) {} });
    socket.once('open', () => resolve({ socket, inbox }));
    socket.once('error', reject);
  });
}

function readPlayer(dataDir, name) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, 'players.json'), 'utf8')).find(player => player.name === name);
}

function perfectResult(id, name) {
  return {
    type: 'save_result', id, name, gameMode: 'solo', gameType: 'timed', difficulty: 'easy',
    score: 500, correct: 5, wrong: 0, timeout: 0, total: 5, pct: 100, tblResults: {},
  };
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-save-identity-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify([
    { id: 'id-victima', name: 'VictimaSim', pin: '1234', aureos: 100 },
    { id: 'id-legitimo', name: 'LegitimoSim', pin: '1234', aureos: 100 },
  ]));

  let child;
  try {
    const port = await getFreePort();
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        MATH_ATTACK_DATA_PATH: dataDir,
        MATH_ATTACK_TESTS_PATH: path.join(tempDir, 'pruebas.json'),
        MATH_ATTACK_GROUPS_PATH: path.join(tempDir, 'groups.json'),
        MATH_ATTACK_LOG_PATH: path.join(tempDir, 'server.log'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });

    const baseUrl = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt += 1) {
      try { if ((await fetch(`${baseUrl}/math-attack.html`)).ok) { ready = true; break; } } catch (_) {}
      await wait(150);
    }
    assert.equal(ready, true, `El servidor temporal no inició. ${output}`);
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    // 1) Sin sesión: aunque el nombre del mensaje y el del socket sean los de la víctima, no se acredita nada.
    const anonymous = await openSocket(wsUrl);
    anonymous.socket.send(JSON.stringify({ type: 'player_identify', name: 'VictimaSim' }));
    await wait(150);
    anonymous.socket.send(JSON.stringify(perfectResult('spoof-1', 'VictimaSim')));
    anonymous.socket.send(JSON.stringify({ ...perfectResult('spoof-id-1', 'VictimaSim'), accountPlayerId: 'id-victima' }));
    anonymous.socket.send(JSON.stringify({ ...perfectResult('spoof-duel-1', 'VictimaSim'), accountPlayerId: 'id-victima', gameMode: 'duel', localDuelSecondary: true }));
    await wait(700);
    anonymous.socket.close();
    const victim = readPlayer(dataDir, 'VictimaSim');
    assert.equal(victim.aureos, 100, 'un socket sin sesión no debe acreditar Áureos a la cuenta de otro por nombre');
    assert.deepEqual(victim.achievements || [], [], 'un socket sin sesión no debe otorgar logros a la cuenta de otro');
    assert.equal(victim.gamesPlayed || 0, 0, 'un socket sin sesión no debe contar partidas en la cuenta de otro');

    // 2) Con sesión autenticada del propio alumno: sí se acredita a su cuenta (y solo a esa).
    const auth = await fetch(`${baseUrl}/api/student/auth`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'LegitimoSim', pin: '1234' }),
    });
    assert.equal(auth.ok, true, 'login de alumno legítimo');
    const cookie = (auth.headers.getSetCookie?.() || []).map(value => value.split(';')[0]).join('; ');
    assert.ok(cookie, 'el servidor entrega cookie de sesión');
    const legit = await openSocket(wsUrl, { Cookie: cookie });
    legit.socket.send(JSON.stringify(perfectResult('legit-1', 'LegitimoSim')));
    await wait(700);
    legit.socket.close();
    const legitPlayer = readPlayer(dataDir, 'LegitimoSim');
    assert.ok(legitPlayer.aureos > 100, 'la sesión autenticada sí acredita Áureos a su propia cuenta');
    assert.ok((legitPlayer.achievements || []).includes('perfect'), 'la sesión autenticada recibe su logro');
    assert.equal(readPlayer(dataDir, 'VictimaSim').aureos, 100, 'la víctima sigue sin cambios');

    console.log('OK: save_result acredita solo a la cuenta autenticada del socket; el nombre del cliente no basta.');
  } finally {
    if (child && child.exitCode === null) child.kill();
    await wait(200);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exit(1); });
