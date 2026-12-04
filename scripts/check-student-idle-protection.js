'use strict';

// Inactividad del alumno:
//  - Menús: aviso a los 2 min y cierre de sesión a los 3 min sin actividad.
//  - Esperando en una sala (anfitrión o invitado): aviso a los 4 min y cierre a los 5 min.
//    Cerrar antes deshace la sala de los demás.
//  - Mover el cursor o tocar la pantalla cancela el aviso y reinicia el conteo.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require(path.join(process.cwd(), 'node_modules', 'playwright'));

const MIN = 60 * 1000;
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

async function loggedInPage(browser, baseUrl, name) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`${baseUrl}/math-attack.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => serverAvailable === true, null, { timeout: 8000 });
  await page.evaluate(async playerName => {
    document.getElementById('loginNameInput').value = playerName;
    document.getElementById('loginPinInput').value = '1234';
    await doLogin();
  }, name);
  await page.waitForFunction(() => Boolean(currentPlayer?.id) && _studentSessionLifecycleActive, null, { timeout: 8000 });
  return page;
}

const loggedIn = page => page.evaluate(() => Boolean(currentPlayer?.id));
const warning = page => page.evaluate(() => {
  const box = document.getElementById('studentSessionWarning');
  const visible = Boolean(box) && getComputedStyle(box).display !== 'none';
  return { visible, text: visible ? box.textContent : '' };
});
// Simula `ms` de inactividad y deja correr el vigilante (revisa cada 1 s).
const idleFor = async (page, ms) => {
  await page.evaluate(value => { _studentSessionLastActivity = Date.now() - value; }, ms);
  await page.waitForTimeout(1600);
};
const touch = async page => { await page.mouse.move(120 + Math.floor(Math.random() * 50), 140); await page.waitForTimeout(300); };

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-idle-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify([
    { id: 'idle-1', name: 'IdleUno', pin: '1234', aureos: 100 },
    { id: 'idle-2', name: 'IdleDos', pin: '1234', aureos: 100 },
  ]));

  let child;
  let browser;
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
    browser = await chromium.launch({ headless: true });

    // 1) Menú: sin aviso antes de los 2 min; aviso a los 2; mover el cursor lo cancela; cierre a los 3.
    const menu = await loggedInPage(browser, baseUrl, 'IdleUno');
    await idleFor(menu, 1.5 * MIN);
    assert.equal((await warning(menu)).visible, false, 'en el menú no hay aviso antes de los 2 min');
    await idleFor(menu, 2.5 * MIN);
    const menuWarning = await warning(menu);
    assert.equal(menuWarning.visible, true, 'en el menú el aviso aparece a los 2 min');
    assert.match(menuWarning.text, /Mueve el cursor o toca la pantalla/);
    assert.match(menuWarning.text, /mantener tu sesión/);
    assert.equal(await loggedIn(menu), true, 'con el aviso visible la sesión sigue abierta');
    await touch(menu);
    assert.equal((await warning(menu)).visible, false, 'mover el cursor cancela el aviso');
    await idleFor(menu, 1 * MIN);
    assert.equal((await warning(menu)).visible, false, 'tras la actividad el conteo se reinicia');
    await idleFor(menu, 3.5 * MIN);
    assert.equal(await loggedIn(menu), false, 'en el menú, 3 min sin actividad cierran la sesión');
    assert.equal((await warning(menu)).visible, false, 'al cerrar la sesión desaparece el aviso');
    await menu.close();

    // 2) Sala: el anfitrión crea una sala y un invitado entra.
    const host = await loggedInPage(browser, baseUrl, 'IdleUno');
    await host.locator('#workspaceSidebar .workspace-nav-item[onclick*="selectWorkspaceMode(this,\'online\')"]').click();
    await host.waitForFunction(() => document.querySelector('#lanLobby')?.classList.contains('visible'), null, { timeout: 10000 });
    await host.locator('#lanCreateMaxPlayers').selectOption('3');
    await host.evaluate(() => lanCreateRoom());
    await host.waitForFunction(() => document.querySelector('#mpModeSelect')?.classList.contains('visible'), null, { timeout: 5000 });
    await host.locator('.mp-mode-btn[data-mpmode="race"]').click();
    await host.locator('#mpStartModeBtn').click();
    await host.waitForFunction(() => document.querySelector('#step3Screen')?.classList.contains('active'), null, { timeout: 5000 });
    await host.evaluate(() => goS3aToS3bMP());
    await host.waitForFunction(() => document.querySelector('#step3bScreen')?.classList.contains('active'), null, { timeout: 5000 });
    await host.locator('#s3StartBtn').click();
    await host.waitForFunction(() => Boolean(lanRoomId) && document.querySelector('#lanHosting')?.classList.contains('visible'), null, { timeout: 5000 });
    const roomId = await host.evaluate(() => lanRoomId);

    const guest = await loggedInPage(browser, baseUrl, 'IdleDos');
    await guest.locator('#workspaceSidebar .workspace-nav-item[onclick*="selectWorkspaceMode(this,\'online\')"]').click();
    await guest.waitForFunction(() => document.querySelector('#lanLobby')?.classList.contains('visible'), null, { timeout: 10000 });
    await guest.evaluate(id => lanJoinRoom(id), roomId);
    await guest.waitForFunction(() => document.querySelector('#lanGuestWait')?.classList.contains('visible'), null, { timeout: 5000 });
    await host.waitForFunction(() => mpPlayers.length >= 2, null, { timeout: 5000 });

    // Más de 3 min (límite de menús) pero menos de 4: ni aviso ni cierre en la sala.
    await Promise.all([idleFor(host, 3.5 * MIN), idleFor(guest, 3.5 * MIN)]);
    for (const [label, page] of [['anfitrión', host], ['invitado', guest]]) {
      assert.equal(await loggedIn(page), true, `${label}: a los 3.5 min en la sala la sesión sigue abierta`);
      assert.equal((await warning(page)).visible, false, `${label}: sin aviso antes de los 4 min en la sala`);
    }

    // A los 4 min: aviso de sala para los dos, sesión abierta, sala intacta.
    await Promise.all([idleFor(host, 4.5 * MIN), idleFor(guest, 4.5 * MIN)]);
    for (const [label, page] of [['anfitrión', host], ['invitado', guest]]) {
      const shown = await warning(page);
      assert.equal(shown.visible, true, `${label}: aviso a los 4 min en la sala`);
      assert.match(shown.text, /seguir esperando en la sala/);
      assert.equal(await loggedIn(page), true, `${label}: con el aviso la sesión sigue abierta`);
    }
    assert.equal(await host.evaluate(() => mpPlayers.length), 2, 'el invitado sigue dentro de la sala');

    // El anfitrión mueve el cursor: se cancela su aviso y la sala sigue viva.
    await touch(host);
    assert.equal((await warning(host)).visible, false, 'el anfitrión cancela el aviso al mover el cursor');

    // El invitado no responde: a los 5 min se cierra su sesión.
    await idleFor(guest, 5.5 * MIN);
    assert.equal(await loggedIn(guest), false, 'invitado: 5 min sin actividad en la sala cierran la sesión');

    // El anfitrión tampoco responde: a los 5 min se cierra la suya.
    await idleFor(host, 5.5 * MIN);
    assert.equal(await loggedIn(host), false, 'anfitrión: 5 min sin actividad en la sala cierran la sesión');

    console.log('OK: menús avisan a los 2 min y cierran a los 3; salas avisan a los 4 y cierran a los 5; la actividad cancela el aviso.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (child && child.exitCode === null) child.kill();
    await wait(200);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exit(1); });
