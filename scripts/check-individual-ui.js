'use strict';

const { chromium } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startTestServer } = require('./server-test-utils');

function createIsolatedDataDir() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-individual-ui-'));
  const fixtures = {
    'players.json': [], 'ranking.json': [], 'devices.json': [], 'aureosLog.json': [], 'config.json': {},
    'groups.json': { schemaVersion: 1, groups: [], events: [] },
    'pruebas.json': { schemaVersion: 1, tests: [], assignments: [], attempts: [], checkpoints: [], results: [], events: [], officialAttempts: [], rankingPublications: [], rewardSettlements: [] },
    'problemas.json': { schemaVersion: 1, problems: [] },
  };
  for (const [name, value] of Object.entries(fixtures)) fs.writeFileSync(path.join(dataDir, name), JSON.stringify(value), 'utf8');
  return dataDir;
}

async function stopServer(server) {
  if (!server || server.exitCode !== null) return;
  server.kill('SIGINT');
  await Promise.race([new Promise(resolve => server.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 5000))]);
  if (server.exitCode === null && server.signalCode === null) server.kill('SIGKILL');
}

function removeIsolatedDataDir(dataDir) {
  const root = path.resolve(os.tmpdir());
  const target = path.resolve(dataDir);
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || !path.basename(target).startsWith('math-attack-individual-ui-')) {
    throw new Error(`Unsafe temporary cleanup blocked: ${target}`);
  }
  fs.rmSync(target, { recursive: true, force: true });
}

const findings = [];
function result(section, ok, detail) { findings.push({ section, ok, detail }); }

