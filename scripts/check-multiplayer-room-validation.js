'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { chromium } = require(path.join(process.cwd(), 'node_modules', 'playwright'));

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForWalletBalances(file, expected) {
  const deadline = Date.now() + 5000;
  let wallets = [];
  while (Date.now() < deadline) {
    try { wallets = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) {}
    if (expected.every(({ name, aureos }) => wallets.find(player => player.name === name)?.aureos === aureos)) return wallets;
    await wait(25);
  }
  throw new Error(`Los saldos no se persistieron a tiempo: ${JSON.stringify(expected.map(({ name }) => ({ name, actual: wallets.find(player => player.name === name)?.aureos })))}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port;
      probe.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function createPeer(browser, baseUrl, name = '', identify = true) {
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  let sentCookie = false;
  cdp.on('Network.webSocketWillSendHandshakeRequest', event => { const header=event.request.headers.Cookie||event.request.headers.cookie||'';sentCookie=header.includes('math_attack_student_session='); });
  await cdp.send('Network.enable');
  await page.goto(`${baseUrl}/math-attack.html`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async ({ playerName, identify }) => {
    if (playerName) {
      const response = await fetch('/api/student/auth', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: playerName, pin: '1234' }),
      });
      if (!response.ok) throw new Error(`No autenticó ${playerName}: ${response.status}`);
      const sessionCheck = await fetch('/api/student/tests');
      if (!sessionCheck.ok) throw new Error(`Cookie HTTP no válida para ${playerName}: ${sessionCheck.status}`);
    }
    window.__mpTestInbox = [];
    window.__mpTestSocket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
    window.__mpTestSocket.addEventListener('message', event => {
      try { window.__mpTestInbox.push(JSON.parse(event.data)); } catch (_) {}
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout al abrir socket de navegador')), 6000);
      window.__mpTestSocket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      window.__mpTestSocket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Error de socket de navegador')); }, { once: true });
    });
    if (playerName && identify) window.__mpTestSocket.send(JSON.stringify({ type: 'player_identify', name: playerName }));
  }, { playerName: name, identify });
  if (name && !sentCookie) throw new Error(`La sesión HTTP de ${name} funcionó, pero el navegador no envió cookie en el handshake WS`);
  const inbox = [];
  return {
    page,
    send(message) { return page.evaluate(value => window.__mpTestSocket.send(JSON.stringify(value)), message); },
    async next(predicate, label) {
      const deadline = Date.now() + 6000;
      while (Date.now() < deadline) {
        inbox.push(...await page.evaluate(() => window.__mpTestInbox.splice(0)));
        const index = inbox.findIndex(predicate);
        if (index >= 0) return inbox.splice(index, 1)[0];
        await wait(50);
      }
      throw new Error(`Timeout esperando ${label}: ${JSON.stringify(inbox.slice(-5))}`);
    },
    async close() { await page.evaluate(() => window.__mpTestSocket?.close()).catch(() => {}); await page.close(); },
  };
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-mp-validation-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify([
    { id: 'mp-host', name: 'HostSim', pin: '1234', aureos: 500 },
    { id: 'mp-poor', name: 'InvitadoBajo', pin: '1234', aureos: 20 },
    { id: 'mp-player-1', name: 'InvitadoUno', pin: '1234', aureos: 100 },
    { id: 'mp-player-2', name: 'InvitadoDos', pin: '1234', aureos: 100 },
    { id: 'mp-player-3', name: 'InvitadoTres', pin: '1234', aureos: 100 },
    { id: 'mp-player-4', name: 'InvitadoCuatro', pin: '1234', aureos: 100 },
    { id: 'mp-penalty-host', name: 'HostPenalizado', pin: '1234', aureos: 50 },
  ]));

  let child;
  let browser;
  const peers = [];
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
    let serverReady = false;
    for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt += 1) {
      try {
        const response = await fetch(`${baseUrl}/math-attack.html`);
        if (response.ok) { serverReady = true; break; }
      } catch (_) {}
      await wait(150);
    }
    assert.equal(serverReady, true, `El servidor temporal no inició. ${output}`);

    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const cdp = await page.context().newCDPSession(page);
    const parseFailures = [];
    cdp.on('Debugger.scriptFailedToParse', event => parseFailures.push({ url: event.url, line: event.startLine, column: event.startColumn, error: event.errorMessage }));
    await cdp.send('Debugger.enable');
    page.on('pageerror', error => pageErrors.push(error.stack || error.message));
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push({ text: message.text(), location: message.location() });
    });
    await page.goto(`${baseUrl}/math-attack.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    const avatarResponse = await page.request.get(`${baseUrl}/src/client/shared/avatarRenderer.js`);
    const avatarSource = await avatarResponse.text();
    assert.deepEqual(pageErrors, [], `Errores JS al cargar math-attack.html: ${pageErrors.join(' | ')}; consola: ${JSON.stringify(consoleErrors)}; parse: ${JSON.stringify(parseFailures)}; avatarHTTP=${avatarResponse.status()} ${avatarSource.slice(0, 140)}`);
    await browser.close();
    browser = null;

    browser = await chromium.launch({ headless: true });
    const unauthenticated = await createPeer(browser, baseUrl);
    const host = await createPeer(browser, baseUrl, 'HostSim');
    const poor = await createPeer(browser, baseUrl, 'InvitadoBajo');
    const player1 = await createPeer(browser, baseUrl, 'InvitadoUno');
    const player2 = await createPeer(browser, baseUrl, 'InvitadoDos');
    const player3 = await createPeer(browser, baseUrl, 'InvitadoTres');
    const player4 = await createPeer(browser, baseUrl, 'InvitadoCuatro');
    peers.push(unauthenticated, host, poor, player1, player2, player3, player4);

    const config = {
      mpGameMode: 'apuestas', mpBetAmount: 50, difficulty: 'easy', ansMode: 'options',
      qpt: 3, qptPerTable: 3, ops: ['×'], tblSelMode: 'custom', tables: [2, 3],
    };

    unauthenticated.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config });
    let error = await unauthenticated.next(message => message.type === 'error', 'rechazo de identidad no autenticada');
    assert.equal(error.code, 'student_auth_required');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config: { ...config, qpt: 2.5 } });
    error = await host.next(message => message.type === 'error', 'qpt decimal');
    assert.equal(error.code, 'room_config_incomplete');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config: { ...config, ops: ['×', '×'] } });
    error = await host.next(message => message.type === 'error', 'operaciones duplicadas');
    assert.equal(error.code, 'room_config_incomplete');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config: { ...config, tables: [] } });
    error = await host.next(message => message.type === 'error', 'tablas personalizadas vacías');
    assert.equal(error.code, 'room_config_incomplete');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config: { ...config, tables: [2, 2] } });
    error = await host.next(message => message.type === 'error', 'tablas duplicadas');
    assert.equal(error.code, 'room_config_incomplete');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config: { ...config, qptPerTable: 12.5 } });
    error = await host.next(message => message.type === 'error', 'cantidad por tabla fraccionaria');
    assert.equal(error.code, 'room_config_incomplete');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config });
    const created = await host.next(message => message.type === 'room_created', 'publicación de sala');
    assert.equal(created.config.qpt, 3);
    assert.deepEqual(created.config.tables, [2, 3]);

    unauthenticated.send({ type: 'join_room', roomId: created.roomId, playerName: 'HostSim' });
    error = await unauthenticated.next(message => message.type === 'error', 'rechazo de ingreso sin identidad');
    assert.equal(error.code, 'student_auth_required');

    poor.send({ type: 'join_room', roomId: created.roomId, playerName: 'InvitadoBajo' });
    error = await poor.next(message => message.type === 'error', 'bloqueo por saldo insuficiente');
    assert.equal(error.code, 'insufficient_aureos');
    assert.equal(error.required, 50);
    assert.equal(error.balance, 20);

    for (const [peer, name] of [[player1, 'InvitadoUno'], [player2, 'InvitadoDos'], [player3, 'InvitadoTres']]) {
      peer.send({ type: 'join_room', roomId: created.roomId, playerName: name });
      const joined = await peer.next(message => message.type === 'joined', `entrada de ${name}`);
      assert.equal(joined.config.mpGameMode, 'apuestas');
    }

    const configLocked = player1.next(message => message.type === 'error' && message.code === 'room_config_locked', 'bloqueo de cambios');
    player1.send({ type: 'game_msg', data: { type: 'config_update', difficulty: 'hard' } });
    await configLocked;

    const startForwarded = player1.next(message => message.type === 'game_msg' && message.data?.type === 'start', 'inicio de partida');
    host.send({ type: 'game_msg', data: { type: 'start', cfg: { ...config, mpGameMode: 'apuestas', difficulty: 'expert', qpt: 20, seed: 'sim-validation-1' } } });
    const startMessage = await startForwarded;
    assert.equal(startMessage.data.cfg.difficulty, 'easy');
    assert.equal(startMessage.data.cfg.qpt, 3);
    assert.equal(startMessage.data.cfg.mpBetAmount, 50);
    assert.equal(startMessage.data.cfg.mpPlayerCount, 4);
    assert.deepEqual(startMessage.data.cfg.mpPlayers.map(player=>player.idx),[0,1,2,3]);

    for (const [peer, expectedBalance] of [[host, 450], [player1, 50], [player2, 50], [player3, 50]]) {
      peer.send({ type: 'pot_deduct', name: 'nombre no confiable', amount: 1, gameId: 'sim-validation-1' });
      const result = await peer.next(message => message.type === 'pot_deduct_result', 'respuesta de descuento autenticado de apuesta').catch(error=>{throw new Error(`${error.message}\nSalida del servidor: ${output}`);});
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(result.amount, 50);
      assert.equal((await peer.next(message => message.type === 'wallet_update' && message.aureos === expectedBalance, 'saldo actualizado en vivo al descontar apuesta')).aureos, expectedBalance, 'cada puesto recibe el saldo autoritativo');
      peer.send({ type: 'pot_deduct', name: 'nombre no confiable', amount: 50, gameId: 'sim-validation-1' });
      const duplicate = await peer.next(message => message.type === 'pot_deduct_result', 'acuse de reintento idempotente');
      assert.equal(duplicate.ok, true);assert.equal(duplicate.duplicate,true);assert.equal(duplicate.aureos,expectedBalance);
    }
    for (const [peer, idx, score] of [[host, 0, 20], [player1, 1, 100], [player2, 2, 100], [player3, 3, 100]]) {
      peer.send({ type: 'game_msg', data: { type: 'peer_finished', gameId: 'sim-validation-1', player: idx, finalScore: score, q: 3 } });
    }
    for (const idx of [1, 2, 3]) await host.next(message => message.type === 'game_msg' && message.data?.type === 'peer_finished' && message.data.player === idx, `resultado del jugador ${idx}`);
    await host.send({ type: 'pot_award', gameId: 'sim-validation-1', winnerName: 'HostSim', amount: 1, losers: [] });
    let settlementAck;
    try { settlementAck = await host.next(message => message.type === 'pot_award_result', 'acuse de liquidación de Apuestas'); }
    catch (error) { throw new Error(`${error.message}\nSalida del servidor: ${output}`); }
    assert.equal(settlementAck.ok, true, JSON.stringify(settlementAck));
    const potMessages = await Promise.all([host, player1, player2, player3].map((peer, idx) => peer.next(message => message.type === 'pot_result' && message.gameId === 'sim-validation-1', `resultado de bote del jugador ${idx}`)));
    assert.deepEqual(potMessages.map(message => message.payout), [0, 67, 67, 66], 'el empate de 4 puestos acredita el bote a los 3 puntajes máximos');
    const settledBalances = [450, 117, 117, 116];
    const settledWallets = await Promise.all([host, player1, player2, player3].map((peer, idx) => peer.next(message => message.type === 'wallet_update' && message.aureos === settledBalances[idx], `saldo en vivo tras liquidar al jugador ${idx}`)));
    assert.deepEqual(settledWallets.map(message => message.aureos), [450, 117, 117, 116], 'cada cliente recibe el saldo ya liquidado');
    let wallets = await waitForWalletBalances(path.join(dataDir, 'players.json'), [
      { name: 'HostSim', aureos: 450 }, { name: 'InvitadoUno', aureos: 117 },
      { name: 'InvitadoDos', aureos: 117 }, { name: 'InvitadoTres', aureos: 116 },
    ]);
    const walletWatcher = await createPeer(browser, baseUrl, 'InvitadoUno', false);
    peers.push(walletWatcher);
    const watcherUpdate = walletWatcher.next(message => message.type === 'wallet_update' && message.aureos === 87 && message.inventory?.shield === 1, 'compra reflejada en otra pestaña');
    const purchase = await player1.page.evaluate(async () => {
      const response = await fetch('/api/players/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'mp-player-1', powerId: 'shield', cost: 999 }) });
      return response.json();
    });
    assert.equal(purchase.ok, true);
    assert.equal(purchase.aureos, 87, 'el costo autoritativo se descuenta en servidor');
    const liveWallet = await watcherUpdate;
    assert.equal(liveWallet.aureos, 87);
    const cosmeticWatcher = await createPeer(browser, baseUrl, 'InvitadoCuatro', false);
    peers.push(cosmeticWatcher);
    const cosmeticUpdate = cosmeticWatcher.next(message => message.type === 'wallet_update' && message.aureos === 60 && message.cosmetics?.mask === true, 'compra de accesorio reflejada en otra pestaña');
    const cosmeticPurchase = await player4.page.evaluate(async () => {
      const response = await fetch('/api/players/buy-cosmetic', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'mp-player-4', item: 'mask' }) });
      return response.json();
    });
    assert.equal(cosmeticPurchase.ok, true);
    assert.equal(cosmeticPurchase.aureos, 60);
    const liveCosmeticWallet = await cosmeticUpdate;
    assert.equal(liveCosmeticWallet.aureos, 60);
    assert.equal(liveCosmeticWallet.cosmetics.mask, true, 'la pestaña recibe el accesorio desbloqueado además del saldo');

    const oldRoomClosed = Promise.all([player1, player2, player3].map(peer => peer.next(message => message.type === 'host_left', 'limpieza de sala terminada')));
    host.send({ type: 'game_msg', data: { type: 'leave_results' } });
    await oldRoomClosed;
    await host.next(message => message.type === 'leave_ack', 'salida de resultados');

    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 4, config });
    const rosterRoom = await host.next(message => message.type === 'room_created', 'sala para validar liberación de asiento');
    for (const [peer, name] of [[player1,'InvitadoUno'],[player2,'InvitadoDos'],[player3,'InvitadoTres']]) {
      peer.send({ type:'join_room',roomId:rosterRoom.roomId,playerName:name });
      await peer.next(message=>message.type==='joined',`ingreso inicial de ${name} a sala de asientos`);
    }
    const rosterAfterExit = Promise.all([host,player1,player3].map(peer=>peer.next(message=>message.type==='room_roster'&&message.playerCount===3,'índices compactados tras liberar asiento')));
    player2.send({type:'leave_room'});
    await player2.next(message=>message.type==='room_left'&&message.ok,'liberar espacio de sala');
    await rosterAfterExit;
    player4.send({type:'join_room',roomId:rosterRoom.roomId,playerName:'InvitadoCuatro'});
    const replacementJoin=await player4.next(message=>message.type==='joined','reemplazo ocupa asiento liberado');
    assert.deepEqual(replacementJoin.playerList.map(player=>player.idx),[0,1,2,3],'los índices del roster no deben duplicarse al reutilizar un espacio');
    const rosterCancel=Promise.all([player1,player3,player4].map(peer=>peer.next(message=>message.type==='host_left','limpieza de sala de asientos')));
    host.send({type:'cancel_room'});
    await host.next(message=>message.type==='room_cancelled'&&message.ok,'cancelación de sala de asientos');
    await rosterCancel;

    const penaltyHost = await createPeer(browser, baseUrl, 'HostPenalizado');
    peers.push(penaltyHost);
    const penaltyRoomReady = player1.next(message => message.type === 'player_joined', 'entrada en sala de abandono');
    penaltyHost.send({ type: 'create_room', playerName: 'HostPenalizado', maxPlayers: 3, config });
    const penaltyRoom = await penaltyHost.next(message => message.type === 'room_created', 'sala de anfitrión con saldo justo');
    player1.send({ type: 'join_room', roomId: penaltyRoom.roomId, playerName: 'InvitadoUno' });
    await player1.next(message => message.type === 'joined', 'entrada de jugador para prueba de abandono');
    player2.send({ type: 'join_room', roomId: penaltyRoom.roomId, playerName: 'InvitadoDos' });
    await player2.next(message => message.type === 'joined', 'entrada del segundo jugador para prueba de abandono');
    await penaltyRoomReady;
    penaltyHost.send({ type: 'game_msg', data: { type: 'start', cfg: { ...config, mpGameMode: 'apuestas', seed: 'sim-host-abandon-1' } } });
    await Promise.all([player1, player2].map(peer => peer.next(message => message.type === 'game_msg' && message.data?.type === 'start', 'inicio de sala para abandono')));
    for (const peer of [penaltyHost, player1, player2]) {
      peer.send({ type: 'pot_deduct', amount: 50, gameId: 'sim-host-abandon-1' });
      await peer.next(message => message.type === 'pot_deduct_result' && message.ok, 'descuento antes del abandono');
    }
    for (const [peer, idx, score] of [[penaltyHost, 0, 100], [player1, 1, 90], [player2, 2, 70]]) {
      peer.send({ type: 'game_msg', data: { type: 'score_progress', gameId: 'sim-host-abandon-1', player: idx, score, questionIndex: 2 } });
    }
    const abandonedRoomEnd = Promise.all([player1, player2].map(peer => peer.next(message => message.type === 'host_left' && message.abandoned, 'fin por abandono del anfitrión')));
    await penaltyHost.close();
    await abandonedRoomEnd;
    wallets = await waitForWalletBalances(path.join(dataDir, 'players.json'), [
      { name: 'HostPenalizado', aureos: -50 }, { name: 'InvitadoUno', aureos: 187 },
      { name: 'InvitadoDos', aureos: 67 },
    ]);
    assert.equal(wallets.find(player => player.name === 'HostPenalizado').aureos, -50, 'la deuda permite saldo negativo de una apuesta adicional');
    assert.equal(wallets.find(player => player.name === 'InvitadoUno').aureos, 187, 'el mejor resultado restante cobra el bote, descontando la compra previa');
    assert.equal(wallets.find(player => player.name === 'InvitadoDos').aureos, 67);

    for (const mode of ['race', 'rounds', 'bomb', 'steal', 'survival']) {
      const modeConfig = { ...config, mpGameMode: mode, mpBetAmount: 0 };
      const joinedNotice = host.next(message => message.type === 'player_joined', `aviso de jugador en ${mode}`);
      host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 2, config: modeConfig });
      const modeRoom = await host.next(message => message.type === 'room_created', `sala ${mode}`);
      player1.send({ type: 'join_room', roomId: modeRoom.roomId, playerName: 'InvitadoUno' });
      await player1.next(message => message.type === 'joined', `unión a ${mode}`);
      await joinedNotice;
      const startNotice = player1.next(message => message.type === 'game_msg' && message.data?.type === 'start', `inicio ${mode}`);
      host.send({ type: 'game_msg', data: { type: 'start', cfg: { ...modeConfig, seed: `sim-mode-${mode}` } } });
      const started = await startNotice;
      assert.equal(started.data.cfg.mpGameMode, mode, `modo autoritativo de ${mode}`);
      const closedNotice = player1.next(message => message.type === 'host_left', `limpieza ${mode}`);
      host.send({ type: 'game_msg', data: { type: 'leave_results' } });
      await host.next(message => message.type === 'leave_ack', `salida de ${mode}`);
      await closedNotice;
    }

    const reconnectConfig = { ...config, mpGameMode: 'race', mpBetAmount: 0 };
    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 2, config: reconnectConfig });
    const reconnectRoom = await host.next(message => message.type === 'room_created', 'sala para reconexión');
    player1.send({ type: 'join_room', roomId: reconnectRoom.roomId, playerName: 'InvitadoUno' });
    await player1.next(message => message.type === 'joined', 'entrada para reconexión');
    const reconnectStarted = player1.next(message => message.type === 'game_msg' && message.data?.type === 'start', 'inicio para reconexión');
    host.send({ type: 'game_msg', data: { type: 'start', cfg: { ...reconnectConfig, seed: 'sim-reconnect-1' } } });
    await reconnectStarted;
    const lostNotice = host.next(message => message.type === 'player_left' && message.name === 'InvitadoUno', 'aviso de desconexión durante el turno');
    player1.send({ type: 'game_msg', data: { type: 'score_progress', gameId: 'sim-reconnect-1', player: 1, score: 85, questionIndex: 4 } });
    await player1.close();
    await lostNotice;
    const rejoinedPeer = await createPeer(browser, baseUrl, 'InvitadoUno');
    peers.push(rejoinedPeer);
    const peerReturned = host.next(message => message.type === 'player_rejoined' && message.idx === 1, 'regreso del jugador a la sala');
    rejoinedPeer.send({ type: 'rejoin_room', roomId: reconnectRoom.roomId, playerName: 'InvitadoUno' });
    const rejoinedState = await rejoinedPeer.next(message => message.type === 'rejoined', 'estado de jugador reconectado');
    assert.equal(rejoinedState.nextQuestionIndex, 5, 'al reconectar salta la pregunta/turno interrumpido');
    assert.equal(rejoinedState.scoreProgress['1'].score, 85);
    await peerReturned;
    const reconnectedRoomClosed = rejoinedPeer.next(message => message.type === 'host_left', 'cierre limpio tras reconexión');
    host.send({ type: 'game_msg', data: { type: 'leave_results' } });
    await host.next(message => message.type === 'leave_ack', 'salida del anfitrión después de reconexión');
    await reconnectedRoomClosed;

    const partialConfig = { ...config, mpGameMode: 'race', mpBetAmount: 0, gameType: 'timed', difficulty: 'easy' };
    host.send({ type: 'create_room', playerName: 'HostSim', maxPlayers: 3, config: partialConfig });
    const partialRoom = await host.next(message => message.type === 'room_created', 'sala de abandono sin apuesta');
    for (const [peer, name] of [[rejoinedPeer, 'InvitadoUno'], [player2, 'InvitadoDos']]) {
      peer.send({ type: 'join_room', roomId: partialRoom.roomId, playerName: name });
      await peer.next(message => message.type === 'joined', `entrada de ${name} a sala parcial`);
    }
    const partialStart = rejoinedPeer.next(message => message.type === 'game_msg' && message.data?.type === 'start', 'inicio de sala parcial');
    host.send({ type: 'game_msg', data: { type: 'start', cfg: { ...partialConfig, seed: 'sim-normal-abandon-1' } } });
    await partialStart;
    for (const [peer, idx, score, name] of [[rejoinedPeer, 1, 500, 'InvitadoUno'], [player2, 2, 200, 'InvitadoDos']]) {
      peer.send({ type: 'save_result', id: `abandon-save-${idx}`, name, gameMode: 'online', mpGameMode: 'race', gameType: 'timed', difficulty: 'easy', score, correct: 5, wrong: 0, timeout: 0, total: 5, pct: 100, gameId: 'sim-normal-abandon-1', isWinner: false, tblResults: {} });
      await peer.next(message => message.type === 'aureos_earned' && message.gameId === 'sim-normal-abandon-1', `recompensa inicial de ${name}`);
      peer.send({ type: 'game_msg', data: { type: 'peer_finished', gameId: 'sim-normal-abandon-1', player: idx, finalScore: score, q: 2 } });
    }
    for (const idx of [1, 2]) await host.next(message => message.type === 'game_msg' && message.data?.type === 'peer_finished' && message.data.player === idx, `marcador final de ${idx}`);
    host.send({ type: 'game_msg', data: { type: 'score_progress', gameId: 'sim-normal-abandon-1', player: 0, score: 1000, questionIndex: 2 } });
    const partialEnd = Promise.all([rejoinedPeer, player2].map(peer => peer.next(message => message.type === 'host_left' && message.abandoned, 'cierre de partida normal por abandono')));
    await host.close();
    await partialEnd;
    wallets = JSON.parse(fs.readFileSync(path.join(dataDir, 'players.json'), 'utf8'));
    assert.equal(wallets.find(player => player.name === 'HostSim').aureos, 498, 'el anfitrión recibe ×3 según el marcador al salir');
    // Los invitados guardan un resultado con 100% de precisión desde un socket autenticado, así que
    // se acredita su cuenta al guardar (×1.5 ya incluido, sin duplicar en la liquidación) y se les
    // concede una sola vez el logro "perfect" (+50 Áureos).
    assert.equal(wallets.find(player => player.name === 'InvitadoUno').aureos, 249, 'un perdedor recibe ×1.5 según el marcador (12) y el logro perfect (50), descontando la compra previa');
    assert.equal(wallets.find(player => player.name === 'InvitadoDos').aureos, 120, 'recompensa ×1.5 (3) más el logro perfect (50) sobre 67');

    await Promise.all(peers.map(peer=>peer.close().catch(()=>{})));
    peers.length=0;
    await browser.close();browser=null;
    const browserModes = spawnSync(process.execPath, ['scripts/check-multiplayer-browser-modes.js'], {
      cwd: process.cwd(), encoding: 'utf8', timeout: 120_000,
      env: { ...process.env, MATH_ATTACK_URL: baseUrl, MATH_ATTACK_HEADLESS: '1' },
    });
    assert.equal(browserModes.status, 0, `Las modalidades no monetarias fallaron en navegador:\n${browserModes.stdout}\n${browserModes.stderr}`);
    const simulatedGames = spawnSync(process.execPath, ['scripts/check-multiplayer-simulated-games.js'], {
      cwd: process.cwd(), encoding: 'utf8', timeout: 120_000,
      env: { ...process.env, MATH_ATTACK_URL: baseUrl, MATH_ATTACK_HEADLESS: '1' },
    });
    assert.equal(simulatedGames.status, 0, `La simulación visual de cuatro jugadores/modo Apuestas falló:\n${simulatedGames.stdout}\n${simulatedGames.stderr}`);

    console.log('OK: servidor aislado; ejecuta las seis modalidades, reanuda al turno siguiente, calcula ×3/×1.5 en abandono, divide empates y liquida/penaliza Apuestas con deuda negativa.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    await Promise.all(peers.map(peer => peer.close().catch(() => {})));
    if (child && child.exitCode === null) {
      child.kill('SIGINT');
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), wait(3000)]);
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error('ERROR:', error.stack || error);
  process.exitCode = 1;
});
