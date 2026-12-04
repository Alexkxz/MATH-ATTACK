'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const { getFreePort } = require('./server-test-utils');

const appRoot = path.resolve(__dirname, '../src/client/maestro/react-app');
const evidenceDir = path.resolve(__dirname, '../evidence/problem-selection-ui');
const testId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const mul = String.fromCharCode(0x00d7);
const sub = String.fromCharCode(0x2212);
const problems = [
  { id: 'fake-sum', op: '+', a: 12, b: 5, problem: 'Fixture ficticia: Maria tenia 12 fichas y recibio 5 mas. Cuantas tiene?', keywords: ['en total'], choices: ['en total', 'quedan', 'cada uno', 'producto'], difficulty: 2 },
  { id: 'fake-mult', op: mul, a: 4, b: 3, problem: 'Fixture ficticia: Hay 4 grupos con 3 fichas cada uno. Cuantas fichas hay?', keywords: ['grupos iguales'], choices: ['grupos iguales', 'en total', 'quedan', 'producto'], difficulty: 3 },
  { id: 'fake-sub', op: sub, a: 20, b: 6, problem: 'Fixture ficticia: Habia 20 fichas y se regalaron 6. Cuantas quedan?', keywords: ['quedan'], choices: ['quedan', 'en total', 'cada uno', 'producto'], difficulty: 4 },
];
const test = {
  testId, folio: 'FICT', title: 'Fixture de seleccion de problemas', status: 'draft', revision: 1,
  configuration: {
    version: 1, title: 'Fixture de seleccion de problemas', grade: 'Todos los grados', total: 1,
    modes: ['individual'], order: 'ordered', opsConfig: { mult: { mode: 'quick', tables: [2], range: { from: 1, to: 2 }, perTableQty: 1, qty: 1 } },
    enabledOperations: ['mult'], operationOrder: ['mult'], repeat: false, answerMode: 'options',
    timeLimit: 0, timePerQuestion: 30, timeLimitEnabled: false,
    operationsModeConfig: { enabledOperations: [], opsConfig: {}, operationOrder: [], order: 'random', repeat: false },
    problemConfig: { kind: 'complete', selectionMode: 'automatic', count: 1, automaticCount: 1, problemIds: [], answerMode: 'options', operations: ['+'] },
    rewards: { aureos: 0, experience: 0, streak: { enabled: false, bonus: 0 }, achievements: {} },
  },
};
const saved = [];
let currentTest = { ...test, configuration: { ...test.configuration } };
function responseFor(url, method, body) {
  const pathname = new URL(url, 'http://localhost').pathname;
  if (pathname === '/api/players' || pathname === '/api/players/aureos-log' || pathname === '/api/achievements') return [];
  if (pathname === '/api/connections') return { ok: true, connections: [], log: [] };
  if (pathname === '/api/maestro/tests') return { ok: true, tests: [{ ...currentTest, questionCount: 1, assignmentCount: 0, attemptCount: 0 }] };
  if (pathname === `/api/exams/${testId}/assignments`) return { ok: true, assignments: [] };
  if (pathname === `/api/exams/${testId}` && method === 'GET') return { ok: true, test: currentTest };
  if (pathname === `/api/exams/${testId}` && method === 'PATCH') { saved.push(body); currentTest = { ...currentTest, revision: body.revision, title: body.title, description: body.description, configuration: body.configuration }; return { ok: true, test: currentTest }; }
  if (pathname === '/api/maestro/problems') return { ok: true, problems };
  return { ok: true, tests: [], players: [], connections: [], log: [], assignments: [] };
}

