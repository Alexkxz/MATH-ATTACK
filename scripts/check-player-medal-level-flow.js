'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`El servidor temporal terminó: ${child.exitCode}`);
    try { if ((await fetch(url)).ok) return; } catch (_) {}
    await wait(100);
  }
  throw new Error('El servidor temporal no respondió.');
}

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-medal-level-'));
  let server;
  let browser;
  let serverOutput = '';
  try {
    fs.cpSync(path.join(root, 'src'), path.join(temp, 'src'), { recursive: true });
    for (const file of ['server.js', 'math-attack.html', 'maestro.html', 'ranking.html']) fs.copyFileSync(path.join(root, file), path.join(temp, file));
    fs.writeFileSync(path.join(temp, 'config.json'), JSON.stringify({ adminUsername: 'admin', adminPassword: 'medals-test' }));
    fs.mkdirSync(path.join(temp, 'data'), { recursive: true });
    fs.writeFileSync(path.join(temp, 'data', 'problemas.json'), JSON.stringify([{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]));
    fs.writeFileSync(path.join(temp, 'players.json'), JSON.stringify([
      { id: '11111111-1111-4111-8111-111111111111', accountPlayerId: '11111111-1111-4111-8111-111111111111', name: 'Ana Medallas', grade: '3', pin: '1234', aureos: 0, experiencia: 0, inventory: {}, dailyStreak: {} },
    ]));
    for (const file of ['ranking.json', 'aureosLog.json', 'devices.json']) fs.writeFileSync(path.join(temp, file), '[]');

    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['server.js'], {
      cwd: temp,
      env: { ...process.env, PORT: String(port), NODE_PATH: path.join(root, 'node_modules'), MATH_ATTACK_PROBLEMS_FILE: path.join(temp, 'data', 'problemas.json') },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    server.stdout.on('data', chunk => { serverOutput += String(chunk); });
    server.stderr.on('data', chunk => { serverOutput += String(chunk); });
    await waitForServer(`${base}/math-attack.html`, server);

    const loginResponse = await fetch(`${base}/api/players/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ana Medallas', pin: '1234' }),
    });
    const login = await loginResponse.json();
    assert.equal(login.ok, true);
    assert.equal(login.player.medalLevel, 0);
    const auth = await fetch(`${base}/api/student/auth`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ana Medallas', pin: '1234' }),
    });
    assert.equal(auth.ok, true);
    const cookie = auth.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie, 'el login debe crear cookie autenticada para el WebSocket');

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1365, height: 900 } });
    await context.addCookies([{ name: cookie.split('=')[0], value: decodeURIComponent(cookie.split('=').slice(1).join('=')), url: base, httpOnly: true, sameSite: 'Lax' }]);
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(`${base}/math-attack.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof reconnectAuthenticatedStudentSocket === 'function', null, { timeout: 10000 });
    await page.evaluate(player => {
      currentPlayer = { ...player };
      pName = player.name;
      gradeName = player.grade;
      document.querySelector('#loginScreen')?.classList.remove('active');
      document.querySelector('#step1Screen')?.classList.add('active');
      reconnectAuthenticatedStudentSocket();
      updateShopBtn();
    }, login.player);
    await page.waitForFunction(() => soloWS?.readyState === WebSocket.OPEN && currentPlayer?.medalLevel === 0, null, { timeout: 10000 });
    console.log('Prueba de recorrido: alumno autenticado y nivel inicial 0.');

    let sequence = 0;
    const play = async (operation, correct, wrong, expectedLevel) => {
      sequence += 1;
      await page.evaluate(({ operation, correct, wrong, sequence }) => {
        const total = correct + wrong;
        soloWS.send(JSON.stringify({
          type: 'save_result', id: `medal-flow-${sequence}`, name: currentPlayer.name,
          gameMode: 'solo', setupMode: 'solo', gameType: 'free', op: operation,
          score: 0, correct, wrong, timeout: 0, total, pct: total ? correct / total * 100 : 0,
          tblResults: { [operation]: { correct, wrong, timeout: 0, total } },
        }));
      }, { operation, correct, wrong, sequence });
      await page.waitForFunction(async expectedCount => {
        const records = await fetch('/api/ranking?pwd=medals-test').then(response => response.json());
        return records.length >= expectedCount;
      }, sequence, { timeout: 5000 });
      await page.waitForFunction(expected => Number(currentPlayer?.medalLevel) === expected, expectedLevel, { timeout: 5000 });
      await page.waitForFunction(expected => Number(document.querySelector('#workspaceLevel')?.textContent.match(/\d+/)?.[0]) === expected, expectedLevel, { timeout: 5000 });
    };
    let problemSequence = 0;
    const playProblem = async (modality, correct, expectedLevel) => {
      sequence += 1;
      const problemId = `p${++problemSequence}`;
      await page.evaluate(({ modality, correct, sequence, problemId }) => {
        const total = 10;
        soloWS.send(JSON.stringify({
          type: 'save_result', id: `medal-flow-${sequence}`, name: currentPlayer.name,
          gameMode: 'solo', setupMode: 'problems', gameType: 'free', op: 'mixed',
          score: 0, correct, wrong: total - correct, timeout: 0, total, pct: correct / total * 100,
          problemResults: { progressVersion: 2, modality, attemptedCount: total, firstTryCorrectCount: correct, items: [{ problemId, completed: true, identificationCorrect: true, solvingCorrect: false }] },
        }));
      }, { modality, correct, sequence, problemId });
      await page.waitForFunction(async expectedCount => {
        const records = await fetch('/api/ranking?pwd=medals-test').then(response => response.json());
        return records.length >= expectedCount;
      }, sequence, { timeout: 5000 });
      await page.waitForFunction(expected => Number(currentPlayer?.medalLevel) === expected, expectedLevel, { timeout: 5000 });
    };
    const playOperations = async (operation, correct) => {
      sequence += 1;
      const id = `operations-medal-${sequence}`;
      await page.evaluate(({ operation, correct, id }) => {
        soloWS.send(JSON.stringify({
          type: 'save_result', id, name: currentPlayer.name,
          gameMode: 'solo', setupMode: 'operations', gameType: 'free', op: operation,
          score: 0, correct, wrong: 0, timeout: 0, total: correct, pct: 100,
          tblResults: { [operation]: { correct, wrong: 0, timeout: 0, total: correct } },
        }));
      }, { operation, correct, id });
      await page.waitForFunction(async gameId => {
        const records = await fetch('/api/ranking?pwd=medals-test').then(response => response.json());
        return records.some(record => record.id === gameId);
      }, id, { timeout: 5000 });
      await page.waitForFunction(() => Number(currentPlayer?.medalPoints) >= 8, null, { timeout: 5000 });
    };

    for (let i = 0; i < 3; i += 1) await play('×', 9, 1, 0);
    let stored = await fetch(`${base}/api/ranking?pwd=medals-test`).then(response => response.json());
    assert.equal(stored.length, 3, 'tres resultados completos deben persistirse');
    assert.equal(await page.evaluate(() => currentPlayer.medalPoints), 3, 'una medalla oro actual aporta tres puntos tras tres partidas');

    await page.evaluate(() => {
      const rankingButton = Array.from(document.querySelectorAll('#workspaceSidebar .workspace-nav-item')).find(button => button.textContent.includes('Ranking personal'));
      openWorkspaceRegistry(rankingButton);
      workspaceSelectPersonalRankingTab('medals');
    });
    await page.waitForFunction(() => document.querySelector('#workspaceRankingMedalsPanel')?.textContent.includes('Oro'), null, { timeout: 10000 });
    assert.match(await page.locator('#workspaceRankingMedalsPanel').innerText(), /Multiplicación[\s\S]*Oro/);
    console.log('Prueba de recorrido: la medalla de oro aparece en Ranking personal después de 3 partidas.');

    for (let i = 0; i < 2; i += 1) await play('÷', 9, 1, 0);
    await play('÷', 9, 1, 1);
    await page.waitForFunction(() => currentPlayer?.medalLevel === 1, null, { timeout: 5000 });
    assert.equal(await page.locator('#workspaceLevel').innerText(), 'Nivel 1', 'dos medallas oro actuales (6 puntos) suben a nivel 1');
    console.log('Prueba de recorrido: 6 puntos suben al nivel 1.');

    await play('×', 8, 2, 1);
    await play('×', 8, 2, 0);
    await play('×', 8, 2, 0);
    await page.waitForFunction(() => currentPlayer?.medalLevel === 0, null, { timeout: 5000 });
    assert.equal(await page.locator('#workspaceLevel').innerText(), 'Nivel 0', 'al bajar multiplicación a bronce el total vuelve a 4 puntos y nivel 0');
    stored = await fetch(`${base}/api/ranking?pwd=medals-test`).then(response => response.json());
    assert.equal(stored.length, 9);
    const teacherStudents = await fetch(`${base}/api/players?pwd=medals-test`).then(response => response.json());
    assert.equal(teacherStudents[0].medalPoints, 4);
    assert.equal(teacherStudents[0].medalLevel, 0, 'panel docente recibe el nivel dinámico actual');

    for (let i = 0; i < 3; i += 1) await play('÷', 8, 2, 0);
    assert.equal(await fetch(`${base}/api/players?pwd=medals-test`).then(response => response.json()).then(rows => rows[0].medalPoints), 2);
    await playProblem('keywords', 9, 0);
    await playProblem('keywords', 9, 0);
    await playProblem('keywords', 9, 1);
    assert.equal(await fetch(`${base}/api/players?pwd=medals-test`).then(response => response.json()).then(rows => rows[0].medalPoints), 5);
    await page.evaluate(async () => { await workspaceLoadPersonalRanking(); workspaceSelectPersonalMedalMode('problems'); });
    await page.waitForFunction(() => document.querySelector('#workspaceRankingMedalsPanel')?.textContent.includes('Palabras clave') && document.querySelector('#workspaceRankingMedalsPanel')?.textContent.includes('Oro'), null, { timeout: 10000 });
    assert.equal(await page.locator('.workspace-problem-medal-card .workspace-medal-slot.has-medal').count(), 1, 'solo la modalidad ganada debe revelar su medalla');
    assert.match(await page.locator('#workspaceRankingMedalsPanel').innerText(), /3 de 3 problemas resueltos correctamente/);
    assert.equal(await page.locator('#workspaceLevel').innerText(), 'Nivel 1', 'la medalla oro de Problemas suma tres puntos al nivel global');
    await page.evaluate(() => workspaceSelectPersonalMedalMode('operations'));
    assert.equal(await page.locator('#workspaceRankingMedalsPanel .workspace-medal-op-card').count(), 4, 'Operaciones muestra una tarjeta por operación');
    assert.equal(await page.locator('#workspaceRankingMedalsPanel .workspace-medal-slot.has-medal').count(), 0, 'no revela medallas de Operaciones sin aciertos suficientes');
    assert.match(await page.locator('#workspaceRankingMedalsPanel').innerText(), /Progreso 0\/20/);
    await page.evaluate(() => workspaceSelectPersonalMedalMode('problems'));
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('#workspaceRankingMedalsPanel').evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1), true, 'la pestaña de medallas no debe desbordarse en pantalla angosta');

    const teacher = await context.newPage();
    teacher.on('pageerror', error => pageErrors.push(error.message));
    await teacher.goto(`${base}/maestro`, { waitUntil: 'domcontentloaded' });
    await teacher.locator('input[type="text"]').first().fill('admin');
    await teacher.locator('input[type="password"]').first().fill('medals-test');
    await teacher.getByRole('button', { name: /entrar/i }).click();
    await teacher.getByText('Ana Medallas', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
    await teacher.getByText('Nivel 1', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    await teacher.locator('[aria-label="0 de 5 puntos para el siguiente nivel"]').waitFor({ state: 'visible', timeout: 5000 });

    await playOperations('+', 80);
    await page.evaluate(async () => { await workspaceLoadPersonalRanking(); workspaceSelectPersonalRankingTab('medals'); workspaceSelectPersonalMedalMode('operations'); });
    const operationCards = page.locator('#workspaceRankingMedalsPanel .workspace-medal-op-card');
    assert.equal(await operationCards.count(), 4, 'Operaciones debe mostrar cuatro tarjetas');
    assert.equal(await page.locator('#workspaceRankingMedalsPanel .workspace-medal-slot.has-medal').count(), 1, '80 aciertos deben revelar solo la medalla de Suma');
    const sumCard = operationCards.filter({ hasText: 'Suma' }).first();
    const cardBox = await sumCard.boundingBox();
    const medalBox = await sumCard.locator('.workspace-medal-slot.has-medal').boundingBox();
    assert.ok(Math.abs((cardBox.x + cardBox.width / 2) - (medalBox.x + medalBox.width / 2)) <= 1, 'la medalla debe quedar centrada en su recuadro');
    assert.equal(medalBox.width, medalBox.height, 'la medalla debe mantener su proporción cuadrada');
    assert.match(await sumCard.locator('.workspace-medal-slot.has-medal').getAttribute('style'), /medallas-operacion-suma-triangular-v1\.png/);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('#workspaceRankingMedalsPanel').evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1), true, 'Operaciones no debe desbordarse en pantalla angosta');

    assert.deepEqual(pageErrors, [], `el recorrido no debe producir errores de navegador: ${pageErrors.join('; ')}`);
    console.log('OK: medallas de Cálculo y Problemas por ventanas de 3 partidas, nivel dinámico, pestaña de medallas y panel docente.');
  } catch (error) {
    if (serverOutput) error.message += `\nServidor temporal:\n${serverOutput}`;
    throw error;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server && server.exitCode === null) {
      server.kill('SIGINT');
      await Promise.race([new Promise(resolve => server.once('exit', resolve)), wait(3000)]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
