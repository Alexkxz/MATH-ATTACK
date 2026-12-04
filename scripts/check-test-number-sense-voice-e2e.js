'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const { createTestStore } = require('../src/server/exams/testStore');
const { createTestService } = require('../src/server/exams/testService');
const { createOfficialAttemptService } = require('../src/server/exams/officialAttemptService');
const { answerQuestion } = require('../src/server/exams/studentTestFlowService');

const projectRoot = path.resolve(__dirname, '..');
const ids = {
  test: '71717171-7171-4171-8171-717171717171',
  student: '81818181-8181-4181-8181-818181818181',
  creator: '92929292-9292-4292-8292-929292929292',
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(error => error ? reject(error) : resolve(port));
  });
});

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGINT');
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(5000)]);
  if (child.exitCode === null && child.signalCode === null) child.kill();
}

async function waitReady(base, child, output) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`servidor temporal cerró durante el inicio: ${output()}`);
    try {
      if ((await fetch(`${base}/api/ranking/avatars`)).ok) return;
    } catch (_) {}
    await sleep(125);
  }
  throw new Error(`servidor temporal no respondió: ${output()}`);
}

function loadRoot(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function getAttempt(file) {
  const root = loadRoot(file);
  const attempt = root.attempts.find(item => item.testId === ids.test && item.accountPlayerId === ids.student);
  assert(attempt, 'el servidor guarda el intento del alumno ficticio');
  return attempt;
}

async function waitForAnswer(file, index) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const answer = getAttempt(file).progress.answers?.[index];
    if (answer) return answer;
    await sleep(100);
  }
  throw new Error(`el servidor no guardó la respuesta ${index + 1} en diez segundos`);
}