async function enterIndividual(page) {
  await page.goto(page.baseUrl + '/math-attack.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => _entrarAlJuego('AuditorÃ­a CÃ¡lculo Mental'));
  await page.click('#workspaceSidebar .workspace-nav-item:nth-child(2)');
  await page.waitForSelector('#workspaceWizardHost [data-wizard-action="type"]');
}

async function panelState(page) {
  const state = await page.evaluate(() => {
    const root=document.querySelector('#step1Screen');
    const main=document.querySelector('#studentWorkspace .workspace-main');
    const panel=document.querySelector('#workspaceWizardHost .workspace-dynamic-panel');
    const panelRect=panel?.getBoundingClientRect(),mainRect=main?.getBoundingClientRect();
    const mainOverflow=getComputedStyle(main).overflowY,panelInside=!panelRect||(panelRect.top>=mainRect.top-1&&panelRect.bottom<=mainRect.bottom+1);
    const panelReachable=panelInside||(mainOverflow==='auto'&&main.contains(panel)&&main.scrollHeight>=panelRect.height);
    return {name:workspaceDynamicState?.panel||null,documentScroll:document.documentElement.scrollHeight>innerHeight+1,rootOverflow:getComputedStyle(root).overflowY,mainOverflow,panelInside,panelReachable,panelBounds:panelRect&&{top:panelRect.top,bottom:panelRect.bottom},mainBounds:mainRect&&{top:mainRect.top,bottom:mainRect.bottom},panelHeight:panelRect?.height,mainHeight:mainRect?.height,mainScrollHeight:main.scrollHeight};
  });
  if(state.name)result(`${state.name} Â· panel accesible`,!state.documentScroll&&state.rootOverflow==='hidden'&&['hidden','auto'].includes(state.mainOverflow)&&state.panelReachable,JSON.stringify(state));
  return state.name;
}

async function panelControls(page) {
  return page.evaluate(() => ({
    panel: workspaceDynamicState?.panel,
    addSub: document.querySelectorAll('[data-wizard-action="addsub"]').length,
    cifras: document.querySelectorAll('[data-wizard-action="cifras"]').length,
    tables: document.querySelectorAll('[data-wizard-action="tblmode"]').length,
    tableChoices: document.querySelectorAll('[data-wizard-action="table"]').length,
    dividendDigits: document.querySelectorAll('[data-wizard-action="mental-dividend-digits"]').length,
    divisionModes: document.querySelectorAll('[data-wizard-action="mental-div-mode"]').length,
    specificLabels: [...document.querySelectorAll('#workspaceWizardHost .workspace-dynamic-group-label')].map(node => node.textContent.trim()),
    qpt: document.querySelectorAll('#workspaceQptSlider').length,
    qptTable: document.querySelectorAll('#workspaceQptTableSlider').length,
    multiplierRange: document.querySelectorAll('#workspaceMultMin, #workspaceMultMax').length,
    colors: document.querySelectorAll('[data-wizard-action="color"]').length,
    visual: document.querySelectorAll('[data-wizard-action="visual"]').length,
    manner: document.querySelectorAll('[data-wizard-action="manner"]').length,
  }));
}

async function auditSliderAlignment(page, section) {
  const report = await page.evaluate(() => {
    const measure = (input, labels) => {
      if (!input || !labels) return { present: false };
      const inputRect = input.getBoundingClientRect();
      const labelRect = labels.getBoundingClientRect();
      const spans = [...labels.querySelectorAll('span')];
      const expected = spans.map(span => Number.parseFloat(span.style.left));
      const actual = spans.map(span => {
        const rect = span.getBoundingClientRect();
        return ((rect.left + rect.width / 2 - labelRect.left) / labelRect.width) * 100;
      });
      const endpointInset = 11;
      const endpointError = Math.max(
        Math.abs((actual[0] ?? 0) - 0),
        Math.abs((actual.at(-1) ?? 100) - 100),
      );
      const middleError = actual.slice(1, -1).reduce((max, value, index) => Math.max(max, Math.abs(value - expected[index + 1])), 0);
      return { present: true, endpointError, middleError, expected, actual, inputWidth: inputRect.width };
    };
    const quantity = document.querySelector('#workspaceQptTableSlider') || document.querySelector('#workspaceQptSlider');
    const quantityLabels = quantity?.parentElement.querySelector('.workspace-range-labels');
    const multiplierLabels=document.querySelector('#workspaceMultMin')?.closest('.workspace-range-block')?.querySelector('.workspace-range-labels');
    const multiplier = [...document.querySelectorAll('#workspaceMultMin, #workspaceMultMax')].map(input => measure(input, multiplierLabels));
    const ranges = [measure(quantity, quantityLabels), ...multiplier].filter(range => range.present);
    return {
      ranges,
      ok: ranges.length > 0 && ranges.every(range => range.present && range.inputWidth > 0 && range.endpointError <= 4 && range.middleError <= 4),
    };
  });
  result(`${section} Â· sliders`, report.ok, `Etiquetas alineadas al recorrido real: ${JSON.stringify(report)}`);
}

async function auditLegacyNavigationGuard(page) {
  const state = await page.evaluate(() => {
    const beforePanel = workspaceDynamicState?.panel;
    ['goStep1', 'goStep2', 'goStep2to3', 'goOpToStep3', 'goStep3LocalBack', 'goStep3aToStep3b', 'goStep3bBack']
      .forEach(name => window[name]?.());
    return {
      beforePanel,
      afterPanel: workspaceDynamicState?.panel,
      activeLegacyScreens: ['step2Screen', 'stepOpScreen', 'step3LocalScreen', 'step3bLocalScreen']
        .filter(id => document.getElementById(id)?.classList.contains('active')),
    };
  });
  result('Legacy Individual Â· navegaciÃ³n', state.beforePanel === state.afterPanel && state.activeLegacyScreens.length === 0, `El asistente dinÃ¡mico conserva ${state.afterPanel} y no activa pantallas antiguas: ${JSON.stringify(state)}`);
}

async function chooseOperations(page, expected) {
  const buttons = page.locator('#workspaceWizardHost [data-wizard-action="operation"]');
  for (let i = 0; i < await buttons.count(); i += 1) {
    const button = buttons.nth(i);
    const operation = await button.getAttribute('data-value');
    const selected = await button.evaluate(node => node.classList.contains('selected'));
    if (expected.includes(operation) && !selected) await button.click();
    if (!expected.includes(operation) && selected) await button.click();
  }
  return page.evaluate(() => [...selectedOps]);
}

async function auditTableBatchActions(page, section) {
  await page.locator('#workspaceWizardHost [data-wizard-action="tblmode"][data-value="custom"]').click();
  const actions = page.locator('#workspaceWizardHost .workspace-table-actions [data-wizard-action]');
  result(`${section} Â· tablas`, await actions.count() === 2, 'Incluye Limpiar y Revertir');
  await page.locator('#workspaceWizardHost [data-wizard-action="tblClear"]').click();
  const cleared = await page.evaluate(() => ({ selected: [...selectedTbls], disabled: document.querySelector('#workspaceWizardHost [data-wizard-action="next"]')?.disabled }));
  result(`${section} Â· tablas`, cleared.selected.length === 0 && cleared.disabled === true, `Limpiar deselecciona todas y bloquea Continuar: ${JSON.stringify(cleared)}`);
  for (const table of [4, 5, 6, 7, 8]) await page.locator(`#workspaceWizardHost [data-wizard-action="table"][data-value="${table}"]`).click();
  await page.locator('#workspaceWizardHost [data-wizard-action="tblInvert"]').click();
  const inverted = await page.evaluate(() => [...selectedTbls].sort((a, b) => a - b));
  result(`${section} Â· tablas`, JSON.stringify(inverted) === JSON.stringify([1, 2, 3, 9, 10, 11, 12]), `Revertir invierte 4â€“8 y activa 1â€“3, 9â€“12: ${JSON.stringify(inverted)}`);
}

function expectedForMode(type, operations) {
  const addSub = operations.includes('+') || operations.includes('âˆ’');
  const multiplication = operations.includes('Ã—');
  const tables = multiplication || operations.includes('÷');
  return {
    difficulty: ['timed', 'lives', 'countdown', 'bot'].includes(type),
    addSub, cifras: addSub, tables,
    qpt: type === 'bot' ? null : ['free','timed','lives'].includes(type) && addSub,
    qptTable: type === 'bot' ? null : ['free','timed','lives'].includes(type) && tables,
    multiplierRange: multiplication,
    colors: false, visual: true, manner: type === 'bot' ? null : true,
  };
}

function compareControls(mode, controls, expected) {
  const checksByPanel = {
    specific: [['Directas/Llevadas', expected.addSub, controls.addSub > 0], ['Cantidad de cifras', expected.cifras, controls.cifras > 0], ['Tablas', expected.tables, controls.tables > 0]],
    advanced: [['Color manual (se usa el tema)', expected.colors, controls.colors > 0], ['VisualizaciÃ³n', expected.visual, controls.visual > 0], ['Orden', expected.manner, controls.manner > 0]],
    quantities: [['Cantidad por operaciÃ³n', expected.qpt, controls.qpt > 0], ['Cantidad por tabla', expected.qptTable, controls.qptTable > 0]],
    multiplierRange: [['Rango del multiplicando', expected.multiplierRange, controls.multiplierRange === 2]],
  };
  const checks = checksByPanel[controls.panel] || [];
  for (const [label, shouldExist, exists] of checks) {
    if (shouldExist === null) continue;
    result(`${mode} Â· Ã¡rbol`, shouldExist === exists, `${label}: ${exists ? 'presente' : 'omitido'}`);
  }
}

async function advanceToSummary(page, visited, mode, expected) {
  for (let guard = 0; guard < 10; guard += 1) {
    const panel = await panelState(page);
    if (panel && !visited.includes(panel)) visited.push(panel);
    if (panel === 'summary') return true;
    if (['specific', 'advanced', 'quantities', 'multiplierRange'].includes(panel)) compareControls(mode, await panelControls(page), expected);
    if (panel === 'quantities' || panel === 'multiplierRange') await auditSliderAlignment(page, panel);
    const next = page.locator('#workspaceWizardHost [data-wizard-action="next"]');
    if (await next.count() !== 1 || await next.isDisabled()) return false;
    await next.click();
  }
  return false;
}

async function auditMode(page, type) {
  await enterIndividual(page);
  const visited = ['type'];
  await page.locator(`#workspaceWizardHost [data-wizard-action="type"][data-value="${type}"]`).click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  let panel = await panelState(page);
  if (panel === 'difficulty') {
    visited.push(panel);
    const options = await page.locator('#workspaceWizardHost [data-wizard-action="difficulty"]').count();
    result(`${type} Â· Ã¡rbol`, options > 0, `Dificultad: ${options} opciones`);
    await page.locator('#workspaceWizardHost [data-wizard-action="difficulty"]').first().click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  }
  panel = await panelState(page);
  if (panel !== 'answer') result(`${type} Â· Ã¡rbol`, false, `Se esperaba answer y apareciÃ³ ${panel}`);
  else {
    visited.push(panel);
    const answers = await page.locator('#workspaceWizardHost [data-wizard-action="answer"]').count();
    result(`${type} Â· Ã¡rbol`, answers > 0, `Tipo de respuesta: ${answers} opciones`);
    await page.locator('#workspaceWizardHost [data-wizard-action="answer"]').first().click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  }
  if (await panelState(page) !== 'operations') result(`${type} Â· Ã¡rbol`, false, 'No llegÃ³ a operaciones');
  else {
    visited.push('operations');
    const selected = await chooseOperations(page, ['+', 'Ã—']);
    const expected = expectedForMode(type, selected);
    result(`${type} Â· Ã¡rbol`, selected.length > 0, `Operaciones auditadas: ${selected.join(', ')}`);
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    if(type==='bot'){
      visited.push('advanced');
      result(`${type} Â· Ã¡rbol`,await panelState(page)==='advanced','Bot pasa de operaciones a configuraciÃ³n avanzada');
    }else{
      visited.push('specific');
      if (expected.tables) await auditTableBatchActions(page, type);
    }
  }
  const reachedSummary = await advanceToSummary(page, visited, type, expectedForMode(type, ['+', 'Ã—']));
  result(`${type} Â· Ã¡rbol`, reachedSummary, reachedSummary ? 'Llega al resumen' : 'Rama muerta: no llega al resumen');
  const start = page.locator('#workspaceWizardHost [data-wizard-action="start"]');
  result(`${type} Â· inicio`, await start.count() === 1, 'El resumen ofrece un Ãºnico botÃ³n de inicio');
  if (await start.count() === 1 && type !== 'bot') {
    await page.evaluate(() => { window.__individualTreeStart = false; beginCountdown = () => { window.__individualTreeStart = true; }; });
    await start.click();
    result(`${type} Â· inicio`, await page.evaluate(() => window.__individualTreeStart === true), 'beginCountdown() conserva su punto de entrada');
  }
  const unique = [...new Set(visited)];
  result(`${type} Â· informe`, unique.length === visited.length, `Paneles: ${unique.join(' â†’ ')}`);
  const allPanels = ['difficulty', 'answer', 'operations', 'specific', 'advanced', 'quantities', 'multiplierRange', 'summary'];
  result(`${type} Â· informe`, true, `Paneles omitidos: ${allPanels.filter(name => !unique.includes(name)).join(', ') || 'ninguno'}`);
}

async function auditDivision(page) {
  await enterIndividual(page);
  await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="free"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="answer"]').first().click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await chooseOperations(page, ['÷']);
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  const specific = await panelControls(page);
  result('DivisiÃ³n Â· condicional', specific.tables > 0 && specific.addSub === 0 && specific.multiplierRange === 0, 'ConfiguraciÃ³n especÃ­fica de DivisiÃ³n');
  await auditTableBatchActions(page, 'DivisiÃ³n');
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  const quantities = await panelControls(page);
  result('DivisiÃ³n Â· condicional', quantities.qpt === 0 && quantities.qptTable > 0 && quantities.multiplierRange === 0, 'Cantidad por tabla sin cantidad por operaciÃ³n ni rango');
}

