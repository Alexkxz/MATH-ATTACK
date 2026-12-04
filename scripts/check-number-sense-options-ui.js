'use strict';

const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startTestServer } = require('./server-test-utils');

async function main() {
  console.log('Iniciando servidor de prueba...');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-number-sense-ui-'));
  for (const [name, value] of Object.entries({ 'players.json': [], 'ranking.json': [], 'devices.json': [], 'aureosLog.json': [], 'config.json': {}, 'groups.json': { schemaVersion: 1, groups: [], events: [] }, 'pruebas.json': { schemaVersion: 1, tests: [], assignments: [], attempts: [], checkpoints: [], results: [], events: [] } })) {
    fs.writeFileSync(path.join(dataDir, name), JSON.stringify(value), 'utf8');
  }
  const testServer = await startTestServer({ waitPath: '/api/ranking/avatars', dataDir });
  console.log('Servidor listo; iniciando navegador...');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(20000);
  const results = [];
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const check = (name, ok, detail) => results.push({ name, ok, detail });
  try {
    for (const mode of ['number-writing', 'number-reading']) {
      console.log(`Probando flujo ${mode}...`);
      await page.goto(testServer.baseUrl + '/math-attack.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => _entrarAlJuego('Prueba de Opciones'));
      await page.click('#workspaceSidebar .workspace-nav-item:nth-child(2)');
      await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="free"]').click();
      await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
      await page.locator('#workspaceWizardHost [data-wizard-action="answer"][data-value="options"]').click();
      await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
      await page.locator(`#workspaceWizardHost [data-wizard-action="sense-number"][data-value="${mode}"]`).click();
      const answerBeforeStart = await page.evaluate(() => ansMode);
      await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
      await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
      await page.locator('#workspaceWizardHost [data-wizard-action="start"]').click();
      await page.waitForSelector('#gameScreen.active', { timeout: 20000 });
      const game = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('#optionsGrid .opt-btn')];
        return {
          mode: setupMode,
          answer: ansMode,
          optionsVisible: getComputedStyle(document.querySelector('#optionsGrid')).display !== 'none',
          choices: buttons.map(button => button.textContent.trim()),
          correctIndexes: buttons.map((button, index) => isNumberSenseAnswerCorrect(currentPowerQuestion, button.textContent.trim()) ? index : -1).filter(index => index >= 0),
        };
      });
      check(`${mode}: presenta cuatro opciones y una respuesta correcta`, answerBeforeStart === 'options' && game.mode === mode && game.answer === 'options' && game.optionsVisible && game.choices.length === 4 && game.correctIndexes.length === 1, JSON.stringify({ answerBeforeStart, game }));
      await page.locator(`#opt${game.correctIndexes[0]}`).click();
      await page.waitForFunction(() => totalC + totalW > 0, null, { timeout: 3000 });
      const scored = await page.evaluate(() => ({ correct: totalC, wrong: totalW, questionIndex: qIndex }));
      check(`${mode}: selecciona la respuesta y registra el acierto`, scored.correct === 1 && scored.wrong === 0, JSON.stringify(scored));
    }

    await page.goto(testServer.baseUrl + '/math-attack.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => _entrarAlJuego('Prueba de campo ancho'));
    await page.click('#workspaceSidebar .workspace-nav-item:nth-child(2)');
    await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="free"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="answer"][data-value="write"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="sense-number"][data-value="number-reading"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="start"]').click();
    await page.waitForSelector('#gameScreen.active', { timeout: 20000 });
    const inputWidth = await page.locator('#writeInput').evaluate(input => ({
      width: input.getBoundingClientRect().width,
      className: input.className,
      cssWidth: getComputedStyle(input).width,
    }));
    check('Lectura de números: campo de escritura ancho', inputWidth.width >= 500 && inputWidth.className.includes('write-input-number-reading'), JSON.stringify(inputWidth));
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileInputWidth = await page.locator('#writeInput').evaluate(input => input.getBoundingClientRect().width);
    check('Lectura de números: campo adaptable a móvil', mobileInputWidth >= 270 && mobileInputWidth <= 390, `${mobileInputWidth}px en viewport de 390px`);
    check('Sin errores JavaScript durante el juego', pageErrors.length === 0, pageErrors.length ? pageErrors.join(' | ') : 'Sin pageerror');
  } finally {
    await browser.close();
    testServer.server.kill('SIGINT');
    const tempRoot = path.resolve(os.tmpdir());
    const relative = path.relative(tempRoot, path.resolve(dataDir));
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`Refusing unsafe temp cleanup: ${dataDir}`);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  for (const item of results) console.log(`[${item.ok ? 'PASS' : 'FAIL'}] ${item.name}: ${item.detail}`);
  const failed = results.filter(item => !item.ok);
  console.log(`Resultado: ${failed.length ? 'FALLÓ' : 'APROBADO'} — ${results.length - failed.length}/${results.length} validaciones correctas.`);
  if (failed.length) process.exitCode = 1;
}

main().catch(error => { console.error('ERROR FATAL:', error.message || error); process.exitCode = 1; });
