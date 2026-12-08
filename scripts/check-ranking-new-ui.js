'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const net = require('net');
const os = require('os');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const ADMIN = { adminUsername: 'maestro-qa', adminPassword: 'clave-qa' };
// Para conservar las capturas, indica una carpeta en RANKING_EVIDENCE_DIR; si no, se descartan con los datos temporales.
const keptEvidence = process.env.RANKING_EVIDENCE_DIR ? path.resolve(process.env.RANKING_EVIDENCE_DIR) : '';

// Datos ficticios en una carpeta temporal: la verificación nunca abre los archivos reales del proyecto.
function createFixtures(dir) {
  const students = ['Ana QA', 'Beto QA', 'Carla QA'];
  const players = [ADMIN.adminUsername, ...students].map((name, index) => ({
    id: `qa-${index}`, name, grade: '5', groupLabel: 'A', avatar: { style: 'animal', animal: 'cat' }
  }));
  let id = 0;
  const row = (name, extra = {}) => {
    const correct = 9 - (++id % 4);
    return {
      id, name, grade: '5', score: 100 + id, pct: correct * 10, correct, wrong: 10 - correct, timeout: 0, total: 10, streak: 3, duration: 60,
      gameMode: 'solo', gameType: 'free', date: '01/10/2026', time: `10:${String(id).padStart(2, '0')}`,
      tblResults: { '+': { correct, total: 10 } }, ...extra
    };
  };
  const exam = name => row(name, {
    isExam: true, testTitle: 'Prueba QA', testId: 'QA-1', group: 'A', date: '02/10/2026',
    questionDetail: { '+': [{ question: '2 + 2', a: 2, b: 2, answer: 4, userAnswer: 4, correct: true, elapsedMs: 3000 }] }
  });
  const ranking = [
    ...students.map(name => row(name)),
    ...students.map(name => row(name)),
    ...students.slice(0, 2).map(name => row(name, { gameMode: 'online', mpGameMode: 'race', gameId: 'sala-qa' })),
    ...students.map(name => row(name, { gameMode: 'operations', setupMode: 'operations' })),
    ...students.map(exam)
  ];
  const write = (file, value) => fs.writeFileSync(path.join(dir, file), JSON.stringify(value), 'utf8');
  write('players.json', players);
  write('ranking.json', ranking);
  write('config.json', ADMIN);
  write('aureosLog.json', []);
  return { students, ranking };
}

