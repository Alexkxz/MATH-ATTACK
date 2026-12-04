'use strict';

// Browser regression for the division controls in the Operations configurator.
// The server writes only to a fresh OS temp directory; no student fixture is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PASSWORD = 'synthetic-operations-division-ui';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const socket = net.createServer(); socket.once('error', reject);
  socket.listen(0, '127.0.0.1', () => { const port = socket.address().port; socket.close(error => error ? reject(error) : resolve(port)); });
});
function removeTemp(dir) {
  const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(dir));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`Unsafe temp cleanup blocked: ${dir}`);
  fs.rmSync(dir, { recursive: true, force: true });
}
async function stop(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGINT');
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), wait(5000)]);
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
}
function writeFixture(dataDir) {
  const fixture = {
    'pruebas.json': { schemaVersion: 1, tests: [], attempts: [], results: [], events: [] },
    'players.json': [], 'ranking.json': [], 'groups.json': { schemaVersion: 1, groups: [] },
    'config.json': { adminUsername: 'admin', adminPassword: PASSWORD },
    'devices.json': [], 'aureosLog.json': [],
  };
  for (const [name, data] of Object.entries(fixture)) fs.writeFileSync(path.join(dataDir, name), JSON.stringify(data), 'utf8');
}

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-ops-div-ui-'));
  const dataDir = path.join(temp, 'data'); fs.mkdirSync(dataDir);
  writeFixture(dataDir);
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, windowsHide: true, env: {
    ...process.env, PORT: String(port), MATH_ATTACK_DATA_PATH: dataDir,
    MATH_ATTACK_TESTS_PATH: path.join(dataDir, 'pruebas.json'),
    MATH_ATTACK_GROUPS_PATH: path.join(dataDir, 'groups.json'),
    MATH_ATTACK_LOG_PATH: path.join(dataDir, 'server.log'),
  }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', chunk => { output += chunk.toString(); }); child.stderr.on('data', chunk => { output += chunk.toString(); });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 120; attempt++) {
      if (child.exitCode !== null) break;
      try { if ((await fetch(`${base}/api/exam/status`)).ok) { ready = true; break; } } catch (_) { /* wait for server startup */ }
      await wait(100);
    }
    assert(ready, `temporary server did not start${output ? `: ${output}` : ''}`);
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.addInitScript(password => { sessionStorage.setItem('maestroAuth', '1'); sessionStorage.setItem('maestroPwd', password); }, PASSWORD);
    await page.goto(`${base}/maestro`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'PRUEBAS' }).click();
    await page.getByRole('button', { name: /Nueva prueba/ }).click();
    await page.locator('[data-test-mode="operations"]').click();
    await page.locator('[data-test-mode="individual"]').click();
    const operations = page.locator('[data-test-mode-config="operations"]');
    const divToggle = operations.locator('[data-operation="div"]');
    await divToggle.click();
    const settings = operations.locator('[data-operation-config="div"]');
    const digit = (kind, value) => settings.locator(`[data-operations-division-digits="${kind}"][data-value="${value}"]`);
    const condition = value => settings.locator(`[data-operations-division-condition="${value}"]`);

    const pairQty = (dividendDigits, divisorDigits) => settings.locator(`[data-operations-distribution-count="div"][data-digit-pair="${dividendDigits}x${divisorDigits}"]`);
    const subtotal = settings.locator('[data-operations-distribution-total="div"]');
    assert.match(await operations.innerText(), /precargan 10 ejercicios/i, 'the initial amount is disclosed when the operation is activated');
    const operationTotal = operations.locator('[data-operation-question-total="div"]');
    assert.equal((await operationTotal.innerText()).trim(), '10 preguntas');
    await pairQty(3, 2).fill('12');
    assert.match(await subtotal.innerText(), /22 preguntas/, 'subtotal includes the 10 preloaded questions plus the 12 configured for 3x2');
    assert.equal((await operationTotal.innerText()).trim(), '22 preguntas', 'the operation card total updates with the digit distribution');
    assert.equal(await pairQty(1, 1).count(), 1);
    assert.equal(await pairQty(1, 2).count(), 0, 'a divisor cannot have more digits than the dividend');
    assert.equal(await pairQty(4, 2).count(), 1);

    for (const value of ['exact', 'remainder', 'mixed']) {
      await condition(value).click();
      assert.equal(await condition(value).getAttribute('aria-pressed'), 'true', 'condition must become selected');
      assert.equal(await condition(['exact', 'remainder', 'mixed'].filter(other => other !== value).at(0)).getAttribute('aria-pressed'), 'false', 'only one condition may be selected');
    }
    assert.match(await settings.innerText(), /reparte.*igual posible/i, 'mixed divisions must explain the balanced distribution');

    // A one-digit dividend and divisor provide 58 distinct non-exact exercises.
    await pairQty(3, 2).fill('0');
    await condition('remainder').click();
    await pairQty(1, 1).fill('59');
    const startButton = page.locator('[data-save-start]');
    await page.waitForTimeout(250);
    const alertText = (await page.locator('[role="alert"]').allInnerTexts()).join(' | ');
    assert.match(alertText, /no permite 59 ejercicios distintos/i, 'client validation should state that the one-digit pair has 58 non-exact exercises');
    assert.equal(await startButton.isDisabled(), true, 'impossible remainder configuration must block starting');

    await pairQty(1, 1).fill('58');
    assert.equal(await startButton.isDisabled(), false, 'restoring a feasible count should clear the client validation block');
    console.log('PASS: Operations division browser UI, exact digit distribution, condition state, and impossible-combination validation.');
    console.log('PASS: temporary server persistence used only synthetic files under OS temp.');
    await context.close();
  } finally {
    if (browser) await browser.close();
    await stop(child);
    removeTemp(temp);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
