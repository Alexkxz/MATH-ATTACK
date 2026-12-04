'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { getFreePort } = require('./server-test-utils');

const appRoot = path.resolve(__dirname, '../src/client/maestro/react-app');
const evidenceDir = path.resolve(__dirname, '../evidence/problem-bank-management-2026-11-11');
const fakeProblems = [
  { id: 'fixture-suma', op: '+', a: 28, b: 14, problem: 'Una biblioteca recibió 28 libros y después recibió 14 más. ¿Cuántos libros recibió en total?', keywords: ['en total'], choices: ['en total', 'quedan', 'cada uno', 'producto'], difficulty: 2 },
  { id: 'fixture-resta', op: '−', a: 72, b: 18, problem: 'En una caja había 72 fichas y se regalaron 18. ¿Cuántas fichas quedan?', keywords: ['quedan'], choices: ['quedan', 'en total', 'cada uno', 'producto'], difficulty: 3 },
  { id: 'fixture-multi', op: '×', a: 12, b: 5, problem: 'Hay 12 grupos iguales con 5 tarjetas cada uno. ¿Cuántas tarjetas hay?', keywords: ['grupos iguales'], choices: ['grupos iguales', 'en total', 'quedan', 'diferencia'], difficulty: 4 },
  { id: 'fixture-div', op: '÷', a: 84, b: 7, problem: 'Se reparten 84 lápices entre 7 equipos por partes iguales. ¿Cuántos recibe cada equipo?', keywords: ['por partes iguales'], choices: ['por partes iguales', 'en total', 'quedan', 'producto'], difficulty: 5 },
];

function apiResponse(route) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  if (url.pathname === '/api/players' && method === 'GET') return [];
  if (url.pathname === '/api/players/aureos-log') return [];
  if (url.pathname === '/api/connections') return { ok: true, connections: [], log: [] };
  if (url.pathname === '/api/maestro/problems' && method === 'GET') return { ok: true, problems: fakeProblems };
  if (url.pathname === '/api/maestro/problems/validate') return { ok: true, errors: [], warnings: [], answer: 42 };
  if (url.pathname.startsWith('/api/maestro/problems/')) return { ok: true, problem: { ...fakeProblems[0], id: 'fixture-new' } };
  return { ok: true, players: [], connections: [], log: [] };
}

async function main() {
  fs.mkdirSync(evidenceDir, { recursive: true });
  const port = await getFreePort();
  const viteCli = path.join(appRoot, 'node_modules/vite/bin/vite.js');
  const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--base', '/'], {
    cwd: appRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let output = '';
  server.stdout.on('data', chunk => { output += chunk.toString(); });
  server.stderr.on('data', chunk => { output += chunk.toString(); });
  const { chromium } = require('playwright');
  let browser;
  try {
    const startedAt = Date.now();
    while (Date.now() - startedAt < 15000) {
      if (server.exitCode !== null) throw new Error(`Vite terminó al iniciar:\n${output}`);
      try { const res = await fetch(`http://127.0.0.1:${port}/`); if (res.ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    browser = await chromium.launch({ headless: true });
    for (const viewport of [{ width: 360, height: 800, suffix: 'movil-360' }, { width: 1366, height: 768, suffix: 'escritorio-1366' }]) {
      const page = await browser.newPage({ viewport });
      await page.addInitScript(() => { sessionStorage.setItem('maestroAuth', '1'); sessionStorage.setItem('maestroPwd', 'fixture-only'); });
      await page.route('**/api/**', async route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(apiResponse(route)) }));
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /PROBLEMAS/i }).click();
      await page.getByRole('heading', { name: 'Gestión de problemas' }).waitFor();
      const pageWidth = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
      if (pageWidth.content > pageWidth.viewport) throw new Error(`Desbordamiento horizontal general: ${JSON.stringify(pageWidth)}`);
      await page.screenshot({ path: path.join(evidenceDir, `problemas-${viewport.suffix}.png`), fullPage: true });
      await page.getByRole('button', { name: /Agregar problema/i }).click();
      const dialogFits = await page.getByRole('dialog').evaluate(element => { const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && rect.width <= innerWidth; });
      if (!dialogFits) throw new Error(`El modal se sale del ancho de pantalla (${viewport.width}px).`);
      await page.screenshot({ path: path.join(evidenceDir, `problemas-editor-${viewport.suffix}-inicio.png`) });
      await page.getByLabel(/Redacción del problema/).fill('María juntó 12 canicas y recibió 5 más. ¿Cuántas tiene en total?');
      await page.getByLabel(/Palabras clave/).fill('en total');
      await page.getByLabel(/Primer número/).fill('12');
      await page.getByLabel(/Segundo número/).fill('5');
      await page.getByRole('button', { name: 'Verificar contenido' }).click();
      await page.getByText(/Revisión automática/).waitFor();
      await page.screenshot({ path: path.join(evidenceDir, `problemas-editor-${viewport.suffix}.png`) });
      if (viewport.width < 500) {
        const dialog = page.getByRole('dialog');
        await dialog.evaluate(element => element.scrollTo(0, element.scrollHeight));
        await page.screenshot({ path: path.join(evidenceDir, `problemas-editor-movil-360-inferior.png`) });
      }
      await page.close();
    }
    console.log(`Capturas reales del componente React guardadas en ${evidenceDir}`);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
