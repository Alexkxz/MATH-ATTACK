'use strict';

// Renderiza y verifica resultados individuales con datos efímeros de demostración.
// Sirve solo archivos estáticos; las rutas API no escriben en el almacén del juego.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'output', 'captura-resultados-operaciones.png');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
};

function mockApi(pathname) {
  if (pathname === '/api/players' || pathname === '/api/ranking') return [];
  if (pathname === '/api/players/aureos-log') return [];
  if (pathname === '/api/connections') return { connections: [], log: [] };
  return { ok: true, active: false, players: [], sessions: [], results: [] };
}

async function main() {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    if (pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Read-only capture fixture' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(mockApi(pathname)));
      return;
    }

    const relative = pathname === '/' ? 'math-attack.html' : decodeURIComponent(pathname.slice(1));
    const filePath = path.resolve(ROOT, relative);
    if (!filePath.startsWith(ROOT + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  server.on('upgrade', (_req, socket) => socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/math-attack.html`, { waitUntil: 'domcontentloaded' });

    await page.evaluate(() => {
      // Desconectar efectos externos y escritura para que esta prueba sea inocua.
      window.sendSessionUpdate = () => {};
      window.sendSaveResult = () => {};
      window.stopSessionReporting = () => {};
      window.stopVoiceCapture = () => {};
      window.stopBotSimulation = () => {};
      window.clearAllPowerEffects = () => {};
      window.clearMpWatchdog = () => {};
      window.stopBgMusic = () => {};
      window.workspaceMusicResumeAfterGame = () => {};
      window.saveToReg = () => {};
      window.playVictory = () => {};
      window.playGameOver = () => {};
      window.launchResultsConfetti = () => {};
      document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));

      window.eval(`
        gameMode = 'solo';
        setupMode = 'operations';
        gameType = 'timed';
        difficulty = 'medium';
        ansMode = 'options';
        pName = 'Alex';
        pName2 = '';
        currentPlayer = null;
        serverAvailable = false;
        currentGameId = 'screenshot-demo';
        _resultsShownGameId = null;
        _examPlaythrough = false;
        gameStartedAt = Date.now() - 168000;
        totalC = 18;
        totalW = 1;
        totalT = 1;
        qIndex = 20;
        questions = Array.from({ length: 20 }, (_, i) => ({ question: i + 1 }));
        gameScore = 8450;
        bestScore = 8000;
        streak = 8;
        vfxEnabled = false;
        multMin = 2;
        multMax = 9;
        qpt = 4;
        qptPerTable = 3;
        selectedCifras = 3;
        selectedOps = ['\u00d7','\u00f7','+','\u2212'];
        tblSelMode = 'all';
        selectedTbls = [2, 3, 4, 5, 6, 7, 8, 9];
        tblResults = { 'Ã—': ['correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','correct','wrong','timeout'] };
        tableDetailResults = { 'Ã—': { 2: ['correct','correct','correct'], 3: ['correct','correct','correct'], 4: ['correct','correct','wrong'], 5: ['correct','correct','correct'], 6: ['correct','correct','timeout'], 7: ['correct','correct','correct'], 8: ['correct','correct','correct'], 9: ['correct','correct','correct'] } };
        questions = [
          {op:'\u00d7',table:2,b:3},{op:'\u00f7',table:3,_divA:12},{op:'+',a:12,b:7},{op:'\u2212',a:18,b:6},
          {op:'\u00d7',table:2,b:4},{op:'\u00f7',table:3,_divA:15},{op:'+',a:21,b:9},{op:'\u2212',a:24,b:8},
          {op:'\u00d7',table:2,b:5},{op:'\u00f7',table:3,_divA:18},{op:'+',a:33,b:12},{op:'\u2212',a:30,b:11},
          {op:'\u00d7',table:4,b:2},{op:'\u00f7',table:4,_divA:20},{op:'+',a:47,b:13},{op:'\u2212',a:55,b:22},
          {op:'\u00d7',table:4,b:3},{op:'\u00f7',table:4,_divA:24},{op:'\u00d7',table:4,b:4},{op:'\u00f7',table:4,_divA:28}
        ];
        tblResults = {
          '\u00d7':['correct','correct','correct','correct','correct','wrong'],
          '\u00f7':['correct','correct','correct','correct','correct','timeout'],
          '+':['correct','correct','correct','correct'],
          '\u2212':['correct','correct','correct','correct']
        };
        tableDetailResults = {
          '\u00d7':{2:['correct','correct','correct'],4:['correct','correct','wrong']},
          '\u00f7':{3:['correct','correct','correct'],4:['correct','correct','timeout']},
          '+':{},'\u2212':{}
        };
        showResults();
      `);
    });

    await page.waitForFunction(() => document.querySelector('#resultsScreen')?.classList.contains('active'));
    await page.waitForFunction(() => {
      const screen = document.querySelector('#resultsScreen');
      return screen && !screen.getAnimations().some(animation => animation.playState === 'running');
    }, null, { timeout: 3000 });
    const result = await page.evaluate(() => ({
      title: document.querySelector('#rName')?.textContent || '',
      operationTitle: document.querySelector('#resultsOperationTitle')?.textContent || '',
      legend: document.querySelector('#legendEl')?.textContent || '',
      firstResultLabel: document.querySelector('#tblGrid .tg-lbl')?.textContent || '',
      resultLabels: [...document.querySelectorAll('#tblGrid .tg-lbl')].map(label => label.textContent.trim()),
      score: document.querySelector('#scoreResultPts')?.textContent || '',
      questions: document.querySelector('#rMetricQuestions')?.textContent || '',
      accuracy: document.querySelector('#rMetricAccuracy')?.textContent || '',
      screenshotMode: document.querySelector('#resultsScreen')?.classList.contains('results-solo') || false,
        modeSummaryVisible: getComputedStyle(document.querySelector('#resultsModeCard')).display !== 'none',
        recommendationWidth: Math.round(document.querySelector('#resultsRecommendation')?.getBoundingClientRect().width || 0),
        responseMarks: document.querySelectorAll('#resultsResponseMarks .results-response-mark').length,
        firstResponseDetail: document.querySelector('#resultsResponseMarks .results-response-mark')?.getAttribute('aria-label') || '',
        correctMarks: document.querySelectorAll('#resultsResponseMarks .results-response-mark.correct').length,
        wrongMarks: document.querySelectorAll('#resultsResponseMarks .results-response-mark.wrong').length,
        timeoutMarks: document.querySelectorAll('#resultsResponseMarks .results-response-mark.timeout').length,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      actionsVisible: [...document.querySelectorAll('#replayBtn, #backStartBtn')].every(button => button.getBoundingClientRect().bottom <= innerHeight),
    }));
    if (!result.screenshotMode || result.modeSummaryVisible || !result.title.includes('Alex') || !result.operationTitle.includes('Desglose por operación') || !result.legend.includes('100%') || !result.legend.includes('Menos de 50%') || result.firstResultLabel !== 'Tabla 2' || !result.resultLabels.includes('Divisor 3') || !result.resultLabels.includes('Suma · 3 cifras') || !result.resultLabels.includes('Resta · 3 cifras') || !result.score.includes('8,450') || !result.questions.includes('20/20') || !result.accuracy.includes('90.0%') || result.responseMarks !== 20 || result.correctMarks !== 18 || result.wrongMarks !== 1 || result.timeoutMarks !== 1 || !result.firstResponseDetail.includes('2 × 3') || !result.firstResponseDetail.includes('Correcta')) {
      throw new Error(`Resultado individual inesperado: ${JSON.stringify(result)}`);
    }
    if (pageErrors.length) throw new Error(`Errores JS: ${pageErrors.join(' | ')}`);
    if (!result.actionsVisible) throw new Error('Los botones finales quedan fuera del viewport de captura.');

    await page.screenshot({ path: OUTPUT });
    if (result.overflow) console.log('Aviso: se detectó overflow horizontal en el viewport de captura.');

    const digitLabels = await page.evaluate(() => {
      window.eval(`
        tblResults = {'+':['correct'],'\u2212':['correct']};
        tableDetailResults = {'+':{},'\u2212':{}};
        selectedCifras=6;
        normalizeAddSubConfig();
        const maximum=selectedCifras;
        selectedCifras=4;
        buildTblGrid();
        const four=[...document.querySelectorAll('#tblGrid .tg-lbl')].map(label=>label.textContent.trim());
        selectedCifras=1;
        buildTblGrid();
        const one=[...document.querySelectorAll('#tblGrid .tg-lbl')].map(label=>label.textContent.trim());
        window.__digitLabelCheck={maximum,four,one};
      `);
      return window.__digitLabelCheck;
    });
    if (digitLabels.maximum !== 4 || !digitLabels.four.includes('Suma · 4 cifras') || !digitLabels.four.includes('Resta · 4 cifras') || !digitLabels.one.includes('Suma · 1 cifra') || !digitLabels.one.includes('Resta · 1 cifra')) {
      throw new Error(`Etiquetas de cifras inesperadas: ${JSON.stringify(digitLabels)}`);
    }

    const viewports = [
      { name: 'escritorio', width: 1440, height: 1000 },
      { name: 'portátil', width: 1024, height: 768 },
      { name: 'tablet', width: 820, height: 1180 },
      { name: 'móvil', width: 390, height: 844 },
      { name: 'móvil estrecho', width: 360, height: 800 },
    ];
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const layout = await page.evaluate(() => {
        const selectors = ['.results-primary .r-header', '#scoreResultBox', '.results-metrics', '.results-performance-strip', '#resultsResponseLine', '.results-analytics', '.results-secondary .tbl-wrap', '.results-bottom-grid', '.r-btns'];
        const elements = selectors.map(selector => {
          const element = document.querySelector(selector);
          if (!element || getComputedStyle(element).display === 'none') return null;
          const rect = element.getBoundingClientRect();
          return { selector, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth };
        }).filter(Boolean);
        const overlaps = elements.some((a, i) => elements.some((b, j) => i < j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top));
        const contentOverflow = elements.some(element => element.scrollWidth > element.clientWidth + 2);
        return {
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          contentOverflow,
          overlaps,
          timelineVisible: getComputedStyle(document.querySelector('#resultsResponseLine')).display !== 'none',
          actionsVisible: [...document.querySelectorAll('#replayBtn, #backStartBtn')].every(button => button.getBoundingClientRect().width > 0),
          recommendationExpanded: Math.abs(document.querySelector('#resultsRecommendation').getBoundingClientRect().width - document.querySelector('.results-bottom-grid').getBoundingClientRect().width) < 2,
          elements,
        };
      });
      console.log(`${viewport.name} ${viewport.width}x${viewport.height}: ${JSON.stringify(layout.elements.map(({selector,width,height,scrollWidth,clientWidth})=>({selector,width:Math.round(width),height:Math.round(height),scroll:scrollWidth-clientWidth})))}`);
      const metricHeight = layout.elements.find(element => element.selector === '.results-metrics')?.height || 0;
      const metricsSizeInvalid = viewport.width >= 900 ? metricHeight < 136 : viewport.width >= 720 ? metricHeight < 128 : metricHeight > 110;
      if (layout.overflow || layout.contentOverflow || layout.overlaps || !layout.timelineVisible || !layout.actionsVisible || !layout.recommendationExpanded || metricsSizeInvalid) throw new Error(`Diseño ${viewport.name} con problema: ${JSON.stringify(layout)}`);
    }

    console.log(`OK: pantalla individual (${result.questions}, ${result.accuracy}); sin cruces ni desbordamiento en los cinco tamaños; screenshot: ${OUTPUT}`);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => window.eval(`
      selectedCifras=3;
      tblResults={'×':['correct','correct','correct','correct','correct','wrong'],'÷':['correct','correct','correct','correct','correct','timeout'],'+':['correct','correct','correct','correct'],'−':['correct','correct','correct','correct']};
      tableDetailResults={'×':{2:['correct','correct','correct'],4:['correct','correct','wrong']},'÷':{3:['correct','correct','correct'],4:['correct','correct','timeout']},'+':{},'−':{}};
      buildTblGrid();
    `));
    const tableFour = page.locator('#tblGrid .tg').filter({ hasText: 'Tabla 4' }).first();
    const tableFourCount = await tableFour.count();
    const tableFourLabel = await tableFour.getAttribute('aria-label');
    if (tableFourCount !== 1 || !tableFourLabel?.includes('necesita')) throw new Error(`No se resaltó la operación de tabla que requiere práctica: ${tableFourCount} / ${tableFourLabel}`);
    const linkedQuestions = await page.evaluate(() => {
      const card = [...document.querySelectorAll('#tblGrid .tg')].find(button => button.querySelector('.tg-lbl')?.textContent.trim() === 'Tabla 4');
      card?.click();
      return document.querySelectorAll('#resultsResponseMarks .results-response-mark.is-highlighted').length;
    });
    if (linkedQuestions !== 3) throw new Error(`Tabla 4 debía enlazar 3 preguntas; enlazó ${linkedQuestions}.`);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  console.error(`ERROR: ${error.message || error}`);
  process.exitCode = 1;
});