(async () => {
  fs.mkdirSync(evidenceDir, { recursive: true });
  const port = await getFreePort();
  const externalModules = process.env.MATH_ATTACK_NODE_MODULES;
  const viteCandidates = externalModules
    ? [path.join(externalModules, 'vite/bin/vite.js'), path.join(appRoot, 'node_modules/vite/bin/vite.js')]
    : [path.join(appRoot, 'node_modules/vite/bin/vite.js')];
  const viteCli = viteCandidates.find(candidate => fs.existsSync(candidate));
  if (!viteCli) throw new Error('No se encontró Vite en la instalación local ni en MATH_ATTACK_NODE_MODULES.');
  const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--base', '/'], { cwd: appRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let output = '';
  server.stdout.on('data', chunk => { output += chunk.toString(); });
  server.stderr.on('data', chunk => { output += chunk.toString(); });
  let browser;
  try {
    const started = Date.now();
    while (Date.now() - started < 15000) {
      if (server.exitCode !== null) throw new Error(`Vite termino al iniciar:\n${output}`);
      try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    browser = await chromium.launch({ headless: true });
    for (const viewport of [{ width: 360, height: 800, suffix: 'movil-360' }, { width: 1366, height: 768, suffix: 'escritorio-1366' }]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => { sessionStorage.setItem('maestroAuth', '1'); sessionStorage.setItem('maestroPwd', 'fixture-only'); });
      await page.route('**/api/**', async route => {
        const request = route.request();
        let body = null;
        try { body = request.postDataJSON(); } catch {}
        const data = responseFor(request.url(), request.method(), body);
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
      });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /PRUEBAS/i }).click();
      await page.getByRole('button', { name: 'Abrir', exact: true }).click();
      await page.locator('[data-test-mode="individual"]').waitFor();
      const operationsMode = page.locator('[data-test-mode="operations"]');
      if (await operationsMode.getAttribute('aria-pressed') !== 'true') await operationsMode.click();
      await page.locator('[data-test-mode-config="operations"]').waitFor({ state: 'visible' });
      const addOperation = page.locator('[data-test-mode-config="operations"] [data-operation="add"]');
      if (await addOperation.getAttribute('aria-pressed') !== 'true') await addOperation.click();
      const problemsMode = page.locator('[data-test-mode="problems"]');
      if (await problemsMode.getAttribute('aria-pressed') !== 'true') await problemsMode.click();
      await page.locator('[data-mode-timing="individual"] [data-mode-timing-type="question"]').click();
      await page.locator('[data-mode-timing="individual"] input[type="number"]').fill('10');
      await page.locator('[data-mode-timing="operations"] [data-mode-timing-type="mode"]').click();
      await page.locator('[data-mode-timing="operations"] input[type="number"]').fill('4');
      await page.locator('[data-mode-timing="problems"] [data-mode-timing-type="none"]').click();
      assert.equal(await page.locator('[data-mode-timing="individual"] [data-mode-timing-type="question"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[data-mode-timing="operations"] [data-mode-timing-type="mode"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[data-mode-timing="problems"] [data-mode-timing-type="none"]').getAttribute('aria-pressed'),'true');
      await page.locator('aside').getByText(/Tiempos por modo/).waitFor();
      const timingSummary = await page.locator('aside').innerText();
      assert(timingSummary.includes('Calculo Mental 10s por pregunta'), timingSummary);
      assert(timingSummary.includes('Operaciones 4 min del modo'), timingSummary);
      assert(timingSummary.includes('Problemas sin tiempo'), timingSummary);
      await page.screenshot({ path: path.join(evidenceDir, `timing-modes-${viewport.suffix}.png`), fullPage: true });
      const selectedProblems = page.locator('[data-problem-selection="selected"]');
      if (await selectedProblems.getAttribute('aria-pressed') !== 'true') await selectedProblems.click();
      await page.locator('[data-problem-picker-open]').click();
      await page.getByRole('dialog').waitFor();
      await page.getByRole('checkbox', { name: /Fixture ficticia: Maria/ }).check();
      await page.getByRole('checkbox', { name: /Fixture ficticia: Hay 4 grupos/ }).check();
      await page.getByText('2 seleccionados', { exact: false }).waitFor();
      const geometry = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, dialog: document.querySelector('[role="dialog"]').getBoundingClientRect().toJSON() }));
      assert(geometry.document <= geometry.viewport, `desbordamiento horizontal general: ${JSON.stringify(geometry)}`);
      assert(geometry.dialog.left >= 0 && geometry.dialog.right <= geometry.viewport, `modal fuera de pantalla: ${JSON.stringify(geometry)}`);
      await page.screenshot({ path: path.join(evidenceDir, `selector-${viewport.suffix}.png`), fullPage: false });
      await page.getByRole('button', { name: 'Listo' }).click();
      await page.getByRole('button', { name: 'Guardar borrador' }).click();
      await page.getByRole('status').filter({ hasText: 'Configuración y asignaciones guardadas' }).waitFor();
      assert.equal(saved.at(-1)?.configuration?.problemConfig?.selectionMode, 'selected');
      assert.deepEqual(saved.at(-1)?.configuration?.problemConfig?.problemIds, ['fake-sum', 'fake-mult']);
      assert.deepEqual(saved.at(-1)?.configuration?.modeTiming, {
        individual: { type: 'question', enabled: true, questionSeconds: 10, modeSeconds: 600 },
        operations: { type: 'mode', enabled: true, questionSeconds: 30, modeSeconds: 240 },
        problems: { type: 'none', enabled: false, questionSeconds: 30, modeSeconds: 600 },
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /PRUEBAS/i }).click();
      await page.getByRole('button', { name: 'Abrir', exact: true }).click();
      assert.equal(await page.locator('[data-mode-timing="individual"] [data-mode-timing-type="question"]').getAttribute('aria-pressed'), 'true', 'la recarga conserva tiempo por pregunta');
      assert.equal(await page.locator('[data-mode-timing="operations"] [data-mode-timing-type="mode"]').getAttribute('aria-pressed'), 'true', 'la recarga conserva tiempo global por modo');
      assert.equal(await page.locator('[data-mode-timing="operations"] input[type="number"]').inputValue(), '4');
      assert.equal(await page.locator('[data-mode-timing="problems"] [data-mode-timing-type="none"]').getAttribute('aria-pressed'), 'true', 'la recarga conserva modo sin tiempo');
      assert.deepEqual(errors, [], `errores del navegador: ${errors.join('; ')}`);
      await page.close();
    }
    console.log(`OK: UI real, seleccion manual, guardado de IDs y geometria responsive; capturas ficticias en ${evidenceDir}`);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