async function captureMentalDivisionScenario(page, mode) {
  await page.evaluate(() => {
    window.__mentalDivisionStart = null;
    beginCountdown = () => {
      const selectedDigits = mentalDividendDigits;
      const mode = mentalDivisionMode;
      const savedState = { questions, qIndex, correctAns, answered, paused, ansMode, gameMode, gameType, setupMode, isBotMode, totalC, totalW, streak, gameScore, timerIv, vfxEnabled, _examPlaythrough };
      const digitCoverage=[2,3,4,5].every(digits=>{
        mentalDividendDigits=digits;
        return OPS_DIV_TBLS.every(divisor=>{
          const batch=buildMentalDivisionQuestions(divisor,4);
          const valid=batch.every(q=>String(q._divA).length===digits&&Math.floor(q._divA/divisor)===q.answer&&(mode==='exact'?q._remainder===0:mode==='remainder'?q._remainder>0&&q._remainder<divisor:q._divisionMode===(q._remainder===0?'exact':'remainder')));
          return valid&&(mode!=='mixed'||batch.filter(q=>q._divisionMode==='exact').length===2&&batch.filter(q=>q._divisionMode==='remainder').length===2);
        });
      });
      mentalDividendDigits = selectedDigits;
      const generated = buildQ();
      const originals = { setFeedback, playCorrect, handleStreak, applyPowerOnCorrect, getMultiplier, updateScoreUI, showScorePopup, recordRes, clearInterval, setTimeout };
      try {
        setFeedback = (message, kind) => { window.__mentalFeedback = { message, kind }; };
        playCorrect = () => {}; handleStreak = () => {}; applyPowerOnCorrect = () => 1; getMultiplier = () => 1;
        updateScoreUI = () => {}; showScorePopup = () => {}; recordRes = () => questions[qIndex]; clearInterval = () => {}; setTimeout = () => 0;
        const q = mode==='mixed'?(generated.find(item=>needsRemainderForQuestion(item))||generated[0]):generated[0];
        questions = [q]; qIndex = 0; correctAns = q.answer; answered = false; paused = false;
        ansMode = 'write'; gameMode = 'solo'; gameType = 'free'; setupMode = 'solo'; isBotMode = false;
        totalC = 0; totalW = 0; streak = 0; gameScore = 0; timerIv = 0; vfxEnabled = false; _examPlaythrough = false;
        const quotientInput=document.getElementById('writeInput'),remainderInput=document.getElementById('remainderInput'),remainderField=document.getElementById('remainderAnswerField'),writeArea=document.getElementById('writeArea');
        writeArea.style.display='flex';writeArea.classList.toggle('remainder-mode',needsRemainderForQuestion(q));remainderField.hidden=!needsRemainderForQuestion(q);
        quotientInput.setAttribute('aria-label','Cociente');remainderInput.setAttribute('aria-label','Residuo');
        quotientInput.type='number';quotientInput.inputMode='numeric';quotientInput.disabled=false;quotientInput.value=String(q.answer);
        remainderInput.disabled=!needsRemainderForQuestion(q);remainderInput.value='';
        const quotientOnlyRejected = needsRemainderForQuestion(q) ? (() => {
          submitWriteStandard();
          return answered === false;
        })() : null;
        const response = formatQuestionAnswer(q);
        if(needsRemainderForQuestion(q))remainderInput.value=String(q._remainder);
        submitWriteStandard();
        window.__mentalDivisionStart = {
          questions: generated.map(item => ({
            divisor: item.table, dividend: item._divA, quotient: item.answer,
            remainder: item._remainder, response: formatQuestionAnswer(item),
            needsRemainder: needsRemainderForQuestion(item),
          })),
          accepted: totalC === 1 && totalW === 0 && window.__mentalFeedback?.kind === 'correct',
          quotientOnlyRejected, response,
          inputLayout:{quotientVisible:!document.getElementById('quotientAnswerField').hidden,remainderVisible:!remainderField.hidden,quotientLabel:document.querySelector('label[for="writeInput"]')?.textContent.trim(),remainderLabel:document.querySelector('label[for="remainderInput"]')?.textContent.trim(),quotientType:quotientInput.type,remainderType:remainderInput.type,quotientAria:quotientInput.getAttribute('aria-label'),remainderAria:remainderInput.getAttribute('aria-label')},
          divisors: [...selectedTbls], digits: mentalDividendDigits, mode: mentalDivisionMode,
          questionCountPerDivisor: qptPerTable,
          digitCoverage,
        };
      } finally { Object.assign(window, originals, savedState); }
    };
  });
  await page.evaluate(() => beginCountdown());
  const snapshot = await page.evaluate(() => window.__mentalDivisionStart);
  const questions = snapshot.questions;
  const correctRows=questions.length===snapshot.divisors.length*snapshot.questionCountPerDivisor&&questions.every(q=>{
    const remainder=q.dividend%q.divisor,width=String(q.dividend).length===snapshot.digits,quotient=q.quotient===Math.floor(q.dividend/q.divisor),divisorSelected=snapshot.divisors.includes(q.divisor);
    const validMode=mode==='exact'?remainder===0&&q.remainder===0&&!q.needsRemainder&&q.response===String(q.quotient):mode==='remainder'?remainder>0&&remainder<q.divisor&&q.remainder===remainder&&q.needsRemainder&&q.response===q.quotient+' r '+remainder:q.remainder===remainder&&q.needsRemainder===(remainder>0)&&q.response===(remainder>0?q.quotient+' r '+remainder:String(q.quotient));
    return width&&quotient&&divisorSelected&&validMode;
  });
  const mixedBalanced=mode!=='mixed'||snapshot.divisors.every(divisor=>{const rows=questions.filter(q=>q.divisor===divisor),exact=rows.filter(q=>q.remainder===0).length,remainder=rows.length-exact;return exact>0&&remainder>0&&Math.abs(exact-remainder)<=1;});
  result(`DivisiÃ³n mental Â· generador ${mode}`, snapshot.mode === mode && snapshot.digits === 4 && snapshot.digitCoverage === true && JSON.stringify(snapshot.divisors) === JSON.stringify([3, 5]) && correctRows && mixedBalanced, JSON.stringify(snapshot));
  result(`DivisiÃ³n mental Â· respuesta ${mode}`, snapshot.accepted === true && (mode === 'exact' || snapshot.quotientOnlyRejected === true), `El validador acepta la respuesta correcta${mode === 'remainder' ? ' y rechaza el cociente sin residuo' : ''}: ${snapshot.response}`);
  const fields=snapshot.inputLayout;
  result(`Campos de respuesta ${mode}`, fields.quotientVisible && fields.quotientType==='number' && (mode!=='exact' ? fields.remainderVisible&&fields.remainderType==='number'&&fields.quotientLabel==='Cociente'&&fields.remainderLabel==='Residuo'&&fields.quotientAria==='Cociente'&&fields.remainderAria==='Residuo' : !fields.remainderVisible), JSON.stringify(fields));
}

