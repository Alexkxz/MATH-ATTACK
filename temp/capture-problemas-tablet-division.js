'use strict';

// Captura de diseño de Problemas usando una API de demostración de solo lectura.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const OUTPUT_DIR = path.join(ROOT, 'evidence', `problemas-completa-division-tablet-${stamp}`);
const MIME = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.webp': 'image/webp',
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
        res.end(JSON.stringify({ ok: false, error: 'Read-only design capture' }));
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
    const page = await browser.newPage({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/math-attack.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window._entrarAlJuego === 'function');
    await page.evaluate(() => {
      musicMuted = true; sfxMuted = true; vfxEnabled = false;
      localStorage.setItem(SET_KEY, JSON.stringify({ musicMuted: true, sfxMuted: true, vfxEnabled: false }));
      localStorage.setItem(workspaceMusicStorageKey, 'off');
      workspaceMusicState.userDisabled = true; workspaceMusicState.playing = false;
      window.sendSessionUpdate = () => {};
      window.sendSaveResult = () => {};
      window.startSessionReporting = () => {};
      window.stopSessionReporting = () => {};
      window.sendGameCheckpoint = () => {};
      window.queueProgressCheckpoint = () => {};
      window.workspaceMusicPauseForGame = () => {};
      window.workspaceMusicResumeAfterGame = () => {};
      window.stopBgMusic = () => {};
      window.playCorrect = () => {}; window.playWrong = () => {};
      window.playVictory = () => {}; window.playGameOver = () => {};
      window.launchResultsConfetti = () => {};
      _entrarAlJuego('Vista previa');
    });

    const navProblems = page.locator('#workspaceSidebar .workspace-nav-item[onclick*="selectWorkspaceProblems"]');
    await navProblems.click();
    await page.locator('[data-problem-kind="complete"]').waitFor({ state: 'visible' });
    await page.locator('#workspaceActivityCard').screenshot({ path: path.join(OUTPUT_DIR, '01-configuracion-modalidad.png'), animations: 'disabled' });

    await page.locator('[data-problem-kind="complete"]').click();
    await page.locator('#workspaceActivityCard').screenshot({ path: path.join(OUTPUT_DIR, '02-configuracion-completa.png'), animations: 'disabled' });
    await page.locator('#workspaceProblemCount').evaluate(input => {
      input.value = '1'; input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const progressiveQueue = await page.evaluate(async () => {
      await ensureProblemBankLoaded();
      problemTargetCount = 40;
      const queue = buildProblemQueue();
      const counts = Object.fromEntries(Object.keys(PROBLEM_OPERATION_LABELS).map(op => [op, queue.filter(problem => problem.op === op).length]));
      const levels = queue.map(problem => problem.difficulty || 1);
      return { count: queue.length, counts, levels, ascending: levels.every((level, index) => index === 0 || levels[index - 1] <= level) };
    });
    if (progressiveQueue.count !== 40 || Object.values(progressiveQueue.counts).some(count => count !== 10) || !progressiveQueue.ascending || Math.max(...progressiveQueue.levels) !== 5) {
      throw new Error(`El banco no progresa de forma equilibrada: ${JSON.stringify(progressiveQueue)}`);
    }
    await page.evaluate(() => { window.buildProblemQueue = () => [makeProblemQuestion(PROBLEM_BANK.find(problem => problem.id === 'd50'))]; });
    await page.locator('[data-problem-start]').click();
    await page.waitForFunction(() => document.getElementById('gameScreen')?.classList.contains('active'), null, { timeout: 12000 });
    await page.waitForFunction(() => document.getElementById('questionText')?.classList.contains('problem-generating'), null, { timeout: 5000 });
    const generationStartedAt = Date.now();
    await page.waitForTimeout(850);
    await page.screenshot({ path: path.join(OUTPUT_DIR, '03-escenario-generando.png'), animations: 'disabled' });
    await page.waitForFunction(() => !document.getElementById('questionText')?.classList.contains('problem-generating'), null, { timeout: 6000 });
    const generationDurationMs = Date.now() - generationStartedAt;
    if (generationDurationMs < 2500 || generationDurationMs > 10000) throw new Error(`La generación del enunciado duró ${generationDurationMs} ms.`);
    const operation = await page.evaluate(() => questions[qIndex].op);
    const operationButton = page.locator('#optionsGrid .opt-btn').filter({ hasText: 'visi' });
    if (operation !== '\u00f7') throw new Error('Operaci?n inesperada');
    await operationButton.click();
    await page.waitForFunction(() => document.getElementById('verticalInlineInput') || document.querySelector('#verticalNotebook input'), null, { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.evaluate(() => { verticalOpState.cursor = verticalOpState.steps.length; renderVerticalNotebook(); });
    await page.waitForTimeout(100);
    const stageState = await page.evaluate(() => {
      const prompt = document.querySelector('#questionText');
      const notebook = document.querySelector('#verticalNotebook');
      const p = prompt.getBoundingClientRect(), n = notebook.getBoundingClientRect();
      return {
        prompt: prompt.textContent.trim(), promptVisible: getComputedStyle(prompt).display !== 'none' && p.height > 0,
        notebookVisible: getComputedStyle(notebook).display !== 'none' && n.height > 0,
        promptBottom: Math.round(p.bottom), notebookTop: Math.round(n.top),
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
        notebookScroll: {scrollHeight: $('verticalNotebook').scrollHeight, clientHeight: $('verticalNotebook').clientHeight, overflowY: getComputedStyle($('verticalNotebook')).overflowY, canScroll: $('verticalNotebook').scrollHeight > $('verticalNotebook').clientHeight + 1},
      };
    });
    if (!stageState.promptVisible || !stageState.notebookVisible || stageState.promptBottom > stageState.notebookTop + 1 || stageState.overflowX) {
      throw new Error(`Enunciado y cuaderno no se acomodan bien: ${JSON.stringify(stageState)}`);
    }
    await page.screenshot({ path: path.join(OUTPUT_DIR, '03-div-820x1180-top.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(OUTPUT_DIR, '03-div-768x1024-top.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(100);
    const mobileState = await page.evaluate(() => {
      const prompt = document.querySelector('#questionText').getBoundingClientRect();
      const notebook = document.querySelector('#verticalNotebook').getBoundingClientRect();
      const card = document.querySelector('#questionCard').getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
        promptBottom: Math.round(prompt.bottom), notebookTop: Math.round(notebook.top),
        notebookBottom: Math.round(notebook.bottom), cardBottom: Math.round(card.bottom),
      };
    });
    if (mobileState.overflowX || mobileState.promptBottom > mobileState.notebookTop + 1 || mobileState.notebookBottom > mobileState.cardBottom + 1) {
      throw new Error(`Escenario móvil desbordado: ${JSON.stringify(mobileState)}`);
    }
    await page.screenshot({ path: path.join(OUTPUT_DIR, '03-div-768x1024-scrolled.png'), animations: 'disabled' });
    await page.locator('#verticalNotebook').evaluate(el => el.scrollTo(0, el.scrollHeight)); await page.waitForTimeout(80); await page.screenshot({path:path.join(OUTPUT_DIR,'03-div-768x1024-internal-scroll.png')});
    await page.setViewportSize({ width: 820, height: 1180 }); await page.locator('#verticalNotebook').evaluate(el => el.scrollTo(0, el.scrollHeight)); await page.waitForTimeout(80); await page.screenshot({path:path.join(OUTPUT_DIR,'03-div-820x1180-internal-scroll.png')});
    await page.setViewportSize({ width: 820, height: 1180 });

    await page.evaluate(() => submitWriteStandard(correctAns));
    await page.waitForFunction(() => document.getElementById('resultsScreen')?.classList.contains('active'), null, { timeout: 8000 });
    await page.locator('#resultsScreen').screenshot({ path: path.join(OUTPUT_DIR, '04-resultados-completa-820x1180.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(100);
    await page.locator('#resultsScreen').screenshot({ path: path.join(OUTPUT_DIR, '04-resultados-completa-768x1024.png'), animations: 'disabled' });

    const resultState = await page.evaluate(() => ({
      title: document.querySelector('#rModeTitle')?.textContent,
      reviewRows: [...document.querySelectorAll('#problemResultsList .problem-results-row')].map(row => row.innerText),
      errors: [],
    }));
    const correctedStepReview = await page.evaluate(() => {
      recordProblemReview({ problemId: 'ui-check', problem: 'Caso de verificación' }, 'solve', 'Paso: 5', false, '4');
      renderProblemResults();
      return document.querySelector('#problemResultsList .problem-results-row:last-child')?.innerText || '';
    });
    if (!correctedStepReview.includes('Paso corregido') || !correctedStepReview.includes('Tu respuesta: 5 · Correcta: 4') || correctedStepReview.includes('Se repetirá')) {
      throw new Error(`Los errores corregidos del cuaderno se muestran incorrectamente: ${correctedStepReview}`);
    }
    resultState.correctedStepReviewCheck = correctedStepReview;
    resultState.errors = pageErrors;
    if (!resultState.title?.includes('Problemas') || !resultState.reviewRows.length || pageErrors.length) {
      throw new Error(`Resultados incompletos o errores de navegador: ${JSON.stringify(resultState)}`);
    }
    console.log(JSON.stringify({ outputDir: OUTPUT_DIR, progressiveQueue, generationDurationMs, stageState, resultState }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
