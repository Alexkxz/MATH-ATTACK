'use strict';

// Misiones > Zona Asteroide:
//  - El botón "Jugar" queda dentro de su tarjeta y recibe el clic en tamaños de tablet y laptop pequeña.
//  - Pagar abre la ventana del juego (un cobro de 100 Áureos).
//  - Recargar o cerrar la partida en curso pide confirmación (cada pago abre una sola partida).
//  - Recargar NO reabre el juego (no regala partidas): muestra una pantalla que explica qué pasó.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require(path.join(process.cwd(), 'node_modules', 'playwright'));

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(error => (error ? reject(error) : resolve(port))); });
  });
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-arcade-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify(
    ['Uno', 'Dos', 'Tres'].map((name, index) => ({ id: `arcade-${index + 1}`, name: `Arcade${name}`, pin: '1234', aureos: 1000 }))));
  let child; let browser;
  try {
    const port = await getFreePort();
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: { ...process.env, PORT: String(port), MATH_ATTACK_DATA_PATH: dataDir, MATH_ATTACK_TESTS_PATH: path.join(tempDir, 'pruebas.json'), MATH_ATTACK_GROUPS_PATH: path.join(tempDir, 'groups.json'), MATH_ATTACK_LOG_PATH: path.join(tempDir, 'server.log') },
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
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

    const login = async (page, name) => {
      await page.goto(`${baseUrl}/math-attack.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => serverAvailable === true, null, { timeout: 8000 });
      await page.evaluate(async playerName => { document.getElementById('loginNameInput').value = playerName; document.getElementById('loginPinInput').value = '1234'; await doLogin(); }, name);
      await page.waitForFunction(() => Boolean(currentPlayer?.id) && soloWS && soloWS.readyState === 1, null, { timeout: 10000 });
      await page.locator('#workspaceSidebar .workspace-nav-item', { hasText: 'Misiones' }).first().click();
      await page.locator('.workspace-arcade-card-live').waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForTimeout(300);
    };

    // 1) El botón "Jugar" no se recorta ni queda tapado en tamaños de tablet y laptop pequeña.
    for (const [width, height] of [[1366, 768], [1280, 720], [1024, 768], [820, 1180], [768, 1024], [390, 844], [360, 640]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      await login(page, 'ArcadeUno');
      const layout = await page.evaluate(() => {
        const card = document.querySelector('.workspace-arcade-card-live'), button = card.querySelector('.workspace-arcade-play');
        const cardBox = card.getBoundingClientRect(), box = button.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, Math.min(box.top + box.height / 2, innerHeight - 1));
        return { inside: box.top >= cardBox.top - 0.5 && box.bottom <= cardBox.bottom + 0.5, hit: !!hit && (hit === button || button.contains(hit)), hscroll: document.documentElement.scrollWidth > innerWidth };
      });
      assert.equal(layout.inside, true, `${width}x${height}: el botón Jugar debe quedar dentro de su tarjeta`);
      assert.equal(layout.hit, true, `${width}x${height}: el clic en Jugar debe llegar al botón`);
      assert.equal(layout.hscroll, false, `${width}x${height}: sin desplazamiento horizontal`);
      await context.close();
    }

    // 2) Pagar abre el juego; recargar pide confirmación y no reabre la partida.
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await login(page, 'ArcadeDos');
    await page.locator('.workspace-arcade-card-live .workspace-arcade-play').click();
    await page.locator('#arcadeConfirm').waitFor({ state: 'visible', timeout: 5000 });
    const popupPromise = context.waitForEvent('page', { timeout: 8000 });
    await page.locator('#arcadeConfirmButton').click();
    const popup = await popupPromise;
    await popup.waitForURL(/\/arcade\/zona-asteroide\?ticket=/, { timeout: 15000 });
    await popup.waitForLoadState('domcontentloaded');
    assert.equal(await popup.title(), 'Zona Asteroide');
    assert.equal(await page.evaluate(() => currentPlayer.aureos), 900, 'se cobran 100 Áureos');

    await popup.mouse.click(200, 200);          // el aviso de salida exige que el alumno haya interactuado con la página
    await popup.keyboard.press('Space');
    const dialogs = [];
    popup.on('dialog', async dialog => { dialogs.push(dialog.type()); await dialog.accept(); });
    await popup.reload({ waitUntil: 'domcontentloaded' });
    assert.deepEqual(dialogs, ['beforeunload'], 'recargar la partida en curso debe pedir confirmación');
    const text = await popup.evaluate(() => document.body.innerText);
    assert.match(text, /ya se us/i, 'la pantalla explica que el pase ya se usó');
    assert.match(text, /Misiones/, 'la pantalla indica volver a Misiones');
    assert.equal(await popup.locator('canvas').count(), 0, 'recargar no reabre el juego (no regala partidas)');
    const fits = await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.equal(fits, true, 'la pantalla de pase usado no desborda');
    assert.equal(await page.evaluate(() => currentPlayer.aureos), 900, 'recargar no vuelve a cobrar ni a devolver Áureos');
    await context.close();

    console.log('OK: el botón Jugar es alcanzable en 7 tamaños, pagar abre el juego, recargar pide confirmación y no reabre la partida.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (child && child.exitCode === null) child.kill();
    await wait(200);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exit(1); });