async function auditMentalDivision(page) {
  await enterIndividual(page);
  await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="free"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="answer"][data-value="options"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await chooseOperations(page, ['÷']);
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();

  const controls = await panelControls(page);
  result('Mental division controls', controls.tables === 2 && controls.dividendDigits === 4 && controls.divisionModes === 3 && controls.specificLabels.length === 3, JSON.stringify(controls));
  await page.locator('#workspaceWizardHost [data-wizard-action="tblmode"][data-value="custom"]').click();
  const pool = await page.evaluate(() => [...selectedTbls].sort((a, b) => a - b));
  result('DivisiÃ³n mental Â· divisor todos', JSON.stringify(pool) === JSON.stringify([2, 3, 4, 5, 6, 7, 8, 9]), `Pool de divisores: ${JSON.stringify(pool)}`);
  await page.locator('#workspaceWizardHost [data-wizard-action="tblClear"]').click();
  for (const divisor of [3, 5]) await page.locator(`#workspaceWizardHost [data-wizard-action="table"][data-value="${divisor}"]`).click();
  await page.locator('#workspaceWizardHost [data-wizard-action="mental-dividend-digits"][data-value="4"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="mental-div-mode"][data-value="exact"]').click();

  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click(); // advanced
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click(); // quantities
  const quantityControls = await panelControls(page);
  result('DivisiÃ³n mental Â· cantidad por divisor', quantityControls.qpt === 0 && quantityControls.qptTable > 0 && quantityControls.multiplierRange === 0, `Se configura cantidad por divisor: ${JSON.stringify(quantityControls)}`);
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click(); // quantities
  const exactSummary = (await page.locator('#workspaceWizardHost .workspace-dynamic-summary').innerText()).replace(/\s+/g, ' ').trim();
  result('DivisiÃ³n mental Â· resumen exacto', /Divisor/i.test(exactSummary) && /3.*5/.test(exactSummary) && /4/.test(exactSummary) && /Exactas/i.test(exactSummary) && /Cociente/i.test(exactSummary), exactSummary);
  const exactExample = (await page.locator('#workspaceWizardHost .workspace-question-example').innerText()).replace(/\s+/g, ' ').trim();
  result('Ejemplo de división exacta', exactExample.includes('÷') && /Respuesta correcta: \d+/.test(exactExample), exactExample);
  await captureMentalDivisionScenario(page, 'exact');

  for (let i = 0; i < 3; i += 1) await page.locator('#workspaceWizardHost [data-wizard-action="back"]').click(); // back to specific
  const restored = await page.evaluate(() => ({ divisors: [...selectedTbls].sort((a, b) => a - b), digits: mentalDividendDigits, mode: mentalDivisionMode }));
  result('DivisiÃ³n mental Â· navegaciÃ³n conserva selecciÃ³n', JSON.stringify(restored.divisors) === JSON.stringify([3, 5]) && restored.digits === 4 && restored.mode === 'exact', JSON.stringify(restored));
  await page.locator('#workspaceWizardHost [data-wizard-action="mental-div-mode"][data-value="remainder"]').click();
  const answerMode = await page.evaluate(() => ({ global: ansMode, panel: workspaceDynamicState?.answer }));
  result('DivisiÃ³n mental Â· residuo requiere escritura', answerMode.global === 'write' && answerMode.panel === 'write', JSON.stringify(answerMode));
  for (let i = 0; i < 3; i += 1) await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click(); // summary
  const remainderSummary = (await page.locator('#workspaceWizardHost .workspace-dynamic-summary').innerText()).replace(/\s+/g, ' ').trim();
  result('DivisiÃ³n mental Â· resumen con residuo', /Divisor/i.test(remainderSummary) && /3.*5/.test(remainderSummary) && /4/.test(remainderSummary) && /Con residuo/i.test(remainderSummary) && /Cociente y residuo/i.test(remainderSummary), remainderSummary);
  const remainderExample = (await page.locator('#workspaceWizardHost .workspace-question-example').innerText()).replace(/\s+/g, ' ').trim();
  result('Ejemplo de división con residuo', remainderExample.includes('÷') && /cociente y residuo: \d+ r [1-8]/i.test(remainderExample), remainderExample);
  await captureMentalDivisionScenario(page, 'remainder');

  for(let i=0;i<3;i++)await page.locator('#workspaceWizardHost [data-wizard-action="back"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="mental-div-mode"][data-value="mixed"]').click();
  const mixedConfig=await page.evaluate(()=>({mode:mentalDivisionMode,answer:ansMode,panelAnswer:workspaceDynamicState?.answer,visual:visualMode}));
  result('Mental division mixed mode forces writing',mixedConfig.mode==='mixed'&&mixedConfig.answer==='write'&&mixedConfig.panelAnswer==='write'&&mixedConfig.visual==='normal',JSON.stringify(mixedConfig));
  await page.locator('#workspaceWizardHost [data-wizard-action="mental-div-mode"][data-value="exact"]').click();
  const restoredAnswer=await page.evaluate(()=>({mode:mentalDivisionMode,answer:ansMode,panelAnswer:workspaceDynamicState?.answer}));
  result('Exact division restores the selected answer style',restoredAnswer.mode==='exact'&&restoredAnswer.answer==='options'&&restoredAnswer.panelAnswer==='options',JSON.stringify(restoredAnswer));
  await page.locator('#workspaceWizardHost [data-wizard-action="mental-div-mode"][data-value="mixed"]').click();
  for(let i=0;i<3;i++)await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  const mixedSummary=(await page.locator('#workspaceWizardHost .workspace-dynamic-summary').innerText()).replace(/\s+/g,' ').trim();
  result('Mixed division summary',/Mixtas equilibradas/i.test(mixedSummary)&&/Cociente y residuo cuando corresponde/i.test(mixedSummary),mixedSummary);
  await captureMentalDivisionScenario(page,'mixed');
}

