'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'evidencias', `ranking-desktop-${new Date().toISOString().replace(/[:.]/g, '-')}`);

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
  fs.mkdirSync(outputDir, { recursive: true });
  const port = await reservePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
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

    const rankingPassword = JSON.parse(fs.readFileSync(path.join(root, 'config.json'), 'utf8')).adminPassword || 'admin';
    await page.addInitScript(password => { try { sessionStorage.setItem('mathAttackRankingPassword', password); } catch (_) {} }, rankingPassword);
    const apiResponse = await page.request.get(`${baseUrl}/api/ranking?pwd=${encodeURIComponent(rankingPassword)}`);
    assert.equal(apiResponse.status(), 200, 'GET /api/ranking debe responder correctamente');
    const liveRows = await apiResponse.json();
    assert(Array.isArray(liveRows) && liveRows.length > 0, 'El servidor debe entregar las partidas actuales del juego');
    const studentsResponse = await page.request.get(`${baseUrl}/api/ranking/students`);
    assert.equal(studentsResponse.status(), 200, 'GET /api/ranking/students debe responder correctamente');
    const studentsPayload = await studentsResponse.json();
    assert(Array.isArray(studentsPayload.students) && studentsPayload.students.length === 13, 'La lista pública de alumnos debe excluir el perfil del administrador');
    const adminResponse = await page.request.get(`${baseUrl}/api/maestro/config`);
    const adminConfig = await adminResponse.json();
    assert(studentsPayload.students.every(student => student.name.trim().toLocaleLowerCase() !== String(adminConfig.username || '').trim().toLocaleLowerCase()), 'El perfil del administrador no debe aparecer como alumno');
    const sourceName = studentsPayload.students[0]?.name || liveRows.find(row => row.name)?.name;
    assert(sourceName, 'Debe haber al menos un alumno registrado visible');
    const avatarsResponse = await page.request.get(`${baseUrl}/api/ranking/avatars`);
    assert.equal(avatarsResponse.status(), 200, 'GET /api/ranking/avatars debe responder correctamente');
    const avatarPayload = await avatarsResponse.json();
    const rankedNames = new Set(liveRows.map(row => String(row.name || '').trim().toLocaleLowerCase()).filter(Boolean));
    assert(Array.isArray(avatarPayload.avatars), 'La API debe entregar las configuraciones de avatar');
    assert(avatarPayload.avatars.every(item => rankedNames.has(String(item.name).trim().toLocaleLowerCase())), 'La API solo debe exponer avatares de alumnos con partidas');

    await page.goto(`${baseUrl}/ranking`, { waitUntil: 'networkidle' });
    await page.getByText(sourceName, { exact: true }).first().waitFor({ state: 'visible', timeout: 10000 });
    assert((await page.locator('header').innerText()).includes(String(liveRows.length)), 'El total visible debe coincidir con la API en vivo');

    const tabIds = ['partidas', 'multijugador', 'alumnos', 'salon', 'modo-operaciones', 'operaciones', 'calor', 'graficas', 'pruebas'];
    // Los nueve botones de pestaña son los primeros botones del contenido principal.
    for (let index = 0; index < tabIds.length; index++) {
      const tab = page.locator('main button').nth(index);
      await tab.click();
      await page.waitForTimeout(180);
      const activeCount = await page.locator('main button').nth(index).getAttribute('class');
      if (tabIds[index] === 'partidas') {
        assert.equal(await page.locator('[data-testid="registered-individual-card"]').count(), studentsPayload.students.length, 'Individual debe mostrar una tarjeta por alumno registrado');
      }
      if (tabIds[index] === 'salon') {
        const renderedAvatars = await page.locator('div[role="img"][aria-label^="Avatar de "]').count();
        const salonStudents = new Set(liveRows.map(row => String(row.name || '').trim().toLocaleLowerCase()).filter(Boolean)).size;
        assert.equal(renderedAvatars, salonStudents, 'Todos los alumnos del salon deben tener un avatar visible');
      }
      assert(activeCount && (activeCount.includes('cyan-300') || activeCount.includes('cyan-400')), `Pestaña ${tabIds[index]} debe activarse`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(outputDir, `${String(index + 1).padStart(2, '0')}-${tabIds[index]}.png`) });
    }

    // Filtros específicos de multijugador, alumnos y modo operaciones.
    await page.locator('main button').nth(1).click();
    const multiplayerSelects = page.locator('main select');
    if (await multiplayerSelects.nth(1).locator('option').count() > 1) await multiplayerSelects.nth(1).selectOption({ index: 1 });
    await multiplayerSelects.nth(1).selectOption('');
    await page.locator('main button').nth(2).click();
    const studentModeSelect = page.locator('main select').nth(1);
    await studentModeSelect.selectOption('online');
    await studentModeSelect.selectOption('');
    await page.locator('main button').nth(4).click();
    const operationsSelects = page.locator('main select');
    if (await operationsSelects.nth(1).locator('option').count() > 1) await operationsSelects.nth(1).selectOption({ index: 1 });
    await operationsSelects.nth(1).selectOption('');

    // Selector de operación y tabla de diagnóstico.
    await page.locator('main button').nth(5).click();
    await page.getByRole('button').filter({ hasText: 'Suma' }).last().click();
    await page.getByText('Tabla de Rendimiento en Suma', { exact: true }).waitFor({ state: 'visible' });
    await page.locator('main button').nth(4).click();
    await page.getByRole('button').filter({ hasText: 'Suma' }).last().click();
    await page.getByText(/Diagnóstico paso a paso.*Suma/).waitFor({ state: 'visible' });

    // Navegación de fechas a prueba y retorno.
    await page.locator('main button').nth(8).click();
    await page.locator('main button').nth(9).click();
    await page.getByRole('button', { name: 'Ver todas las fechas' }).waitFor({ state: 'visible' });
    await page.locator('main button').nth(10).click();
    await page.getByRole('button', { name: 'Volver a pruebas de la fecha' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Imprimir Evaluación' }).click();
    assert.equal(await page.evaluate(() => window.__rankingPrintCalled), true, 'Imprimir evaluación debe llamar window.print');
    await page.getByRole('button', { name: 'Volver a pruebas de la fecha' }).click();
    await page.getByRole('button', { name: 'Ver todas las fechas' }).click();

    // Abrir la ficha desde el mapa de calor y cerrar.
    await page.locator('main button').nth(6).click();
    await page.getByText(sourceName, { exact: true }).first().click();
    await page.getByRole('button', { name: 'Cerrar modal' }).click();

    // Filtros y modos de presentación.
    await page.locator('main button').nth(0).click();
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
    await page.getByTitle('Vista de tabla detallada').click();
    assert(await page.locator('table tbody tr').count() <= 2, 'El límite de partidas debe filtrar la tabla');
    await page.getByTitle('Vista de tarjetas por alumno').click();
    await recentLimit.fill('');

    // Abrir ficha, imprimir y cerrar.
    const firstStudentCard = page.locator('main .group.relative').first();
    await firstStudentCard.click();
    await page.getByRole('button', { name: 'Imprimir Ficha' }).click();
    assert.equal(await page.evaluate(() => window.__rankingPrintCalled), true, 'Imprimir ficha debe llamar window.print');
    await page.getByRole('button', { name: 'Cerrar modal' }).click();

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
    assert(requests.actions.some(call => call.action === '/api/ranking/import'), 'Importar debe llamar la API real de importación');

    // Borrar una partida individual desde la tabla.
    await page.locator('main button').nth(0).click();
    await page.getByTitle('Vista de tabla detallada').click();
    await page.locator('table tbody tr').first().getByTitle('Eliminar partida').click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.some(call => call.action === '/api/ranking/delete-game'), 'Eliminar una partida debe llamar su API protegida');

    // Selección múltiple y eliminación en lote, con máximo de dos partidas visibles.
    await recentLimit.fill('2');
    await page.getByRole('button', { name: 'Seleccionar visibles' }).click();
    await page.getByRole('button', { name: 'Deseleccionar' }).click();
    await page.getByRole('button', { name: 'Seleccionar visibles' }).click();
    await page.getByRole('button', { name: /Eliminar \(/ }).click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.filter(call => call.action === '/api/ranking/delete-game').length >= 2, 'La eliminación en lote debe enviar cada ID al servidor');
    await recentLimit.fill('');

    // Eliminar historial desde ficha de alumno.
    await page.locator('main button').nth(2).click();
    await page.locator('main .group.relative').first().click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.some(call => call.action === '/api/ranking/clear-student'), 'Eliminar historial debe llamar su API protegida');

    // Limpiar todo el ranking (solo se simula la respuesta en el navegador).
    await page.getByRole('button', { name: 'Limpiar', exact: true }).click();
    await page.locator('input[type="password"]').fill('prueba-segura');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.actions.some(call => call.action === '/api/ranking/clear'), 'Limpiar debe llamar su API protegida');

    // Recarga manual y comprobación del diseño de escritorio.
    const previousGetCount = requests.rankingGet;
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.includes('Servidor Conectado'));
    assert(requests.rankingGet > previousGetCount, 'Actualizar debe consultar de nuevo el ranking real');
    const layout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    assert.equal(layout.documentWidth, layout.width, 'La vista de escritorio no debe desbordarse horizontalmente');
    const tabsLayout = await page.locator('main .no-scrollbar').evaluate(element => ({ width: element.clientWidth, contentWidth: element.scrollWidth }));
    assert(tabsLayout.contentWidth <= tabsLayout.width + 1, 'Las nueve pestañas deben caber completas en escritorio');
    assert.deepEqual(errors, [], `No debe haber errores JavaScript: ${errors.join('; ')}`);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileLayout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    assert.equal(mobileLayout.documentWidth, mobileLayout.width, 'La vista móvil no debe desbordarse horizontalmente');

    const report = {
      ok: true,
      rowsFromLiveApi: liveRows.length,
      studentsFromLiveApi: new Set(liveRows.map(row => row.name).filter(Boolean)).size,
      tabsCaptured: tabIds.length,
      actionEndpointsChecked: [...new Set(requests.actions.map(call => call.action))],
      screenshots: outputDir,
      desktop: layout,
      tabsDesktop: tabsLayout,
      mobile: mobileLayout,
      pageErrors: errors
    };
    fs.writeFileSync(path.join(outputDir, 'resultado-prueba.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    await stopServer(server);
  }
})().catch(error => {
  console.error(error.stack || error.message || error);
  process.exitCode = 1;
});
