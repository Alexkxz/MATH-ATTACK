'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const WebSocket = require('ws');

const projectRoot = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function copyRuntime(tempDir) {
  fs.cpSync(path.join(projectRoot, 'src'), path.join(tempDir, 'src'), { recursive: true });
  for (const file of ['server.js', 'math-attack.html', 'maestro.html', 'ranking.html']) {
    fs.copyFileSync(path.join(projectRoot, file), path.join(tempDir, file));
  }
  fs.writeFileSync(path.join(tempDir, 'config.json'), JSON.stringify({ adminUsername: 'admin', adminPassword: 'aureos-test' }));
  fs.writeFileSync(path.join(tempDir, 'players.json'), JSON.stringify([
    { id: '11111111-1111-4111-8111-111111111111', name: 'Ana Integral', grade: '3', pin: '1234', aureos: 100, experiencia: 0, gamesPlayed: 0, inventory: {}, cosmetics: {}, dailyStreak: {} },
    { id: '22222222-2222-4222-8222-222222222222', name: 'Beto Integral', grade: '4', pin: '5678', aureos: 30, experiencia: 0, gamesPlayed: 0, inventory: {}, cosmetics: {}, dailyStreak: {} },
  ]));
  fs.writeFileSync(path.join(tempDir, 'ranking.json'), '[]');
  fs.writeFileSync(path.join(tempDir, 'aureosLog.json'), '[]');
  fs.writeFileSync(path.join(tempDir, 'devices.json'), '[]');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForHttp(url, server, getOutput) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 10000) {
    if (server.exitCode !== null) throw new Error(`El servidor terminó al iniciar:\n${getOutput()}`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch (_) {}
    await wait(100);
  }
  throw new Error(`El servidor no respondió en ${url}.\n${getOutput()}`);
}

async function waitForPage(page, predicate, description, timeout = 8000, argument = null) {
  try {
    await page.waitForFunction(predicate, argument, { timeout });
  } catch (error) {
    const state = await page.evaluate(() => ({
      balance: typeof currentPlayer === 'undefined' ? null : currentPlayer?.aureos,
      socket: typeof soloWS === 'undefined' ? null : soloWS?.readyState,
      resultBox: document.querySelector('#aureosEarnedBox')?.innerText || '',
    })).catch(() => null);
    throw new Error(`${description}: ${error.message}; estado=${JSON.stringify(state)}`);
  }
}

async function sendResult(page, data, expectedBalance) {
  await page.evaluate(payload => {
    if (!soloWS || soloWS.readyState !== WebSocket.OPEN) throw new Error('WebSocket del alumno no conectado');
    soloWS.send(JSON.stringify({
      type: 'save_result', id: payload.id,
      name: payload.name || pName, grade: payload.grade || gradeName,
      playerId: payload.playerId || currentPlayer.id,
      score: payload.score, correct: payload.correct, wrong: 0, timeout: 0,
      total: Math.max(1, payload.correct), pct: 100,
      streak: 0, gameMode: payload.gameMode || 'solo', setupMode: payload.setupMode,
      mpGameMode: payload.mpGameMode || '', gameType: payload.gameType || 'free',
      difficulty: payload.difficulty || '', tables: [], tblResults: {},
      problemResults: payload.problemResults,
      isWinner: !!payload.isWinner, gameId: payload.gameId || null,
      localDuelSecondary: !!payload.localDuelSecondary,
    }));
  }, data);
  await waitForPage(page, expected => currentPlayer?.aureos === expected, `HUD del alumno no llegó a ${expectedBalance}`, 6000, expectedBalance).catch(async error => {
    // El mensaje de un jugador secundario se ignora en el HUD del alumno autenticado.
    if (data.localDuelSecondary) return;
    throw error;
  });
  if (!data.localDuelSecondary) {
    const shown = await page.locator('#aureosEarnedBox').innerText();
    assert.match(shown, new RegExp(`\\+${Math.max(0, expectedBalance - Number(data.previousBalance ?? 0))}\\b`));
    assert.match(shown, new RegExp(`Total:\\s*${expectedBalance}\\s*Áureos`));
    const hud = await page.locator('#shopBtnAureos').innerText();
    assert.ok(hud.includes(String(expectedBalance)), `HUD superior no mostró ${expectedBalance}: ${hud}`);
  }
}