async function auditExamplesAcrossGameModes(page) {
  for (const type of ['free','timed','lives','countdown','streak','survival','bot']) {
    await enterIndividual(page);
    await page.locator(`#workspaceWizardHost [data-wizard-action="type"][data-value="${type}"]`).click();
    for (let guard = 0; guard < 8; guard += 1) {
      const panel = await page.evaluate(() => workspaceDynamicState?.panel);
      if (panel === 'summary') break;
      if (panel === 'difficulty' || panel === 'answer') await page.locator('#workspaceWizardHost [data-wizard-action="difficulty"], #workspaceWizardHost [data-wizard-action="answer"]').first().click();
      if (panel === 'operations') await chooseOperations(page, ['÷']);
      const next = page.locator('#workspaceWizardHost [data-wizard-action="next"]');
      if (await next.count() !== 1 || await next.isDisabled()) break;
      await next.click();
    }
    const panel = await page.evaluate(() => workspaceDynamicState?.panel);
    const summary = (await page.locator('#workspaceWizardHost .workspace-dynamic-summary').innerText()).replace(/\s+/g, ' ').trim();
    const example = page.locator('#workspaceWizardHost .workspace-question-example');
    const text = (await example.count()) ? (await example.innerText()).replace(/\s+/g, ' ').trim() : '';
    result(`Ejemplo en modo ${type}`, panel === 'summary' && text.includes('÷') && /Respuesta correcta: \d+/.test(text), `panel=${panel}; ${text}`);
    if (type === 'bot') result('Divisores del Bot en el resumen', /Divisores del 1 al 12; cantidad según tu práctica/.test(summary), summary);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const responsive = await page.evaluate(() => {
    const example = document.querySelector('#workspaceWizardHost .workspace-question-example');
    const rect = example?.getBoundingClientRect();
    return { viewport: innerWidth, document: document.documentElement.scrollWidth, left: rect?.left, right: rect?.right };
  });
  result('Ejemplo adaptable a móvil', responsive.document <= responsive.viewport + 1 && responsive.left >= 0 && responsive.right <= responsive.viewport + 1, JSON.stringify(responsive));
}

async function auditNumberSenseExamples(page) {
  for (const mode of ['number-writing','number-reading']) {
    await enterIndividual(page);
    await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="free"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="answer"]').first().click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator(`#workspaceWizardHost [data-wizard-action="sense-number"][data-value="${mode}"]`).click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
    const panel = await page.evaluate(() => workspaceDynamicState?.panel);
    const text = (await page.locator('#workspaceWizardHost .workspace-question-example').innerText()).replace(/\s+/g, ' ').trim();
    const correctFormat = mode === 'number-writing' ? /Convierte a cifras:/i.test(text) && /Escribe el número con cifras: \d+/i.test(text) : /Escribe el número con palabras: [a-záéíóúñ ]+/i.test(text);
    result(`Ejemplo de ${mode}`, panel === 'summary' && text.toLocaleLowerCase('es-MX').includes('sentido numérico') && correctFormat, `panel=${panel}; ${text}`);
  }
}

