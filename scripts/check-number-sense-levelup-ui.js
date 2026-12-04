'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {startTestServer}=require('./server-test-utils');

async function enterIndividual(page){
  await page.goto(`${page.baseUrl}/math-attack.html`,{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>_entrarAlJuego('Prueba de Subir nivel'));
  await page.click('#workspaceSidebar .workspace-nav-item:nth-child(2)');
  await page.waitForSelector('#workspaceWizardHost [data-wizard-action="type"]');
}

async function auditMode(page,mode){
  await enterIndividual(page);
  await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="levelup"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  assert.equal(await page.locator('#workspaceWizardHost [data-wizard-action="difficulty"]').count(),0,'Subir nivel no configura una dificultad de Bot');
  assert.equal(await page.locator('#workspaceWizardHost [data-wizard-action="answer"]').count(),0,'Subir nivel no ofrece otros tipos de respuesta');
  assert.equal(await page.locator('#workspaceWizardHost [data-wizard-action="operation"]').count(),0,'Subir nivel no mezcla operaciones mentales');
  const modes=page.locator('#workspaceWizardHost [data-wizard-action="sense-number"]');
  assert.equal(await modes.count(),2,'Subir nivel ofrece Escritura y Lectura');
  assert.equal(await modes.nth(mode==='number-writing'?0:1).isEnabled(),true,'El modo numérico está habilitado en Subir nivel');
  await modes.nth(mode==='number-writing'?0:1).click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await page.waitForFunction(()=>workspaceDynamicState?.panel==='summary');
  const config=await page.evaluate(()=>({
    mode:workspaceDynamicState?.numberMode,
    type:workspaceDynamicState?.type,
    level:workspaceDynamicState?.numberConfig?.digits,
    count:workspaceDynamicState?.numberConfig?.count,
    digitControls:document.querySelectorAll('[data-wizard-action="number-digits"]').length,
    countControl:!!document.querySelector('#workspaceNumberCount'),
    summaryLabels:[...document.querySelectorAll('.workspace-dynamic-summary small')].map(label=>label.textContent.trim()),
  }));
  assert.equal(config.mode,mode);
  assert.equal(config.type,'levelup');
  assert.equal(config.level,1,'Subir nivel selecciona automáticamente el nivel más alto desbloqueado');
  assert.equal(config.count,20,'Subir nivel usa siempre 20 preguntas');
  assert.equal(config.digitControls,0,'Subir nivel no muestra selector de nivel');
  assert.equal(config.countControl,false,'Subir nivel no muestra selector de cantidad');
  assert.ok(config.summaryLabels.includes('Nivel seleccionado'),'El resumen identifica el nivel asignado automáticamente');
  await page.evaluate(()=>{
    window.__numberSenseLevelUpStart=null;
    beginCountdown=()=>{window.__numberSenseLevelUpStart={isBotMode,gameType,setupMode,ansMode,numberMode:workspaceDynamicState.numberMode,type:workspaceDynamicState.type,count:workspaceDynamicState.numberConfig.count,isLevelUp:isNumberSenseLevelUpGame()};};
  });
  await page.locator('#workspaceWizardHost [data-wizard-action="start"]').click();
  await page.waitForFunction(()=>!!window.__numberSenseLevelUpStart);
  const started=await page.evaluate(()=>window.__numberSenseLevelUpStart);
  assert.deepEqual(started,{isBotMode:false,gameType:'free',setupMode:mode,ansMode:'write',numberMode:mode,type:'levelup',count:20,isLevelUp:true});
}

async function auditFiniteNumberSenseRounds(page){
  for(const numberMode of ['number-writing','number-reading']){
    for(const gameType of ['countdown','streak','survival']){
      const state=await page.evaluate(({numberMode,gameType:roundType})=>{
        gameMode='solo';setupMode=numberMode;gameType=roundType;
        qIndex=1;questions=[{op:'N',numberSense:true,numberValue:3,prompt:'tres',answer:3}];
        window.__numberSenseEndCalls=0;showResults=()=>{window.__numberSenseEndCalls++;};
        loadQuestion();
        return {endCalls:window.__numberSenseEndCalls,totalQuestions:questions.length};
      },{numberMode,gameType});
      assert.deepEqual(state,{endCalls:1,totalQuestions:1},`${numberMode} debe terminar al llegar al límite en ${gameType}`);
    }
  }
}

async function main(){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'math-attack-number-sense-ui-'));
  const previousDataPath=process.env.MATH_ATTACK_DATA_PATH;
  process.env.MATH_ATTACK_DATA_PATH=dataDir;
  let server,browser;
  try{
    server=await startTestServer({waitPath:'/api/ranking/avatars'});
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    page.baseUrl=server.baseUrl;
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await auditMode(page,'number-writing');
    await auditMode(page,'number-reading');
    await auditFiniteNumberSenseRounds(page);
    assert.deepEqual(errors,[],'No hay excepciones JavaScript en el navegador');
    console.log('OK: flujo Subir nivel para Escritura y Lectura, mínimo 20 preguntas, modos Bot separados y evaluación disponible sin sesión.');
  }finally{
    if(browser)await browser.close();
    if(server?.server){server.server.kill('SIGINT');if(server.server.exitCode===null)await new Promise(resolve=>server.server.once('exit',resolve));}
    if(previousDataPath===undefined)delete process.env.MATH_ATTACK_DATA_PATH;else process.env.MATH_ATTACK_DATA_PATH=previousDataPath;
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