async function reservePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 20000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`El servidor terminó antes de iniciar (código ${child.exitCode}).`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch (error) { lastError = error; }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`No inició el servidor local: ${lastError?.message || 'tiempo agotado'}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    new Promise(resolve => setTimeout(resolve, 5000))
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-ranking-ui-'));
  const outputDir = keptEvidence || path.join(dataDir, 'capturas');
  fs.mkdirSync(outputDir, { recursive: true });
  const fixtures = createFixtures(dataDir);
  const port = await reservePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      MATH_ATTACK_DATA_PATH: dataDir,
      MATH_ATTACK_TESTS_PATH: path.join(dataDir, 'pruebas.json'),
      MATH_ATTACK_GROUPS_PATH: path.join(dataDir, 'groups.json'),
      MATH_ATTACK_PROBLEMS_FILE: path.join(dataDir, 'problemas.json'),
      MATH_ATTACK_LOG_PATH: path.join(dataDir, 'server.log')
    },
    stdio: 'ignore',
    windowsHide: true
  });
  let browser;
  try {
    await waitForServer(`${baseUrl}/ranking`, server);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
    const errors = [];
    const requests = { rankingGet: 0, actions: [] };
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => {
      if (dialog.type() === 'prompt') await dialog.accept('prueba-segura');
      else await dialog.accept();
    });
    await page.addInitScript(() => { window.__rankingPrintCalled = false; window.print = () => { window.__rankingPrintCalled = true; }; });
    await page.route('**/api/ranking/**', async route => {
      const request = route.request();
      if (request.method() !== 'POST') return route.continue();
      const action = new URL(request.url()).pathname;
      const payload = request.postDataJSON() || {};
      requests.actions.push({ action, payload });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, added: payload.rows?.length || 0, removed: 1 }) });
    });
    await page.route(/\/api\/ranking(\?.*)?$/, async route => {
      if (route.request().method() === 'GET') requests.rankingGet++;
      return route.continue();
    });

    const rankingPassword = ADMIN.adminPassword;
    await page.addInitScript(password => { try { sessionStorage.setItem('mathAttackRankingPassword', password); } catch (_) {} }, rankingPassword);
    const apiResponse = await page.request.get(`${baseUrl}/api/ranking?pwd=${encodeURIComponent(rankingPassword)}`);
    assert.equal(apiResponse.status(), 200, 'GET /api/ranking debe responder correctamente');
    const liveRows = await apiResponse.json();
    assert.equal(liveRows.length, fixtures.ranking.length, 'El servidor debe entregar solo los datos temporales');
    const studentsResponse = await page.request.get(`${baseUrl}/api/ranking/students`);
    assert.equal(studentsResponse.status(), 200, 'GET /api/ranking/students debe responder correctamente');
    const studentsPayload = await studentsResponse.json();
    assert.deepEqual(studentsPayload.students.map(student => student.name).sort(), fixtures.students, 'La lista pública de alumnos debe excluir el perfil del administrador');
    const sourceName = fixtures.students[0];
    const avatarsResponse = await page.request.get(`${baseUrl}/api/ranking/avatars`);
    assert.equal(avatarsResponse.status(), 200, 'GET /api/ranking/avatars debe responder correctamente');
    const avatarPayload = await avatarsResponse.json();
    assert.deepEqual(avatarPayload.avatars.map(item => item.name).sort(), fixtures.students, 'La API solo debe exponer avatares de alumnos con partidas');

    await page.goto(`${baseUrl}/ranking`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Comparativa por grado' }).waitFor({ state: 'visible', timeout: 10000 });
    // El encabezado cuenta cada sesión multijugador (aquí, una de dos filas) como un solo resultado.
    const expectedTotal = liveRows.length - 1;
    assert((await page.locator('header').innerText()).includes(String(expectedTotal)), 'El total visible debe coincidir con la API');

    const tabNames = ['Mi Salón', 'Alumnos', 'Cálculo Mental', 'Multijugador', 'Modo Operaciones', 'Problemas', 'Pruebas'];
    const mainTabs = page.getByRole('tablist', { name: 'Secciones del ranking' });
    const openTab = async name => {
      await mainTabs.getByRole('tab', { name }).click();
      assert.equal(await mainTabs.getByRole('tab', { name }).getAttribute('aria-selected'), 'true', `Pestaña ${name} debe activarse`);
    };
    assert.equal(await mainTabs.getByRole('tab').count(), tabNames.length, 'Deben mostrarse todas las pestañas');
    for (const [index, name] of tabNames.entries()) {
      await openTab(name);
      await page.waitForTimeout(180);
      if (name === 'Alumnos') {
        assert.equal(await page.locator('[data-testid="registered-individual-card"]').count(), fixtures.students.length, 'Alumnos debe mostrar una tarjeta por alumno registrado');
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(outputDir, `${String(index + 1).padStart(2, '0')}.png`) });
    }

    // Mi Salón reúne resumen, mapa de calor y tendencias.
    await openTab('Mi Salón');
    for (const [index, [view, text]] of [['Resumen', 'Comparativa por grado'], ['Mapa de calor', 'Reforzar'], ['Tendencias', 'Aciertos por operación']].entries()) {
      await page.getByRole('button', { name: view, exact: true }).click();
      await page.getByText(new RegExp(text, 'i')).first().waitFor({ state: 'visible' });
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(outputDir, `salon-${index + 1}.png`), fullPage: true });
    }

    // El mapa de calor puede verse general o en un rango de fechas.
    await page.getByRole('button', { name: 'Mapa de calor', exact: true }).click();
    await page.getByRole('button', { name: 'Por fechas', exact: true }).click();
    for (const field of ['Desde', 'Hasta']) {
      await page.getByRole('button', { name: field, exact: true }).click();
      const calendar = page.getByRole('dialog', { name: `Calendario: ${field}` });
      await calendar.locator('button[aria-pressed]:not([disabled])').first().click();
      await calendar.waitFor({ state: 'hidden' });
    }
    await page.getByText(/partidas? · del /).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await page.getByText(/todo el historial/).waitFor({ state: 'visible' });

    // Tendencias ofrece cuatro vistas y comparte el filtro de fechas.
    await page.getByRole('button', { name: 'Tendencias', exact: true }).click();
    for (const [view, text] of [['Tablas', 'Aciertos por tabla de multiplicar'], ['Modo Operaciones', 'Según el tamaño del número'], ['Problemas', 'Entender contra resolver'], ['Por operación', 'Respuestas por semana']]) {
      await page.getByRole('button', { name: view, exact: true }).click();
      await page.getByText(text).first().waitFor({ state: 'visible' });
    }

    await page.getByRole('button', { name: 'Tablas', exact: true }).click();
    await page.getByRole('button', { name: 'Evolución', exact: true }).click();
    await page.getByText('Evolución por tabla de multiplicar').waitFor({ state: 'visible' });

    // Alumnos en filas conserva nivel y tendencia.
    await openTab('Alumnos');
    await page.getByTitle('Vista comparativa en filas').click();
    for (const column of ['Nivel', 'Vs. su grado', 'Tendencia', 'Última partida']) await page.getByRole('button', { name: column }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('table tbody tr').count(), fixtures.students.length, 'Filas debe mostrar a cada alumno');
    await page.screenshot({ path: path.join(outputDir, 'alumnos-filas.png'), fullPage: true });
    await page.getByTitle('Vista de tarjetas por alumno').click();

    // El orden de las pestañas se cambia y se conserva al recargar.
    const tabLabels = () => mainTabs.getByRole('tab').allInnerTexts();
    const originalOrder = await tabLabels();
    await mainTabs.getByRole('tab', { name: 'Mi Salón' }).press('Alt+ArrowRight');
    const movedOrder = await tabLabels();
    assert.equal(movedOrder[1], originalOrder[0], 'La pestaña debe cambiar de lugar');
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepEqual(await tabLabels(), movedOrder, 'El orden de pestañas debe conservarse');

    // Modo Operaciones: rendimiento y diagnóstico por pasos de la suma.
    await openTab('Modo Operaciones');
    const operationViews = page.getByRole('tablist', { name: 'Vistas del modo Operaciones' });
    await page.getByRole('button').filter({ hasText: /alumnos · / }).filter({ hasText: 'Suma' }).click();
    await page.getByRole('heading', { name: 'Tabla de Rendimiento en Suma' }).waitFor({ state: 'visible' });
    await operationViews.getByRole('tab', { name: 'Diagnóstico por pasos' }).click();
    await page.getByRole('button').filter({ hasText: 'alumnos con datos' }).filter({ hasText: 'Suma' }).click();
    await page.getByRole('heading', { name: /Diagnóstico paso a paso.*Suma/ }).waitFor({ state: 'visible' });

    // Pruebas: fecha, prueba, captura de resultados, impresión y retorno.
    await openTab('Pruebas');
    await page.getByRole('button').filter({ hasText: '2/10/2026' }).click();
    await page.getByRole('button').filter({ hasText: 'Prueba QA' }).click();
    const [capture] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Captura' }).click()
    ]);
    assert(capture.suggestedFilename().endsWith('.png'), 'Captura debe descargar una imagen');
    await page.getByRole('button', { name: 'Imprimir Evaluación' }).click();
    assert.equal(await page.evaluate(() => window.__rankingPrintCalled), true, 'Imprimir evaluación debe llamar window.print');
    await page.getByRole('button', { name: 'Volver a pruebas de la fecha' }).click();
    await page.getByRole('button', { name: 'Ver todas las fechas' }).click();

    // Cálculo Mental ofrece tarjetas (por defecto) y tabla; lo siguiente trabaja sobre la tabla.
    await openTab('Cálculo Mental');
    await page.getByTitle('Vista de tarjetas por alumno').click();
    assert.equal(await page.locator('[data-testid="registered-individual-card"]').count(), fixtures.students.length, 'Cálculo Mental debe mostrar una tarjeta por alumno registrado');
    await page.getByRole('button', { name: 'Últimas partidas', exact: true }).click();
    await page.getByText('Las últimas 10 partidas de cada alumno').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await page.getByText('Todo el historial de cada alumno').waitFor({ state: 'visible' });
    await page.getByTitle('Vista de tabla detallada').click();
    await page.locator('table tbody tr').first().waitFor({ state: 'visible' });

    // Filtros y modos de presentación.
    await openTab('Cálculo Mental');
    const search = page.getByPlaceholder('Buscar alumno...');
    await search.fill(sourceName);
    await page.getByText(sourceName, { exact: true }).first().waitFor({ state: 'visible' });
    await search.fill('');
    const gradeSelect = page.locator('main select').nth(0);
    if (await gradeSelect.locator('option').count() > 1) {
      await gradeSelect.selectOption({ index: 1 });
      assert.equal(await gradeSelect.inputValue(), await gradeSelect.locator('option').nth(1).getAttribute('value'));
      await gradeSelect.selectOption('');
    }
    const recentLimit = page.getByTitle('Cantidad de partidas recientes a considerar');
    await recentLimit.fill('2');
    assert(await page.locator('table tbody tr').count() <= 2, 'El límite de partidas debe filtrar la tabla');
    await recentLimit.fill('');

    // Abrir ficha, imprimir y cerrar.
    await openTab('Alumnos');
    await page.locator('[data-testid="registered-individual-card"]').first().click();
    await page.evaluate(() => { window.__rankingPrintCalled = false; });
    await page.getByRole('button', { name: 'Imprimir Ficha' }).click();
    assert.equal(await page.evaluate(() => window.__rankingPrintCalled), true, 'Imprimir ficha debe llamar window.print');
    await page.getByRole('button', { name: 'Cerrar modal' }).click();

    await openTab('Cálculo Mental');

    // Exportar CSV.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Excel / CSV' }).click()
    ]);
    assert(download.suggestedFilename().endsWith('.csv'), 'La exportación debe descargar CSV');

    // Importar CSV usa la API del servidor; la respuesta está simulada para no escribir datos reales.
    await page.locator('input[type="file"]').setInputFiles({
      name: 'ranking-prueba.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('ID,Alumno,Grado,Puntaje,% Aciertos,Correctas,Errores,Sin Tiempo,Racha,Fecha,Hora\n0,Alumno QA,5A,33,83,5,1,0,4,01/10/2026,10:00', 'utf8')
    });
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    for (let tries = 0; tries < 50 && !requests.actions.some(call => call.action === '/api/ranking/import'); tries++) await page.waitForTimeout(100);
    assert(requests.actions.some(call => call.action === '/api/ranking/import'), 'Importar debe llamar la API real de importación');

    // Borrar una partida individual desde la tabla.
    await openTab('Cálculo Mental');
    await page.getByTitle('Vista de tabla detallada').click();
    await page.locator('table tbody tr').first().getByTitle('Eliminar partida').click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Verificar y eliminar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.some(call => call.action === '/api/ranking/delete-game'), 'Eliminar una partida debe llamar su API protegida');

    // Selección múltiple y eliminación en lote, con máximo de dos partidas visibles.
    await recentLimit.fill('2');
    await page.getByRole('button', { name: 'Seleccionar visibles' }).click();
    await page.getByRole('button', { name: 'Deseleccionar' }).click();
    await page.getByRole('button', { name: 'Seleccionar visibles' }).click();
    await page.getByRole('button', { name: /Eliminar \(/ }).click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Verificar y eliminar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.some(call => call.action === '/api/ranking/delete-games' && call.payload.ids?.length === 2), 'La eliminación en lote debe enviar cada ID al servidor');
    await recentLimit.fill('');

    // Eliminar historial desde ficha de alumno.
    await openTab('Alumnos');
    await page.locator('[data-testid="registered-individual-card"]').first().click();
    const batchBefore = requests.actions.filter(call => call.action === '/api/ranking/delete-games').length;
    await page.getByRole('button', { name: /^Eliminar estas \d+$/ }).click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Verificar y eliminar' }).click();
    await page.getByRole('button', { name: 'Cerrar modal' }).waitFor({ state: 'hidden' });
    assert(requests.actions.filter(call => call.action === '/api/ranking/delete-games').length > batchBefore, 'Eliminar historial debe llamar su API protegida');

    // Limpiar todo el ranking (solo se simula la respuesta en el navegador).
    await page.getByRole('button', { name: 'Limpiar', exact: true }).click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Verificar y eliminar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.some(call => call.action === '/api/ranking/clear'), 'Limpiar debe llamar su API protegida');

    // Recarga manual y comprobación del diseño de escritorio.
    const previousGetCount = requests.rankingGet;
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.rankingGet > previousGetCount, 'Actualizar debe consultar de nuevo el ranking');
    const layout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    assert.equal(layout.documentWidth, layout.width, 'La vista de escritorio no debe desbordarse horizontalmente');
    const tabsLayout = await page.getByRole('tablist', { name: 'Secciones del ranking' }).evaluate(element => ({ width: element.clientWidth, contentWidth: element.scrollWidth }));
    assert(tabsLayout.contentWidth <= tabsLayout.width + 1, 'Las pestañas deben caber completas en escritorio');
    assert.deepEqual(errors, [], `No debe haber errores JavaScript: ${errors.join('; ')}`);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileLayout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    assert.equal(mobileLayout.documentWidth, mobileLayout.width, 'La vista móvil no debe desbordarse horizontalmente');

    console.log(JSON.stringify({
      ok: true,
      fixtureRows: liveRows.length,
      tabsChecked: tabNames.length,
      actionEndpointsChecked: [...new Set(requests.actions.map(call => call.action))],
      screenshots: keptEvidence || 'descartadas',
      desktop: layout,
      mobile: mobileLayout
    }, null, 2));
  } finally {
    if (browser) await browser.close();
    await stopServer(server);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})().catch(error => {
  console.error(error.stack || error.message || error);
  process.exitCode = 1;
});