async function auditNumberSenseLevelUp(page) {
  await enterIndividual(page);
  await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="levelup"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  result('Sentido numÃ©rico Â· Subir nivel', await page.locator('#workspaceWizardHost [data-wizard-action="difficulty"]').count() === 0, 'No pide dificultad de Bot');
  result('Sentido numÃ©rico Â· Subir nivel', await page.locator('#workspaceWizardHost [data-wizard-action="answer"]').count() === 0 && await page.locator('#workspaceWizardHost [data-wizard-action="operation"]').count() === 0, 'Va directamente a Escritura o Lectura');
  const sense = page.locator('#workspaceWizardHost [data-wizard-action="sense-number"]');
  result('Sentido numÃ©rico Â· Subir nivel', await sense.count() === 2 && await sense.first().isEnabled() && await sense.nth(1).isEnabled(), 'Escritura y Lectura estÃ¡n habilitadas');
  await sense.first().click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await page.waitForFunction(() => workspaceDynamicState?.panel === 'summary');
  const config = await page.evaluate(() => ({
    mode: workspaceDynamicState?.numberMode,
    gameType: workspaceDynamicState?.type,
    level: workspaceDynamicState?.numberConfig?.digits,
    count: workspaceDynamicState?.numberConfig?.count,
    digitControls: document.querySelectorAll('[data-wizard-action="number-digits"]').length,
    countControl: !!document.querySelector('#workspaceNumberCount'),
    summaryLabels: [...document.querySelectorAll('.workspace-dynamic-summary small')].map(label => label.textContent.trim()),
  }));
  result('Sentido numÃ©rico Â· Subir nivel', config.mode === 'number-writing' && config.gameType === 'levelup', `Configura modo y tipo Subir nivel: ${JSON.stringify(config)}`);
  result('Sentido numÃ©rico Â· Subir nivel', config.level === 1 && config.count === 20, `Elige nivel 1 y 20 preguntas automÃ¡ticamente: ${JSON.stringify(config)}`);
  result('Sentido numÃ©rico Â· Subir nivel', config.digitControls === 0 && !config.countControl, `No expone controles de nivel ni cantidad: ${JSON.stringify(config)}`);
  result('Sentido numÃ©rico Â· Subir nivel', config.summaryLabels.includes('Nivel seleccionado'), 'El resumen identifica el nivel automÃ¡tico');
  await page.evaluate(() => {
    window.__numberSenseLevelUpStart = null;
    beginCountdown = () => { window.__numberSenseLevelUpStart = { isBotMode, gameType, setupMode, ansMode, numberMode: workspaceDynamicState.numberMode, type:workspaceDynamicState.type, count: workspaceDynamicState.numberConfig.count, isLevelUp:isNumberSenseLevelUpGame() }; };
  });
  await page.locator('#workspaceWizardHost [data-wizard-action="start"]').click();
  await page.waitForFunction(() => !!window.__numberSenseLevelUpStart);
  const started = await page.evaluate(() => window.__numberSenseLevelUpStart);
  result('Sentido numÃ©rico Â· Subir nivel Â· inicio', started?.isBotMode === false && started?.gameType === 'free' && started?.setupMode === 'number-writing' && started?.ansMode === 'write' && started?.numberMode === 'number-writing' && started?.type === 'levelup' && started?.count === 20 && started?.isLevelUp === true, `Inicia la evaluaciÃ³n sin Bot y conserva el criterio de progreso: ${JSON.stringify(started)}`);
}

