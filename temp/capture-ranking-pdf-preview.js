'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const rankingHtmlTemplate = fs.readFileSync('ranking.html', 'utf8');
// Sin variable de entorno se usa el build versionado: ranking.html referencia assets hasheados y sin esta ruta responderian 404.
const rankingBuildDir = process.env.MATH_ATTACK_RANKING_BUILD_DIR || 'ranking-ui-build';
let rankingHtml = rankingHtmlTemplate;
const rankingBuildAssets = new Map();
if (rankingBuildDir) {
  const builtHtml = fs.readFileSync(path.join(rankingBuildDir, 'index.html'), 'utf8');
  const jsAsset = builtHtml.match(/<script[^>]+src="([^"]+\.js)"/i)?.[1];
  const cssAsset = builtHtml.match(/<link[^>]+href="([^"]+\.css)"/i)?.[1];
  assert(jsAsset && cssAsset, 'El build de Ranking debe incluir JS y CSS');
  const assetUrl = asset => asset.startsWith('/ranking-assets/') ? asset : `/ranking-assets/${asset.replace(/^\//, '')}`;
  rankingHtml = rankingHtmlTemplate.replace(/src="\/ranking-assets\/assets\/[^\"]+\.js"/i, `src="${assetUrl(jsAsset)}"`)
    .replace(/href="\/ranking-assets\/assets\/[^\"]+\.css"/i, `href="${assetUrl(cssAsset)}"`);
  const diskAsset = asset => path.join(rankingBuildDir, asset.replace(/^\/ranking-assets\//, ''));
  rankingBuildAssets.set(assetUrl(jsAsset), { file: diskAsset(jsAsset), contentType: 'application/javascript' });
  rankingBuildAssets.set(assetUrl(cssAsset), { file: diskAsset(cssAsset), contentType: 'text/css' });
}
const normal = { id: 1, name: 'Ana', grade: '5A', score: 80, correct: 8, wrong: 2, total: 10, pct: 80, gameMode: 'solo', date: '01/09/2026', time: '10:00' };
const fallbackOfficial = { id: 2, name: 'Luis', grade: '5A', score: 95, correct: 19, wrong: 1, total: 20, pct: 95, gameMode: 'solo', isExam: true, testTitle: 'Prueba septiembre', testFolio: '0021', testId: '11111111-1111-4111-8111-111111111111', attemptId: '22222222-2222-4222-8222-222222222222', officialAttemptId: '33333333-3333-4333-8333-333333333333', rankingPublicationId: '44444444-4444-4444-8444-444444444444', questionDetail: { '+': [{ operation: '+', mode: 'individual', a: 5, b: 1, question: '5 + 1', studentAnswer: 6, expectedAnswer: 6, status: 'correct' }, { operation: '+', mode: 'individual', a: 5, b: 2, question: '5 + 2', studentAnswer: 6, expectedAnswer: 7, status: 'wrong' }, { operation: '+', mode: 'problems', problemKind: 'complete', a: 10, b: 2, question: 'Completa: 10 + 2', studentAnswer: 12, expectedAnswer: 12, status: 'correct' }], '\u00d7': [{ operation: '\u00d7', mode: 'operations', a: 4, b: 2, table: 4, question: '4 \u00d7 2', expectedAnswer: 8, status: 'correct' }], N: [{ operation: 'N', mode: 'individual', activityMode: 'number-writing', digitLevel: 3, numberSense: true, question: 'ciento veintitrés', studentAnswer: 123, expectedAnswer: 123, status: 'correct' }, { operation: 'N', mode: 'individual', activityMode: 'number-reading', digitLevel: 2, numberSense: true, question: '47', studentAnswer: 'cuarenta y siete', expectedAnswer: 'cuarenta y siete', status: 'wrong' }] }, stepErrors: [{ operation: '\u00d7', questionMode: 'operations', questionNumber: 4, stepNumber: 1, stepType: 'partial', entered: '7', expected: '8', placeLabel: 'unidades' }], tblResults: { '+': { correct: 19, total: 20 } }, date: '02/09/2026', time: '11:00' };
fallbackOfficial.questionDetail['+'].push({ operation: '+', mode: 'unclassified', a: 3, b: 4, question: '3 + 4', studentAnswer: 7, expectedAnswer: 7, status: 'correct' });
fallbackOfficial.questionDetail['+'].push({ operation: '+', mode: 'problems', problemKind: 'word', a: 7, b: 2, question: 'Problema contextual de prueba', studentAnswer: 9, expectedAnswer: 9, status: 'correct' });
fallbackOfficial.problemResults = { modality: 'complete', answerMode: 'write', targetCount: 1, completedCount: 1, retryCount: 1, retryAttempts: 1, firstTryCorrectCount: 0, firstTryAccuracy: 0, averageTimeMs: 12000, bestStreak: 1, identification: { attempted: 1, correct: 0, accuracy: 0 }, solving: { attempted: 1, correct: 1, accuracy: 100 }, items: [{ problemId: 'problem-1', operation: '+', problem: 'Completa: 10 + 2', completed: true, firstTryCorrect: false, needsRetry: true, attemptCount: 2, elapsedMs: 12000, identificationCorrect: false, solvingAttempted: true, solvingCorrect: true, attempts: [{ stage: 'keyword', response: 'restar', correct: false, expected: 'sumar' }, { stage: 'operation', response: '-', correct: false, expected: '+' }, { stage: 'solve', response: '12', correct: true, expected: '12' }] }] };
fallbackOfficial.stepErrors.push(
  { operation: '+', questionMode: 'problems', questionNumber: 3, question: 'Completa: 10 + 2', stepNumber: 2, stepType: 'result', stepNote: 'Escribe el resultado debajo.', entered: '11', expected: '12', placeLabel: 'unidades' },
  { operation: '+', questionMode: 'problems', questionNumber: 4, question: 'Suma vertical', stepNumber: 1, stepType: 'carry', stepNote: 'Escribe la llevada.', entered: '1', expected: '2', placeLabel: 'decenas' },
  { operation: '\u2212', questionMode: 'problems', questionNumber: 5, question: 'Resta vertical', stepNumber: 1, stepType: 'borrow', stepNote: 'Pide prestado.', entered: '0', expected: '1', placeLabel: 'decenas' },
  { operation: '\u00d7', questionMode: 'problems', questionNumber: 6, question: 'Multiplicación vertical', stepNumber: 1, stepType: 'partial', stepNote: 'Calcula el producto parcial.', entered: '12', expected: '14', placeLabel: 'unidades' },
  { operation: '\u00f7', questionMode: 'problems', questionNumber: 7, question: 'División vertical', stepNumber: 1, stepType: 'bring_down', stepNote: 'Baja la siguiente cifra.', entered: '2', expected: '3', placeLabel: 'Etapa 1' }
);
const publishedOfficialFixture = process.env.MATH_ATTACK_RANKING_PUBLISHED_FIXTURE ? JSON.parse(fs.readFileSync(process.env.MATH_ATTACK_RANKING_PUBLISHED_FIXTURE, 'utf8'))[0] : null;
let official = publishedOfficialFixture ? { ...publishedOfficialFixture, id: 2, date: '02/09/2026', time: '11:00', publishedAt: undefined, createdAt: undefined, isExam: true, testTitle: 'Prueba septiembre', testFolio: publishedOfficialFixture.testFolio || '0021' } : fallbackOfficial;
const longDetail = process.env.MATH_ATTACK_RANKING_LONG_DETAIL === '1';
if (longDetail) {
  const operations = ['+', '\u2212', '\u00d7', '\u00f7'];
  const byOperation = Object.fromEntries(operations.map(operation => [operation, []]));
  const modes = ['individual', 'operations'];
  for (const mode of modes) {
    for (const operation of operations) {
      for (let index = 0; index < 12; index += 1) {
        const a = operation === '\u00d7' ? 4 : mode === 'individual' ? (index % 13) : (10 + index * 7);
        const b = mode === 'individual' ? (index % 13) : (2 + index * 3);
        const answer = operation === '+' ? a + b : operation === '\u2212' ? a - b : operation === '\u00d7' ? a * b : Math.floor(a / b);
        const status = index % 6 === 5 ? 'timeout' : index % 6 === 4 ? 'wrong' : 'correct';
        const questionId = `${mode}-${operation}-${index}`;
        byOperation[operation].push({ questionId, operation, mode, answerMode: 'write', problemKind: null, a, b, dividend: operation === '\u00f7' ? a : null, table: operation === '\u00d7' ? a : null, question: `${a} ${operation} ${b}`, studentAnswer: status === 'timeout' ? null : status === 'wrong' ? answer + 1 : answer, expectedAnswer: answer, status, elapsedMs: 1800 + index * 375 });
      }
    }
  }
  for (const operation of operations) {
    for (let index = 0; index < 6; index += 1) {
      const a = 48 + index * 9;
      const b = 3 + index;
      const answer = operation === '+' ? a + b : operation === '\u2212' ? a - b : operation === '\u00d7' ? a * b : Math.floor(a / b);
      const status = index % 3 === 2 ? 'timeout' : index % 3 === 1 ? 'wrong' : 'correct';
      const problemKind = ['keywords', 'operation', 'complete'][index % 3];
      byOperation[operation].push({ questionId: `problem-${operation}-${index}`, operation, mode: 'problems', answerMode: 'write', problemKind, a, b, dividend: operation === '\u00f7' ? a : null, question: `Problema de muestra ${index + 1}: calcula ${a} ${operation} ${b} y explica cómo obtuviste el resultado.`, studentAnswer: status === 'timeout' ? null : status === 'wrong' ? answer - 1 : { operation, value: answer }, expectedAnswer: answer, status, elapsedMs: 8200 + index * 1300 });
    }
  }
  const questions = Object.values(byOperation).flat();
  const correct = questions.filter(question => question.status === 'correct').length;
  const wrong = questions.filter(question => question.status === 'wrong').length;
  const timeout = questions.filter(question => question.status === 'timeout').length;
  official = { ...official, correct, wrong, timeout, total: questions.length, pct: Math.round(correct / questions.length * 100), duration: questions.reduce((sum, question) => sum + question.elapsedMs, 0), questionDetail: byOperation };
}
const legacy = { id: 3, name: 'Mia', grade: '5A', score: 70, correct: 7, wrong: 3, total: 10, pct: 70, gameMode: 'solo', isExam: true, testTitle: 'Prueba anterior', date: '03/09/2026', time: '12:00' };

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://ranking.test/ranking', route => route.fulfill({ status: 200, contentType: 'text/html', body: rankingHtml }));
    await page.route('http://ranking.test/ranking-assets/**', route => {
      const asset = rankingBuildAssets.get(new URL(route.request().url()).pathname);
      return asset ? route.fulfill({ status: 200, contentType: asset.contentType, body: fs.readFileSync(asset.file) }) : route.fulfill({ status: 404, body: 'Not found' });
    });
    await page.route('http://ranking.test/chart.umd.min.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.route('http://ranking.test/api/ranking', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([normal, official, legacy]) }));
    await page.route('http://ranking.test/api/players', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ name: official.name, grade: official.grade, groupLabel: 'A' }]) }));
    await page.goto('http://ranking.test/ranking', { waitUntil: 'networkidle' });
    assert.deepEqual(errors, []);
    await page.getByText('3 resultados registrados', { exact: true }).waitFor();

    assert(await page.getByRole('tab', { name: /C.*lculo Mental/ }).isVisible(), 'La navegación debe usar el nombre Cálculo Mental para las partidas solo.');
    await page.getByRole('tab', { name: /Pruebas/ }).click();
    await page.getByRole('button', { name: /2\/9\/2026/ }).click();
    await page.getByRole('button', { name: /Prueba septiembre/ }).click();
    const officialRow = page.getByRole('row').filter({ hasText: official.name }).first();
    await officialRow.waitFor();
    assert((await officialRow.innerText()).includes('A'), 'si la publicación no tiene grupo formal, debe mostrarse la etiqueta de grupo del alumno');
    const report = await page.locator('body').textContent();
    assert(report.includes('Modo Cálculo Mental') && !report.includes('Modo Individual'), 'El desglose publicado debe usar la etiqueta actual.');
    assert(report.includes(official.name));
    assert(report.includes(`${official.pct}%`));
    assert(report.includes(longDetail ? '0 + 0' : '5 + 1'));
    assert(report.includes('Correcto'));
    assert(report.includes('Incorrecto'));
    for (const mode of ['Modo Cálculo Mental', 'Modo Operaciones', 'Modo Problemas']) assert(report.includes(mode), `Debe mostrar la sección ${mode}`);
    assert(report.includes('Respuesta del alumno:'));
    assert(report.includes('Completar operación') && report.includes(longDetail ? 'Palabras clave' : 'Problema contextual'), 'Los tipos de problemas deben mostrarse con etiquetas legibles en español');
    assert(report.includes('Respuesta esperada:'));
    await page.evaluate(() => { window.print = () => {}; });
    await page.getByRole('button', { name: /Generar PDF de matriz/ }).click();
    await page.emulateMedia({ media: 'print' });
    const matrixPrintState = await page.evaluate(() => ({ active: document.body.classList.contains('print-selected-student-details'), title: document.title, panel: getComputedStyle(document.querySelector('.pdf-student-print-root')).visibility, app: getComputedStyle(document.querySelector('#root')).display }));
    const previewDir = path.join(process.cwd(), 'evidence', 'revision-pdf-prueba-2026-12-02');
    fs.mkdirSync(previewDir, { recursive: true });
    await page.setViewportSize({ width: 1000, height: 1300 });
    await page.screenshot({ path: path.join(previewDir, 'pdf-matriz-vista-actual.png'), fullPage: true });
    await page.pdf({ path: path.join(previewDir, 'pdf-matriz-vista-actual.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    console.log('PDF actual guardado para inspecci?n visual.');
    assert(matrixPrintState.active && matrixPrintState.title.includes('Matriz') && matrixPrintState.panel === 'visible' && matrixPrintState.app === 'none', 'El PDF de matriz debe limitar la impresión al panel del alumno seleccionado.');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.emulateMedia({ media: 'screen' });
    assert.equal(await page.evaluate(() => document.body.classList.contains('print-selected-student-details')), false, 'Al cerrar impresión debe restaurarse la vista normal.');
    assert(report.includes('Errores de procedimiento') && report.includes('1'));
    assert(report.includes('En qué parte del proceso se equivocó') && report.includes('Escritura de palabras clave') && report.includes('Elección o escritura de la operación'), 'Debe identificar la etapa y respuesta equivocada del problema');
    assert(report.includes('Errores en pasos de operación vertical') && report.includes('Resultado abajo') && report.includes('Llevadas'), 'Debe usar el nombre del paso correspondiente a cada operación');
    assert(report.includes('El resultado que escribió') && report.includes('La llevada que anotó') && report.includes('Pedir prestado') && report.includes('Bajar cifra'), 'Debe explicar errores de resultado, llevadas, préstamo y división con sus nombres específicos');
    assert.equal(await page.locator('[data-result-mode]').count(), 3, 'La prueba combinada debe separar los tres modos dentro del alumno');
    assert.equal(await page.locator('[data-result-mode="individual"] .precision-card').count(), 6, 'Cálculo Mental debe mostrar sus cuatro operaciones y tarjetas separadas de Escritura y Lectura');
    assert((await page.locator('[data-result-mode="individual"]').textContent()).includes('Escritura') && (await page.locator('[data-result-mode="individual"]').textContent()).includes('Lectura'), 'El ranking debe separar las actividades de sentido numérico');
    await page.locator('[data-result-mode="individual"] .precision-card').filter({ hasText: 'Escritura' }).click();
    let individualDetail = await page.locator('[data-result-mode="individual"]').textContent();
    assert(individualDetail.includes('ciento veintitrés') && individualDetail.includes('Nivel 3') && !individualDetail.includes('cuarenta y siete'), 'Escritura debe filtrar sus ejercicios y conservar el nivel');
    await page.locator('[data-result-mode="individual"] .precision-card').filter({ hasText: 'Lectura' }).click();
    individualDetail = await page.locator('[data-result-mode="individual"]').textContent();
    assert(individualDetail.includes('cuarenta y siete') && individualDetail.includes('Nivel 2') && !individualDetail.includes('ciento veintitrés'), 'Lectura debe filtrar sus ejercicios y conservar el nivel');
    await page.locator('[data-result-mode="individual"] .precision-card').filter({ hasText: 'Lectura' }).click();
    assert.equal(await page.locator('[data-result-mode="unclassified"]').count(), 0, 'Los registros históricos marcados por el servidor como unclassified se agrupan en Cálculo Mental');
    assert((await page.locator('[data-result-mode="individual"]').textContent()).includes('3 + 4'), 'Un ejercicio histórico sin modo debe aparecer dentro de Cálculo Mental');
    await page.locator('[data-result-mode="problems"] summary').filter({ hasText: /Errores en pasos/ }).click();
    const verticalDiagnostics = await page.locator('[data-result-mode="problems"]').textContent();
    assert(verticalDiagnostics.includes('La llevada que anot') && verticalDiagnostics.includes('El producto parcial que escrib'), 'El desglose debe explicar que parte especifica del algoritmo fue incorrecta');
    const individualQuestions = Object.values(official.questionDetail || {}).flat().filter(question => question.mode === 'individual' || question.mode === 'unclassified');
    const individualCorrect = individualQuestions.filter(question => question.status === 'correct').length;
    const individualExpectedPct = individualQuestions.length ? Math.round(individualCorrect / individualQuestions.length * 100) : 0;
    const operationQuestions = Object.values(official.questionDetail || {}).flat().filter(question => question.mode === 'operations');
    const operationCorrect = operationQuestions.filter(question => question.status === 'correct').length;
    const operationExpectedPct = operationQuestions.length ? Math.round(operationCorrect / operationQuestions.length * 100) : 0;
    assert((await page.locator('[data-result-mode="operations"]').textContent()).includes(`${operationExpectedPct}%`), 'La precisi?n de Operaciones debe coincidir con las respuestas publicadas');
    assert((await page.locator('[data-result-mode="individual"]').textContent()).includes(`${individualExpectedPct}%`), 'La precisi?n individual debe coincidir con las respuestas publicadas');
    const runId = new Date().toISOString().replace(/[:.]/g, '-');
    const evidenceDir = path.join(process.cwd(), 'evidence', `${longDetail ? 'ranking-detalle-largo' : 'ranking-diagnostico-proceso'}-${runId}`);
    fs.mkdirSync(evidenceDir, { recursive: true });
    for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
      await page.setViewportSize(viewport);
      const layout = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, modes: [...document.querySelectorAll('[data-result-mode]')].map(node => node.getBoundingClientRect().width) }));
      assert(layout.scrollWidth <= layout.width, `No debe desbordarse horizontalmente a ${viewport.width}px`);
      assert.equal(layout.modes.length, 3);
      assert(layout.modes.every(width => width > 0));
      if (longDetail) {
        assert.equal(await page.locator('[data-result-mode] article').count(), 120, 'El modo de detalle largo debe pintar las 120 respuestas sintéticas');
        const documentSize = await page.evaluate(() => ({ scrollHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth }));
        assert(documentSize.scrollHeight > viewport.height, 'La página debe permitir desplazamiento vertical al haber muchas respuestas');
        await page.locator('[data-testid="student-mode-details"]').scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(evidenceDir, `${viewport.width}x${viewport.height}-detalle-visible.png`) });
      }
      if (!longDetail) await page.screenshot({ path: path.join(evidenceDir, `${viewport.width}x${viewport.height}-matriz.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByRole('button', { name: /^Gr/ }).last().click();
    assert.equal(await page.locator('[data-result-mode] [data-testid="exercise-bars"]').count(), 3, 'La gráfica debe aparecer dentro de cada modo del alumno');
    await page.getByRole('button', { name: /Generar PDF de gr/ }).click();
    assert((await page.title()).includes('Grafica'), 'El PDF debe usar el nombre de archivo correspondiente a la gráfica activa.');
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: 1000, height: 1300 });
    await page.screenshot({ path: path.join(previewDir, 'pdf-grafica-vista-actual.png'), fullPage: true });
    await page.pdf({ path: path.join(previewDir, 'pdf-grafica-vista-actual.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    const individualChartText = await page.locator('[data-result-mode="individual"] [data-testid="exercise-bars"]').textContent();
    assert(individualChartText.includes('Escritura') && individualChartText.includes('3 cifras') && individualChartText.includes('Lectura') && individualChartText.includes('2 cifras'), 'Sentido numerico debe separar las barras por cantidad de cifras');
    const wrongSumSegment = page.getByRole('img', { name: /Suma.*Errores/ }).first();
    await wrongSumSegment.focus();
    const answerTooltip = page.getByRole('tooltip');
    await answerTooltip.waitFor({ state: 'visible' });
    const answerTooltipText = await answerTooltip.innerText();
    assert(answerTooltipText.includes('Respuesta del alumno: 6') && answerTooltipText.includes('Respuesta esperada: 7'), 'el tooltip del error debe mostrar la respuesta escrita y la respuesta correcta');
    await answerTooltip.evaluate(node => node.blur());
    const numberSenseChart = page.locator('[data-result-mode="individual"] [data-testid="exercise-bars"] section').filter({ hasText: /Sentido/ }).last();
    const digitLabels = (await numberSenseChart.locator('div.mt-1.grid > span').allTextContents()).filter(label => label.trim());
    assert(digitLabels[0].includes('2 cifras') && digitLabels[1].includes('3 cifras'), 'Las barras de sentido numérico deben ordenarse de menor a mayor cantidad de cifras');
    if (longDetail) {
      const chartViewport = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      assert(chartViewport.scrollWidth <= chartViewport.width, 'La gráfica de muchos resultados no debe desbordar horizontalmente la página');
      await page.locator('[data-result-mode="operations"]').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(evidenceDir, '1366x768-grafica.png') });
      await page.setViewportSize({ width: 360, height: 800 });
      const chartSegment = page.locator('[data-result-mode="individual"] [role="img"][tabindex="0"]').first();
      await chartSegment.focus();
      const tooltip = page.getByRole('tooltip');
      await tooltip.waitFor({ state: 'visible' });
      await tooltip.focus();
      await page.waitForTimeout(220);
      assert(await tooltip.isVisible(), 'La etiqueta debe permanecer abierta al mover el foco del segmento a su contenido');
      const tooltipData = await tooltip.evaluate(node => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, viewport: innerWidth, listed: node.querySelectorAll('li').length, text: node.textContent || '' };
      });
      const exerciseCount = Number(tooltipData.text.match(/(\d+) ejercicios?/i)?.[1] || 0);
      assert(tooltipData.width <= 320 && tooltipData.left >= 0 && tooltipData.right <= tooltipData.viewport, 'La etiqueta debe quedar dentro de la pantalla móvil');
      assert(tooltipData.listed === exerciseCount && exerciseCount > 1, 'La etiqueta debe mostrar todas las respuestas de ese bloque');
      await page.screenshot({ path: path.join(evidenceDir, '360x800-grafica-etiqueta.png') });
    } else {
      await page.screenshot({ path: path.join(evidenceDir, '1366x768-grafica.png'), fullPage: true });
    }
    assert.deepEqual(errors, []);
    console.log('OK: detalle UI verificado contra la fila publicada; tres modos, respuestas, tiempos y precisi?n responsiva.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
