'use strict';

// Captura los escenarios de identificación de palabras clave y operaciones.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const OUTPUT_DIR = path.join(ROOT, 'evidence', `problemas-identificacion-${stamp}`);
const MIME = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.webp': 'image/webp',
};

function mockApi(pathname) {
  if (pathname === '/api/players' || pathname === '/api/ranking' || pathname === '/api/players/aureos-log') return [];
  if (pathname === '/api/connections') return { connections: [], log: [] };
  return { ok: true, active: false, players: [], sessions: [], results: [] };
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    if (pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Read-only capture' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(mockApi(pathname)));
      return;
    }
    const relative = pathname === '/' ? 'math-attack.html' : decodeURIComponent(pathname.slice(1));
    const filePath = path.resolve(ROOT, relative);
    if (!filePath.startsWith(ROOT + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  server.on('upgrade', (_req, socket) => socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const results = [];
    for (const scenario of [
      { kind: 'keywords', bankId: 'r1', file: '01-escenario-palabras-clave.png' },
      { kind: 'operation', bankId: 'r1', file: '02-escenario-operaciones.png' },
    ]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
      const pageErrors = [];
      const networkIssues = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('requestfailed', request => networkIssues.push(`${request.url()}: ${request.failure()?.errorText}`));
      page.on('console', message => { if (message.type() === 'error') networkIssues.push(`console: ${message.text()}`); });
      await page.goto(`http://127.0.0.1:${server.address().port}/math-attack.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof window._entrarAlJuego === 'function');
      await page.evaluate(() => {
        musicMuted = true; sfxMuted = true; vfxEnabled = false;
        localStorage.setItem(SET_KEY, JSON.stringify({ musicMuted: true, sfxMuted: true, vfxEnabled: false }));
        localStorage.setItem(workspaceMusicStorageKey, 'off');
        workspaceMusicState.userDisabled = true; workspaceMusicState.playing = false;
        window.sendSessionUpdate = () => {}; window.sendSaveResult = () => {};
        window.startSessionReporting = () => {}; window.stopSessionReporting = () => {};
        window.sendGameCheckpoint = () => {}; window.queueProgressCheckpoint = () => {};
        window.workspaceMusicPauseForGame = () => {}; window.workspaceMusicResumeAfterGame = () => {};
        window.stopBgMusic = () => {}; window.playCorrect = () => {}; window.playWrong = () => {};
        window.playVictory = () => {}; window.playGameOver = () => {}; window.launchResultsConfetti = () => {};
        _entrarAlJuego('Vista previa');
      });
      await page.locator('#workspaceSidebar .workspace-nav-item[onclick*="selectWorkspaceProblems"]').click();
      await page.locator(`[data-problem-kind="${scenario.kind}"]`).click();
      await page.locator('#workspaceProblemCount').evaluate(input => {
        input.value = '1'; input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.evaluate(bankId => {
        const secondId='r2';
        window.buildProblemQueue = () => [makeProblemQuestion(PROBLEM_BANK.find(problem => problem.id === bankId)),makeProblemQuestion(PROBLEM_BANK.find(problem => problem.id === secondId))];
      }, scenario.bankId);
      await page.locator('[data-problem-start]').click();
      await page.waitForFunction(() => document.getElementById('gameScreen')?.classList.contains('active'), null, { timeout: 12000 }).catch(async error => {
        const state = await page.evaluate(() => ({ status: document.getElementById('workspaceStatusText')?.textContent, bankSize: PROBLEM_BANK.length }));
        throw new Error(`${error.message}; state=${JSON.stringify(state)}; pageErrors=${JSON.stringify(pageErrors)}; networkIssues=${JSON.stringify(networkIssues)}`);
      });
      await page.waitForFunction(() => document.getElementById('questionText')?.classList.contains('problem-generating'), null, { timeout: 5000 });
      await page.waitForFunction(() => !document.getElementById('questionText')?.classList.contains('problem-generating'), null, { timeout: 6000 });
      const state = await page.evaluate(() => ({
        prompt: document.querySelector('#questionText')?.textContent.trim(),
        choices: [...document.querySelectorAll('#optionsGrid .opt-btn:not(:disabled)')].map(button => button.textContent.trim()),
        mode: document.querySelector('.game-mode-kicker')?.textContent || '',
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      }));
      if (pageErrors.length || !state.prompt || state.choices.length !== 4 || state.overflowX) {
        throw new Error(`Escenario ${scenario.kind} incompleto: ${JSON.stringify({ state, pageErrors })}`);
      }
      await page.screenshot({ path: path.join(OUTPUT_DIR, scenario.file), animations: 'disabled' });
      const correctChoice=page.locator('#optionsGrid .opt-btn').filter({ hasText: scenario.kind==='keywords'?'compró':'resta' });
      await correctChoice.click();
      await page.waitForFunction(() => document.getElementById('questionText')?.textContent.includes('Julia')&&document.getElementById('questionText')?.classList.contains('problem-generating'), null, { timeout: 5000 });
      const secondGenerationStart=Date.now();
      await page.waitForFunction(() => document.getElementById('questionText')?.textContent.includes('Julia')&&!document.getElementById('questionText')?.classList.contains('problem-generating'), null, { timeout: 6000 });
      const secondGenerationDurationMs=Date.now()-secondGenerationStart;
      if(secondGenerationDurationMs<2850||secondGenerationDurationMs>3700)throw new Error(`La segunda animación en ${scenario.kind} duró ${secondGenerationDurationMs} ms.`);
      results.push({ ...scenario, state, secondGenerationDurationMs, pageErrors });
      await page.close();
    }
    console.log(JSON.stringify({ outputDir: OUTPUT_DIR, results }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