async function main() {
  const dataDir = createIsolatedDataDir();
  const testServer = await startTestServer({ waitPath: '/api/ranking/avatars', dataDir });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.baseUrl = testServer.baseUrl;
  const pageErrors = [], consoleErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !/favicon|Failed to load resource/i.test(message.text())) consoleErrors.push(message.text()); });
  try {
    await enterIndividual(page);
    const fixedPage = await page.evaluate(() => {
      const root = document.querySelector('#step1Screen');
      const shell = document.querySelector('#studentWorkspace');
      return {
        viewport: innerHeight,
        documentHeight: document.documentElement.scrollHeight,
        rootHeight: root?.clientHeight,
        rootScrollHeight: root?.scrollHeight,
        rootOverflowY: getComputedStyle(root).overflowY,
        shellHeight: shell?.clientHeight,
        mainOverflowY: getComputedStyle(shell.querySelector('.workspace-main')).overflowY,
      };
    });
    result('Escritorio fijo Â· Individual', fixedPage.documentHeight <= fixedPage.viewport + 1 && fixedPage.rootOverflowY === 'hidden' && ['hidden','auto'].includes(fixedPage.mainOverflowY), `Documento sin desplazamiento global; panel principal contenido o desplazable: ${JSON.stringify(fixedPage)}`);
    await auditLegacyNavigationGuard(page);
    const types = await page.locator('#workspaceWizardHost [data-wizard-action="type"]').evaluateAll(nodes => nodes.map(node => node.dataset.value));
    result('CatÃ¡logo de modos', types.length === 8 && types.includes('bot') && types.includes('levelup'), `Modos: ${types.join(', ')}`);
    if (process.env.MATH_ATTACK_DIVISION_ONLY !== '1') {
    for (const type of types.filter(value=>value!=='levelup')) { try { await auditMode(page, type); } catch (error) { result(`${type} Â· fatal`, false, error.message); } }
    }
    try { await auditMentalDivision(page); } catch (error) { result('Division mental fatal', false, error.message); }
    if (process.env.MATH_ATTACK_DIVISION_ONLY === '1') {
      try { await auditExamplesAcrossGameModes(page); } catch (error) { result('Ejemplos por modo · fatal', false, error.message); }
      try { await auditNumberSenseExamples(page); } catch (error) { result('Ejemplos de sentido numérico · fatal', false, error.message); }
    }
    if (process.env.MATH_ATTACK_DIVISION_ONLY !== '1') {
    try { await auditNumberSenseLevelUp(page); } catch (error) { result('Sentido numÃ©rico Â· Subir nivel Â· fatal', false, error.message); }
    }
    if (process.env.MATH_ATTACK_DIVISION_ONLY !== '1') {
    await page.evaluate(() => goStart());
    const homeState = await page.evaluate(() => {
      const shell = document.querySelector('#studentWorkspace');
      const homeNav = document.querySelector('#workspaceSidebar [data-workspace-target="home"]');
      return {
        activeScreens: Array.from(document.querySelectorAll('.screen.active')).map(screen => screen.id),
        home: shell?.classList.contains('workspace-home-active'),
        configHidden: !shell?.classList.contains('workspace-show-config'),
        wizardReset: !shell?.classList.contains('workspace-dynamic-wizard'),
        homeNavActive: homeNav?.classList.contains('active'),
        status: document.querySelector('#workspaceStatusText')?.textContent,
        freshConfig: {
          gameType,
          gameMode,
          setupMode,
          difficulty,
          ansMode,
          selectedOps: [...selectedOps],
          tblSelMode,
          qpt,
          qptPerTable,
          multMin,
          multMax,
          selectedCifras,
          addSubMode,
          visualMode,
          player2: pName2,
        }
      };
    });
    const fresh = homeState.freshConfig;
    const freshConfigOk = fresh.gameType === 'free' && fresh.gameMode === 'solo' && fresh.setupMode === 'solo' && fresh.difficulty === '' && fresh.ansMode === 'options' && JSON.stringify(fresh.selectedOps) === JSON.stringify(['Ã—']) && fresh.tblSelMode === 'all' && fresh.qpt === 3 && fresh.qptPerTable === 3 && fresh.multMin === 1 && fresh.multMax === 12 && fresh.selectedCifras === 1 && fresh.addSubMode === 'direct' && fresh.visualMode === 'normal' && fresh.player2 === '';
    result('Retorno al inicio Â· pantalla limpia', homeState.activeScreens.length === 1 && homeState.activeScreens[0] === 'step1Screen' && homeState.home && homeState.configHidden && homeState.wizardReset && homeState.homeNavActive && homeState.status === 'SesiÃ³n lista', JSON.stringify(homeState));
    result('Retorno al inicio Â· configuraciÃ³n nueva', freshConfigOk, `Valores iniciales restaurados: ${JSON.stringify(fresh)}`);
    }
    result('Errores de ejecuciÃ³n', pageErrors.length === 0, pageErrors.length ? pageErrors.join(' | ') : 'Sin pageerror');
    result('Errores de consola', consoleErrors.length === 0, consoleErrors.length ? consoleErrors.join(' | ') : 'Sin errores de consola');
  } finally { await browser.close(); await stopServer(testServer.server); removeIsolatedDataDir(dataDir); }
  const failed = findings.filter(item => !item.ok);
  console.log('\nINFORME â€” ÃRBOL DE CÃLCULO MENTAL\n');
  for (const item of findings) console.log(`[${item.ok ? 'PASS' : 'FAIL'}] ${item.section}: ${item.detail}`);
  console.log(`\nResultado: ${failed.length ? 'FALLÃ“' : 'APROBADO'} â€” ${findings.length - failed.length}/${findings.length} validaciones correctas.`);
  if (failed.length) process.exitCode = 1;
}

main().catch(error => { console.error('ERROR FATAL:', error.message || error); process.exitCode = 1; });