async function apiJson(baseUrl, route) {
  const response = await fetch(`${baseUrl}${route}`);
  const body = await response.json();
  if (!response.ok) throw new Error(`${route}: HTTP ${response.status} ${JSON.stringify(body)}`);
  return body;
}

async function checkStaleStudentId(baseUrl, expectedBalance, studentPage) {
  await sendResult(studentPage, {
    id: 'game-stale-local-player-id', playerId: '00000000-0000-4000-8000-000000000000',
    score: 600, correct: 2, setupMode: 'solo', gameType: 'free', previousBalance: expectedBalance - 6,
  }, expectedBalance);
  const players = await apiJson(baseUrl, '/api/players?pwd=aureos-test');
  assert.equal(players.find(player => player.name === 'Ana Integral')?.aureos, expectedBalance, 'authenticated session ID must override stale client player ID');
  const log = await apiJson(baseUrl, '/api/players/aureos-log?pwd=aureos-test');
  assert.ok(log.some(row => row.name === 'Ana Integral' && row.reason === 'partida' && row.delta === 6), 'authenticated result must retain its Aureos transaction');
}
async function runMultiplayerSimulation(baseUrl) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(__dirname, 'check-multiplayer-simulated-games.js')], {
      cwd: projectRoot,
      env: { ...process.env, MATH_ATTACK_URL: baseUrl, MATH_ATTACK_HEADLESS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let output = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`La simulación multijugador excedió 180 s.\n${output}`));
    }, 180000);
    child.stdout.on('data', chunk => { output += String(chunk); });
    child.stderr.on('data', chunk => { output += String(chunk); });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Falló la simulación de salas multijugador (código ${code}).\n${output}`));
    });
  });
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-aureos-flow-'));
  let server;
  let browser;
  let serverOutput = '';
  try {
    copyRuntime(tempDir);
    const port = await getFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['server.js'], {
      cwd: tempDir,
      env: { ...process.env, PORT: String(port), NODE_PATH: path.join(projectRoot, 'node_modules') },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    server.stdout.on('data', chunk => { serverOutput += String(chunk); });
    server.stderr.on('data', chunk => { serverOutput += String(chunk); });
    await waitForHttp(`${baseUrl}/math-attack.html`, server, () => serverOutput);

    const authResponse = await fetch(`${baseUrl}/api/student/auth`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ana Integral', pin: '1234' }),
    });
    assert.equal(authResponse.status, 200, 'la autenticación temporal del alumno debe funcionar');
    const setCookie = authResponse.headers.get('set-cookie');
    assert.ok(setCookie, 'el servidor debe emitir cookie para el WebSocket autenticado');
    const cookieHeader = setCookie.split(';')[0];
    const cookieValue = decodeURIComponent(cookieHeader.split('=').slice(1).join('='));

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addCookies([{ name: 'math_attack_student_session', value: cookieValue, url: baseUrl, httpOnly: true, sameSite: 'Lax' }]);
    const studentPage = await context.newPage();
    await studentPage.goto(`${baseUrl}/math-attack.html`, { waitUntil: 'domcontentloaded' });
    await studentPage.waitForFunction(() => typeof reconnectAuthenticatedStudentSocket === 'function');
    await studentPage.evaluate(() => {
      currentPlayer = { id: '11111111-1111-4111-8111-111111111111', name: 'Ana Integral', grade: '3', aureos: 100, experiencia: 0, inventory: {}, cosmetics: {}, dailyStreak: { current: 0 } };
      pName = currentPlayer.name;
      gradeName = currentPlayer.grade;
      gameMode = 'solo';
      document.querySelector('#loginScreen')?.classList.remove('active');
      document.querySelector('#step1Screen')?.classList.add('active');
      document.querySelector('#resultsScreen')?.classList.add('active');
      reconnectAuthenticatedStudentSocket();
      updateShopBtn();
    });
    await waitForPage(studentPage, () => soloWS?.readyState === WebSocket.OPEN, 'el WebSocket autenticado del alumno no conectó');

    const panelPage = await context.newPage();
    await panelPage.goto(`${baseUrl}/maestro`, { waitUntil: 'domcontentloaded' });
    await panelPage.locator('input[type="text"]').first().fill('admin');
    await panelPage.locator('input[type="password"]').first().fill('aureos-test');
    await panelPage.getByRole('button', { name: /entrar/i }).click();
    await panelPage.getByRole('button', { name: /UREOS/i }).first().waitFor({ state: 'visible', timeout: 10000 });
    await panelPage.getByRole('button', { name: /UREOS/i }).first().click();
    await panelPage.getByText(/TRANSACCIONES/i).first().waitFor({ state: 'visible', timeout: 8000 });

    let balance = 100;
    const sendAndAssert = async payload => {
      const previousBalance = balance;
      const expectedAdd = payload.expectedAdd;
      const expectedBalance = previousBalance + expectedAdd;
      await sendResult(studentPage, { ...payload, previousBalance }, expectedBalance);
      balance = expectedBalance;
      const players = await apiJson(baseUrl, '/api/players?pwd=aureos-test');
      const ana = players.find(player => player.name === 'Ana Integral');
      assert.equal(ana?.aureos, balance, `${payload.id}: el saldo persistido de Ana no coincide`);
      const log = await apiJson(baseUrl, '/api/players/aureos-log?pwd=aureos-test');
      assert.ok(log.some(row => row.name === 'Ana Integral' && row.reason === 'partida' && row.delta === expectedAdd), `${payload.id}: falta el registro en el historial Aureos`);
      await panelPage.waitForFunction(({ name, amount }) => {
        const text = document.querySelector('#root')?.textContent || '';
        return text.includes(name) && text.includes('partida') && text.includes(String(amount));
      }, { name: 'Ana Integral', amount: expectedAdd }, { timeout: 8000 });
    };

    await sendAndAssert({ id: 'game-operations', setupMode: 'operations', gameType: 'free', score: 200, correct: 2, expectedAdd: 12 });
    await sendAndAssert({ id: 'game-solo', setupMode: 'solo', gameType: 'free', score: 200, correct: 2, expectedAdd: 2 });
    await checkStaleStudentId(baseUrl, balance + 6, studentPage);
    balance += 6;
    await sendAndAssert({ id: 'game-problems-keywords', setupMode: 'problems', gameType: 'free', score: 1000, correct: 3, problemResults: { progressVersion: 2, modality: 'keywords' }, expectedAdd: 9 });
    await sendAndAssert({ id: 'game-problems-operation', setupMode: 'problems', gameType: 'free', score: 1000, correct: 2, problemResults: { progressVersion: 2, modality: 'operation' }, expectedAdd: 6 });
    await sendAndAssert({ id: 'game-problems-complete', setupMode: 'problems', gameType: 'free', score: 1000, correct: 2, problemResults: { progressVersion: 2, modality: 'complete' }, expectedAdd: 12 });
    await sendAndAssert({ id: 'game-multiplayer', setupMode: 'solo', gameMode: 'online', mpGameMode: 'race', gameType: 'timed', difficulty: 'medium', gameId: 'race-aureos', score: 300, correct: 1, expectedAdd: 9 });

    const beforePrimaryDuel = balance;
    await sendAndAssert({ id: 'game-duel-primary', setupMode: 'solo', gameMode: 'duel', gameType: 'free', score: 200, correct: 2, isWinner: true, expectedAdd: 4 });
    await studentPage.evaluate(() => soloWS.send(JSON.stringify({
      type: 'save_result', name: 'Beto Integral', grade: '4', score: 200,
      correct: 2, wrong: 0, timeout: 0, total: 2, pct: 100, gameMode: 'duel',
      setupMode: 'solo', gameType: 'free', difficulty: '', tables: [], tblResults: {},
      isWinner: false, localDuelSecondary: true,
    })));
    await panelPage.waitForFunction(() => (document.querySelector('#root')?.textContent || '').includes('Beto Integral'), null, { timeout: 8000 });
    const finalPlayers = await apiJson(baseUrl, '/api/players?pwd=aureos-test');
    assert.equal(finalPlayers.find(player => player.name === 'Ana Integral')?.aureos, balance, 'el resultado del segundo jugador no debe alterar el saldo de Ana');
    assert.equal(finalPlayers.find(player => player.name === 'Beto Integral')?.aureos, 30, 'local player without a session cannot credit an account by name');
    await wait(300);
    assert.equal(await studentPage.evaluate(() => currentPlayer.aureos), balance, 'el HUD de Ana debe ignorar el total de Beto');
    assert.ok(balance > beforePrimaryDuel);

    const finalLog = await apiJson(baseUrl, '/api/players/aureos-log?pwd=aureos-test');
    const anaRows = finalLog.filter(row => row.name === 'Ana Integral' && row.reason === 'partida');
    const betoRows = finalLog.filter(row => row.name === 'Beto Integral' && row.reason === 'partida');
    assert.equal(anaRows.length, 8, 'debe quedar una transacción por cada una de las ocho partidas de Ana');
    assert.equal(betoRows.length,0,"local guest result must not create an account transaction");
    const exemptions=await studentPage.evaluate(()=>{
      $('gameScreen').classList.add('active');
      const duringGame=studentSessionIsProtected();
      $('gameScreen').classList.remove('active');
      gameMode='online';mpPlayers=[{idx:0},{idx:1}];mpMyIdx=0;window.mpFinishedPlayers={0:{}};window.mpRewardByPlayer={0:{known:true}};
      $('resultsScreen').classList.add('active');
      const waitingForPeer=studentSessionIsProtected();
      $('resultsScreen').classList.remove('active');gameMode='solo';mpPlayers=[];window.mpFinishedPlayers={};window.mpRewardByPlayer={};
      return [duringGame,waitingForPeer,STUDENT_SESSION_IDLE_MS,STUDENT_SESSION_REFRESH_MS];
    });
    assert.deepEqual(exemptions,[true,true,3*60*1000,10*60*1000],'timings and game/result exemptions must match the agreed session policy');
    await studentPage.evaluate(() => {
      gameMode='solo';
      $('gameScreen').classList.remove('active');
      $('resultsScreen').classList.remove('active');
      $('onlineReplayWait').style.display='none';
      startStudentSessionLifecycle();
      _studentSessionLastActivity=Date.now()-STUDENT_SESSION_IDLE_MS-1000;
    });
    await waitForPage(studentPage, () => $('loginScreen').classList.contains('active'), 'session should close after 3 idle minutes in the menu', 5000);
    const expiredRefresh=await studentPage.evaluate(async()=> (await fetch('/api/student/session/refresh',{method:'POST',credentials:'same-origin'})).status);
    assert.equal(expiredRefresh,401,'menu inactivity must revoke the HTTP session');
    console.log('OK: session expires after menu inactivity; active game and pending multiplayer results are exempt.');
    if(process.env.MATH_ATTACK_SKIP_MULTIPLAYER_SIM!=='1')await runMultiplayerSimulation(baseUrl);
    console.log('OK: authenticated rewards, guest local duel, and menu inactivity logout.');

    await studentPage.close();
    await panelPage.close();
    await context.close();
  } catch (error) {
    if (serverOutput) error.message += `\nSalida del servidor temporal:\n${serverOutput}`;
    throw error;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server && server.exitCode === null) {
      server.kill('SIGINT');
      await Promise.race([new Promise(resolve => server.once('exit', resolve)), wait(3000)]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
