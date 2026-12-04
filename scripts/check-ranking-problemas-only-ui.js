'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const htmlTemplate = fs.readFileSync('ranking.html', 'utf8');
const buildDir = process.env.MATH_ATTACK_RANKING_BUILD_DIR || path.resolve('ranking-ui-build');
const buildHtml = fs.readFileSync(path.join(buildDir, 'index.html'), 'utf8');
const jsAsset = buildHtml.match(/<script[^>]+src="([^"]+\.js)"/i)?.[1];
const cssAsset = buildHtml.match(/<link[^>]+href="([^"]+\.css)"/i)?.[1];
assert(jsAsset && cssAsset, 'Falta el build actual de Ranking.');
const assetUrl = asset => asset.startsWith('/ranking-assets/') ? asset : `/ranking-assets/${asset.replace(/^\//, '')}`;
const rankingHtml = htmlTemplate
  .replace(/src="\/ranking-assets\/assets\/[^\"]+\.js"/i, `src="${assetUrl(jsAsset)}"`)
  .replace(/href="\/ranking-assets\/assets\/[^\"]+\.css"/i, `href="${assetUrl(cssAsset)}"`);
const assetFile = asset => path.join(buildDir, asset.replace(/^\/ranking-assets\//, ''));
const evidenceDir = path.resolve('evidence/ranking-solo-problemas-2026-11-12');
fs.mkdirSync(evidenceDir, { recursive: true });

const questions = [
  { operation: '+', mode: 'problems', problemKind: 'complete', question: 'Una caja tiene 18 lápices y agregan 7. ¿Cuántos hay?', studentAnswer: 24, expectedAnswer: 25, status: 'wrong', elapsedMs: 18000 },
  { operation: '−', mode: 'problems', problemKind: 'keywords', question: 'Había 31 libros y prestaron 8. ¿Cuántos quedan?', studentAnswer: 23, expectedAnswer: 23, status: 'correct', elapsedMs: 14000 },
  { operation: '×', mode: 'problems', problemKind: 'operation', question: 'Hay 6 bolsas con 4 canicas cada una. ¿Cuántas canicas hay?', studentAnswer: 24, expectedAnswer: 24, status: 'correct', elapsedMs: 16000 },
  { operation: '÷', mode: 'problems', problemKind: 'word', question: 'Se reparten 84 tarjetas entre 4 equipos. ¿Cuántas recibe cada equipo?', studentAnswer: 21, expectedAnswer: 21, status: 'correct', elapsedMs: 19000 },
];
const problemResultItems = questions.map((question, index) => ({
  problemId: `problema-${index + 1}`, operation: question.operation, problem: question.question,
  completed: true, firstTryCorrect: index !== 0, needsRetry: index === 0, attemptCount: index === 0 ? 2 : 1,
  elapsedMs: question.elapsedMs, identificationCorrect: index !== 0, solvingAttempted: true,
  solvingCorrect: true,
  attempts: index === 0
    ? [
        { stage: 'keyword', response: 'quitar', correct: false, expected: 'agregar' },
        { stage: 'operation', response: '−', correct: false, expected: '+' },
        { stage: 'solve', response: '24', correct: false, expected: '25' },
        { stage: 'solve', response: '25', correct: true, expected: '25' },
      ]
    : [
        { stage: 'keyword', response: 'repartir / quitar / grupos', correct: true, expected: 'Palabra clave correcta' },
        { stage: 'operation', response: question.operation, correct: true, expected: question.operation },
        { stage: 'solve', response: String(question.expectedAnswer), correct: true, expected: String(question.expectedAnswer) },
      ],
}));

const verticalErrors = [
  { operation: '+', stepType: 'result', questionNumber: 1, question: questions[0].question, stepNumber: 3, stepNote: 'Escribe el resultado debajo.', entered: '24', expected: '25', placeLabel: 'unidades' },
  { operation: '+', stepType: 'carry', questionNumber: 1, question: questions[0].question, stepNumber: 2, stepNote: 'Escribe la llevada.', entered: '1', expected: '2', placeLabel: 'decenas' },
  { operation: '−', stepType: 'borrow', questionNumber: 2, question: questions[1].question, stepNumber: 1, stepNote: 'Pide prestado.', entered: '0', expected: '1', placeLabel: 'decenas' },
  { operation: '×', stepType: 'partial', questionNumber: 3, question: questions[2].question, stepNumber: 2, stepNote: 'Calcula el producto parcial.', entered: '20', expected: '24', placeLabel: 'unidades' },
  { operation: '÷', stepType: 'bring_down', questionNumber: 4, question: questions[3].question, stepNumber: 4, stepNote: 'Baja la siguiente cifra.', entered: '3', expected: '4', placeLabel: 'Etapa 2' },
].map(error => ({ ...error, questionMode: 'problems' }));

const fixture = {
  id: 41, name: 'María Ejemplo', grade: '5A', score: 86, correct: 3, wrong: 1, timeout: 0, total: 4, pct: 75,
  gameMode: 'solo', setupMode: 'problems', isExam: true, testTitle: 'Diagnóstico de problemas', testFolio: 'PR-01',
  testId: '11111111-1111-4111-8111-111111111111', attemptId: '22222222-2222-4222-8222-222222222222',
  officialAttemptId: '33333333-3333-4333-8333-333333333333', rankingPublicationId: '44444444-4444-4444-8444-444444444444',
  questionDetail: { '+': [questions[0]], '−': [questions[1]], '×': [questions[2]], '÷': [questions[3]] },
  problemResults: {
    modality: 'complete', answerMode: 'write', targetCount: 4, completedCount: 4, retryCount: 1, retryAttempts: 1,
    firstTryCorrectCount: 3, firstTryAccuracy: 75, averageTimeMs: 17000, bestStreak: 3,
    identification: { attempted: 4, correct: 3, accuracy: 75 }, solving: { attempted: 4, correct: 4, accuracy: 100 },
    items: problemResultItems,
  },
  stepErrors: verticalErrors, date: '12/11/2026', time: '10:30',
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://ranking-problems.test/ranking', route => route.fulfill({ status: 200, contentType: 'text/html', body: rankingHtml }));
    await page.route('http://ranking-problems.test/ranking-assets/**', route => {
      const asset = new URL(route.request().url()).pathname;
      return fs.existsSync(assetFile(asset))
        ? route.fulfill({ status: 200, contentType: asset.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(assetFile(asset)) })
        : route.fulfill({ status: 404, body: 'Not found' });
    });
    await page.route('http://ranking-problems.test/chart.umd.min.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.route('http://ranking-problems.test/api/ranking', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([fixture]) }));
    await page.route('http://ranking-problems.test/api/players', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto('http://ranking-problems.test/ranking', { waitUntil: 'networkidle' });
    assert.deepEqual(errors, [], 'No debe haber excepciones al cargar el Ranking.');
    await page.getByRole('tab', { name: /Pruebas/ }).click();
    await page.getByRole('button', { name: /12\/11\/2026/ }).click();
    await page.getByRole('button', { name: /Diagnóstico de problemas/ }).click();

    const modes = page.locator('[data-result-mode]');
    assert.equal(await modes.count(), 1, 'La fixture debe mostrar exclusivamente un modo.');
    assert.equal(await modes.first().getAttribute('data-result-mode'), 'problems', 'La única sección debe ser Modo Problemas.');
    const problemMode = page.locator('[data-result-mode="problems"]');
    const summary = await problemMode.textContent();
    for (const phrase of ['Modo Problemas', 'Escritura de palabras clave', 'Elección o escritura de la operación', 'Resolución de la operación', 'El resultado que escribió', 'La llevada que anotó', 'Pedir prestado', 'Productos parciales', 'Bajar cifra', '24', '25']) {
      assert(summary.includes(phrase), `La presentación debe incluir: ${phrase}`);
    }
    await problemMode.locator('summary').filter({ hasText: /Errores en pasos/ }).click();
    const expanded = await problemMode.textContent();
    assert(expanded.includes('31 libros') && expanded.includes('84 tarjetas'), 'Los errores deben conservar el enunciado para ubicarlos.');
    await page.evaluate(() => document.querySelectorAll('body *').forEach(element => {
      if (['fixed', 'sticky'].includes(getComputedStyle(element).position)) element.style.visibility = 'hidden';
    }));
    await problemMode.screenshot({ path: path.join(evidenceDir, '1440x1050-modo-problemas.png'), animations: 'disabled' });

    await problemMode.getByRole('button', { name: /Palabras clave/ }).click();
    const keywordView = await problemMode.textContent();
    assert(keywordView.includes('Pedir prestado') && keywordView.includes('31 libros'), 'El filtro debe conservar el diagnóstico del problema de palabras clave correspondiente.');
    assert(!keywordView.includes('Productos parciales') && !keywordView.includes('Bajar cifra'), 'El filtro debe ocultar los errores verticales de otros problemas.');
    await problemMode.getByRole('button', { name: /Mostrar todas las operaciones/ }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileLayout = await problemMode.evaluate(element => ({ width: element.getBoundingClientRect().width, scrollWidth: element.scrollWidth, pageWidth: document.documentElement.scrollWidth }));
    assert(mobileLayout.pageWidth <= 390, `La vista móvil no debe desbordarse: ${JSON.stringify(mobileLayout)}`);
    await problemMode.screenshot({ path: path.join(evidenceDir, '390x844-modo-problemas.png'), animations: 'disabled' });
    assert.deepEqual(errors, [], 'No debe haber errores de ejecución en la vista Problemas.');
    console.log(`OK: modo Problemas aislado, 4 enunciados, 3 etapas, 5 errores verticales y vista móvil sin desbordamiento. Capturas: ${evidenceDir}`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