async function loginStudent(page, base) {
  await page.goto(`${base}/math-attack.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('#loginNameInput').fill('Alumno Sentido Numérico E2E');
  await page.locator('#loginPinDigits .login-pin-digit').evaluateAll((inputs, pin) => {
    inputs.forEach((input, index) => {
      input.value = pin[index];
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }, '7319');
  await page.locator('.login-btn-main').click();
  await page.waitForSelector('#step1Screen.active', { timeout: 15000 });
}

async function openAssignedTest(page) {
  await page.getByRole('button', { name: 'Pruebas' }).click();
  await page.locator('#studentAssignedTests article').waitFor({ state: 'visible', timeout: 10000 });
  const card = page.locator('#studentAssignedTests article').filter({ hasText: 'Sentido numérico: escritura y lectura' });
  await card.waitFor({ state: 'visible' });
  await card.getByRole('button', { name: /Comenzar/ }).click();
  await page.waitForSelector('#gameScreen.active', { timeout: 15000 });
  await page.locator('#writeInput').waitFor({ state: 'visible', timeout: 10000 });
}

async function main() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-number-sense-e2e-'));
  assert(!tempRoot.startsWith(projectRoot + path.sep), 'datos y capturas temporales deben quedar fuera del proyecto');
  const dataDir = path.join(tempRoot, 'data');
  const captureDir = path.join(tempRoot, 'captures');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(captureDir, { recursive: true });

  const player = {
    id: ids.student,
    name: 'Alumno Sentido Numérico E2E',
    pin: '7319',
    grade: '5A',
    aureos: 0,
    experiencia: 0,
    dailyStreak: { current: 0, best: 0, lastDate: '01/01/2000' },
    achievements: [],
    gamesPlayed: 0,
  };
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify([player]), 'utf8');
  fs.writeFileSync(path.join(dataDir, 'ranking.json'), '[]', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'aureosLog.json'), '[]', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'config.json'), '{}', 'utf8');

  const testsFile = path.join(dataDir, 'pruebas.json');
  const testStore = createTestStore({ baseDir: dataDir, logger: { error() {} } });
  const service = createTestService({ store: testStore, clock: () => Date.parse('2026-11-18T18:00:00.000Z') });
  const created = service.create({
    title: 'Sentido numérico: escritura y lectura',
    creator: ids.creator,
    configuration: {
      version: 1,
      grade: '5A',
      modes: ['individual'],
      enabledOperations: [],
      opsConfig: {},
      order: 'ordered',
      numberSenseConfig: {
        activities: ['number-writing', 'number-reading'],
        digitQuantities: {
          'number-writing': { 2: 1 },
          'number-reading': { 3: 1 },
        },
        useVoice: true,
      },
      modeTiming: {
        'number-writing': { type: 'question', questionSeconds: 17 },
        'number-reading': { type: 'mode', modeSeconds: 240 },
      },
      allowedAttempts: 1,
      answerMode: 'options',
    },
  });
  ids.test = created.testId; // el servidor ignora el testId del cliente (M2)
  service.update(ids.test, 2, { title: 'Sentido numérico: escritura y lectura' });
  service.replaceAssignments(ids.test, [{ targetType: 'student', accountPlayerId: ids.student }]);
  service.start(ids.test, 3, { now: '2026-11-18T18:00:00.000Z' });

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const serverOutput = [];
  const env = {
    ...process.env,
    PORT: String(port),
    MATH_ATTACK_DATA_PATH: dataDir,
    MATH_ATTACK_TESTS_PATH: testsFile,
    MATH_ATTACK_GROUPS_PATH: path.join(dataDir, 'groups.json'),
    MATH_ATTACK_LOG_PATH: path.join(tempRoot, 'server.log'),
  };
  const child = spawn(process.execPath, ['server.js'], {
    cwd: projectRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', chunk => serverOutput.push(chunk.toString()));
  child.stderr.on('data', chunk => serverOutput.push(chunk.toString()));
  const output = () => serverOutput.join('').slice(-5000);

  let browser;
  let context;
  const pageErrors = [];
  const failedApi = [];
  try {
    await waitReady(base, child, output);
    const maestroResponse = await fetch(`${base}/maestro`);
    assert.equal(maestroResponse.status, 200, '/maestro responde en el servidor aislado');
    const maestroHtml = await maestroResponse.text();
    const maestroBundlePath = maestroHtml.match(/src="([^"]+index-[^"]+\.js)"/)?.[1];
    assert(maestroBundlePath, '/maestro referencia un bundle compilado');
    const maestroBundleResponse = await fetch(`${base}${maestroBundlePath}`);
    assert.equal(maestroBundleResponse.status, 200, 'el servidor entrega el bundle actual de React');
    const maestroBundle = await maestroBundleResponse.text();
    assert(maestroBundle.includes('data-number-sense-use-voice') && maestroBundle.includes('Usar voz'), 'el bundle servido contiene el control Usar voz');
    assert(maestroBundle.includes('Dictado por voz y respuesta escrita'), 'el resumen identifica la configuracion de dictado');
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => {
      const spoken = [];
      class MockUtterance { constructor(text) { this.text = text; this.lang = ''; this.rate = 1; } }
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: MockUtterance });
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        cancel() {}, getVoices() { return []; }, speak(utterance) { spoken.push({ text: utterance.text, lang: utterance.lang, rate: utterance.rate, volume: utterance.volume }); window.__spokenNumbers = spoken; utterance.onend?.(); },
      } });
    });
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && new URL(response.url()).pathname.startsWith('/api/')) {
        failedApi.push({ status: response.status(), path: new URL(response.url()).pathname });
      }
    });

    await loginStudent(page, base);
    await openAssignedTest(page);

    const attempt = getAttempt(testsFile);
    const questions = attempt.progress.questions;
    assert.equal(questions.length, 2, 'el intento activo contiene exactamente dos preguntas');
    assert.deepEqual(questions.map(question => question.activityMode), ['number-writing', 'number-reading']);
    assert.equal(questions[0].questionMode, 'individual');
    assert.equal(questions[1].questionMode, 'individual');

    const first = questions[0];
    assert.equal(first.useVoice, true, 'la pregunta recibe la opcion de voz congelada al activar');
    assert.equal(answerQuestion(first, first.prompt), false, 'Escritura no acepta palabras como respuesta aunque el numero se dicte');
    assert.equal(answerQuestion(first, String(first.numberValue)), true, 'Escritura conserva la correccion numerica');
    await page.waitForFunction(() => window.__spokenNumbers?.length > 0);
    assert(await page.locator('#questionText').innerText().then(value => value.includes('cifras')), 'la instruccion de voz indica responder con cifras');
    assert.equal(await page.locator('#numberSenseAudioBtn').isVisible(), true, 'el boton permite repetir el dictado');
    assert.equal((await page.evaluate(() => window.__spokenNumbers.at(-1))).text, first.prompt, 'Escritura dicta el mismo numero cuyo valor se escribe con cifras');
    const initialSpeech = await page.evaluate(() => window.__spokenNumbers.at(-1));
    assert.equal(initialSpeech.rate, 0.78, 'el dictado utiliza una velocidad reducida');
    assert.equal(initialSpeech.volume, 1, 'la voz solicita el maximo volumen del navegador');
    const spokenBeforeRepeat = await page.evaluate(() => window.__spokenNumbers.length);
    await page.evaluate(() => { window.__voiceDuckLevels=[]; window.__originalBgGain=bgGain; bgGain={gain:{cancelScheduledValues(){},setTargetAtTime(value){window.__voiceDuckLevels.push(value)},linearRampToValueAtTime(value){window.__voiceDuckLevels.push(value)}}}; });
    await page.locator('#numberSenseAudioBtn').click();
    assert.equal(await page.evaluate(() => window.__spokenNumbers.length), spokenBeforeRepeat + 1, 'el alumno puede repetir el dictado');
    const duckLevels=await page.evaluate(() => { const values=window.__voiceDuckLevels; bgGain=window.__originalBgGain; return values; });
    assert.deepEqual(duckLevels, [0.002,0.13], 'la musica baja durante la voz y vuelve a su nivel al terminar');
    assert.equal(first.digitLevel, 2);
    assert.equal(await page.evaluate(() => timeLimit), 17, 'Writing applies its question timer');
    assert(await page.locator('#questionText').innerText().then(value => value.includes('cifras')), 'Escritura presenta la instruccion de voz en lugar del enunciado visible');
    const audioLayout = await page.evaluate(() => { const audio = document.querySelector('#numberSenseAudioBtn').getBoundingClientRect(); const input = document.querySelector('#writeInput').getBoundingClientRect(); return { audioBottom: audio.bottom, inputTop: input.top, fontSize: getComputedStyle(document.querySelector('#questionText')).fontSize }; });
    assert(audioLayout.audioBottom <= audioLayout.inputTop, 'el boton de repetir no se encima con la respuesta');
    const writeField = page.locator('#writeInput');
    assert.equal(await writeField.getAttribute('type'), 'number', 'Escritura pide una respuesta numérica');
    assert.equal(await writeField.getAttribute('inputmode'), 'numeric', 'Escritura ofrece teclado numérico');
    await page.setViewportSize({ width: 360, height: 800 });
    const firstMetrics = await page.evaluate(() => ({
      viewport: innerWidth,
      page: document.documentElement.scrollWidth,
      input: (() => { const rect = document.querySelector('#writeInput').getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }; })(),
    }));
    assert(firstMetrics.page <= firstMetrics.viewport, `la partida no debe desbordar a 360x800: ${JSON.stringify(firstMetrics)}`);
    assert(firstMetrics.input.left >= 0 && firstMetrics.input.right <= 360 && firstMetrics.input.bottom <= 800, `campo visible en móvil: ${JSON.stringify(firstMetrics)}`);
    const firstCapture = path.join(captureDir, 'game-writing-360x800.png');
    await page.screenshot({ path: firstCapture, fullPage: true });

    await writeField.fill(String(first.numberValue));
    await page.locator('#writeSubmit').click();
    const firstAnswer = await waitForAnswer(testsFile, 0);
    assert.equal(firstAnswer.corrected, true, 'el servidor califica como correcta la respuesta en cifras de Escritura');
    await page.waitForFunction(() => typeof qIndex !== 'undefined' && qIndex === 1, { timeout: 10000 });

    const second = getAttempt(testsFile).progress.questions[1];
    await page.waitForFunction(() => window.__spokenNumbers?.length >= 3);
    assert.equal(second.useVoice, true, 'Lectura conserva la opcion de voz');
    assert.equal(answerQuestion(second, String(second.numberValue)), false, 'Lectura no acepta cifras como respuesta aunque el numero se dicte');
    assert.equal(answerQuestion(second, second.answer), true, 'Lectura conserva la correccion escrita en palabras');
    assert.match(await page.locator('#questionText').innerText(), /Escucha la cantidad y escr[ií]bela con palabras/);
    assert.equal((await page.evaluate(() => window.__spokenNumbers.at(-1))).text, await page.evaluate(value => numberToSpanish(value), second.numberValue), 'Lectura dicta el numero y conserva respuesta escrita en palabras');
    assert.equal(await page.evaluate(() => ansMode), 'write', 'usar voz no activa reconocimiento de voz como respuesta');
    assert.equal(second.activityMode, 'number-reading');
    assert.equal(second.digitLevel, 3);
    await page.waitForFunction(() => document.querySelector('#questionText')?.textContent.includes('palabras'), { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('#writeInput')?.type === 'text', { timeout: 10000 });
    assert.match(await page.locator('#questionText').innerText(), /Escucha la cantidad y escr[ií]bela con palabras/, 'al cambiar a Lectura mantiene la instruccion de dictado');
    assert.equal(await writeField.getAttribute('type'), 'text', 'Lectura cambia el campo a texto');
    assert.equal(await writeField.getAttribute('inputmode'), 'text', 'Lectura solicita teclado de texto');
    assert.equal(await writeField.getAttribute('placeholder'), 'Escribe el nombre del número');
    assert.equal(await page.evaluate(() => timeLimit), 240, 'Reading applies its own global mode timer');
    assert(await page.evaluate(() => _examModeRemainingMs['number-reading'] <= 240000 && _examModeRemainingMs['number-reading'] > 0), 'Reading timer starts with its configured balance');
    await page.setViewportSize({ width: 1366, height: 768 });
    const secondMetrics = await page.evaluate(() => ({
      viewport: innerWidth,
      page: document.documentElement.scrollWidth,
      input: (() => { const rect = document.querySelector('#writeInput').getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }; })(),
    }));
    assert(secondMetrics.page <= secondMetrics.viewport, `la partida no debe desbordar a 1366x768: ${JSON.stringify(secondMetrics)}`);
    assert(secondMetrics.input.left >= 0 && secondMetrics.input.right <= 1366 && secondMetrics.input.bottom <= 768, `campo visible en escritorio: ${JSON.stringify(secondMetrics)}`);
    const secondCapture = path.join(captureDir, 'game-reading-1366x768.png');
    await page.screenshot({ path: secondCapture, fullPage: true });

    await writeField.fill(String(second.answer));
    await page.locator('#writeSubmit').click();
    const secondAnswer = await waitForAnswer(testsFile, 1);
    assert.equal(secondAnswer.corrected, true, 'el servidor califica como correcta la respuesta en palabras de Lectura');
    await page.waitForSelector('#resultsScreen.active', { timeout: 15000 });

    const finalAttempt = getAttempt(testsFile);
    const savedRoot = loadRoot(testsFile);
    const savedResult = savedRoot.results.find(result => result.attemptId === finalAttempt.attemptId);
    assert.deepEqual(savedResult.modeTiming, { 'number-writing': { type: 'question', questionSeconds: 17 }, 'number-reading': { type: 'mode', modeSeconds: 240 } }, 'the result retains both configured timers');
    const numberSenseDetails = savedResult.questionDetail.N;
    assert.deepEqual(numberSenseDetails.map(question => [question.activityMode, question.digitLevel, question.status]), [['number-writing', 2, 'correct'], ['number-reading', 3, 'correct']], 'result detail retains each activity, digit level, and score');
    const publicationRoot = loadRoot(testsFile);
    publicationRoot.tests.find(test => test.testId === ids.test).status = 'finished';
    const rankingFile = path.join(dataDir, 'ranking.json');
    const publicationService = createOfficialAttemptService({
      root: publicationRoot,
      actor: 'admin',
      loadRanking: () => JSON.parse(fs.readFileSync(rankingFile, 'utf8')),
      saveRanking: rows => fs.writeFileSync(rankingFile, JSON.stringify(rows), 'utf8'),
      persist: () => fs.writeFileSync(testsFile, JSON.stringify(publicationRoot), 'utf8'),
    });
    publicationService.officialize({ testId: ids.test, attemptId: finalAttempt.attemptId, accountPlayerId: ids.student, actor: 'admin', eventId: 'a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1', reason: 'Publicación sintética de Sentido numérico' });
    publicationService.publish({ testId: ids.test, attemptId: finalAttempt.attemptId, actor: 'admin', eventId: 'b2b2b2b2-b2b2-42b2-82b2-b2b2b2b2b2b2', reason: 'Publicación sintética de Sentido numérico' });
    const ranking = JSON.parse(fs.readFileSync(path.join(dataDir, 'ranking.json'), 'utf8'));
    const published = ranking.find(result => result.testId === ids.test);
    assert(published, 'synthetic ranking contains the exam result');
    assert.deepEqual(published.questionDetail.N.map(question => [question.activityMode, question.digitLevel, question.status]), [['number-writing', 2, 'correct'], ['number-reading', 3, 'correct']], 'ranking retains activities and digit levels');
    assert.deepEqual(published.modeTiming, savedResult.modeTiming, 'ranking retains per-activity timers');
    assert.deepEqual(pageErrors, [], `sin errores de JavaScript: ${JSON.stringify(pageErrors)}`);
    assert.deepEqual(failedApi, [], `sin respuestas HTTP fallidas de API: ${JSON.stringify(failedApi)}`);
    console.log(`OK E2E de voz: Escritura y Lectura dictadas, repeticion disponible, respuestas escritas y 2/2 correctas. Capturas temporales: ${captureDir}`)
    console.log(`Datos aislados en: ${dataDir}`);
    console.log(`Capturas: ${firstCapture} | ${secondCapture}`);
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    await stopServer(child);
  }
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
