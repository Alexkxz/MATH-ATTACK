'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {startTestServer}=require('./server-test-utils');

async function signIn(server,player){
  const response=await fetch(`${server.baseUrl}/api/student/auth`,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:player.name,pin:player.pin}),
  });
  assert.equal(response.status,200,'La cuenta de prueba debe iniciar sesión');
  const [name,value]=response.headers.get('set-cookie').split(';',1)[0].split(/=(.*)/s).slice(0,2);
  return {name,value};
}

async function startNumberSenseGame(page,mode){
  await page.goto(`${page.baseUrl}/math-attack.html`,{waitUntil:'domcontentloaded'});
  await page.evaluate(name=>_entrarAlJuego(name),'Prueba de desbloqueo');
  await page.click('#workspaceSidebar .workspace-nav-item:nth-child(2)');
  await page.locator('#workspaceWizardHost [data-wizard-action="type"][data-value="levelup"]').click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  const modeButton=page.locator(`#workspaceWizardHost [data-wizard-action="sense-number"][data-value="${mode}"]`);
  await modeButton.click();
  await page.locator('#workspaceWizardHost [data-wizard-action="next"]').click();
  await page.waitForFunction(()=>workspaceDynamicState?.panel==='summary');
  const config=await page.evaluate(()=>({
    level:workspaceDynamicState?.numberConfig?.digits,
    count:workspaceDynamicState?.numberConfig?.count,
    digitControls:document.querySelectorAll('[data-wizard-action="number-digits"]').length,
    countControl:!!document.querySelector('#workspaceNumberCount'),
    summaryLabels:[...document.querySelectorAll('.workspace-dynamic-summary small')].map(label=>label.textContent.trim()),
  }));
  assert.ok(config.level>=1&&config.level<=6,`${mode}: se selecciona un nivel desbloqueado automáticamente`);
  assert.equal(config.count,20,`${mode}: siempre usa 20 preguntas`);
  assert.equal(config.digitControls,0,`${mode}: no ofrece selector de nivel`);
  assert.equal(config.countControl,false,`${mode}: no ofrece selector de cantidad`);
  assert.ok(config.summaryLabels.includes('Nivel seleccionado'),`${mode}: identifica el nivel automático en el resumen`);
  await page.evaluate(()=>{
    runCountdown=callback=>callback();
    const nativeSetTimeout=window.setTimeout.bind(window);
    window.setTimeout=(callback,delay,...args)=>callback===loadQuestion&&delay===1300
      ?nativeSetTimeout(callback,0,...args)
      :nativeSetTimeout(callback,delay,...args);
  });
  await page.locator('#workspaceWizardHost [data-wizard-action="start"]').click();
  await page.waitForSelector('#gameScreen.active');
  await page.waitForFunction(()=>!answered&&!!questions[qIndex]?.numberSense);
  const fieldState=await page.evaluate(()=>({max:document.querySelector('#writeInput')?.getAttribute('max')||null,refreshing:!!_studentSessionRefreshTimer}));
  assert.equal(fieldState.max,mode==='number-writing'?String(Math.pow(10,config.level)-1):null,`${mode}: el campo refleja el rango del nivel`);
  assert.equal(fieldState.refreshing,true,'La sesión se renueva durante Subir nivel');
  return config;
}

async function playAssessment(page,mode,wrongCount){
  const config=await startNumberSenseGame(page,mode);
  for(let answeredQuestions=0;answeredQuestions<config.count;answeredQuestions++){
    await page.waitForFunction(()=>document.querySelector('#gameScreen')?.classList.contains('active')&&!answered&&!!questions[qIndex]?.numberSense);
    const question=await page.evaluate(()=>({index:qIndex,value:questions[qIndex].numberValue}));
    let answer=answeredQuestions<wrongCount
      ?'respuesta incorrecta'
      :mode==='number-writing'?String(question.value):await page.evaluate(value=>numberToSpanish(value),question.value);
    if(mode==='number-reading'&&answeredQuestions>=wrongCount&&answeredQuestions%2===0)answer=answer.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    await page.evaluate(value=>submitWriteStandard(value),answer);
    await page.waitForFunction(previous=>qIndex>previous||document.querySelector('#resultsScreen')?.classList.contains('active'),question.index);
  }
  await page.waitForSelector('#resultsScreen.active',{timeout:15000});
  return await page.evaluate(()=>({
    correct:totalC,wrong:totalW+totalT,level:workspaceDynamicState?.numberConfig?.digits,count:questions.length,
    outcomeTitle:document.querySelector('#resultsRecommendation h3')?.textContent||'',
    outcomeText:document.querySelector('#rRecommendationText')?.textContent||'',
    replayHidden:getComputedStyle(document.querySelector('#replayBtn')).display==='none',
    sessionRefreshStopped:!_studentSessionRefreshTimer,
  }));
}

async function main(){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'math-attack-levelup-game-'));
  const previousDataPath=process.env.MATH_ATTACK_DATA_PATH;
  process.env.MATH_ATTACK_DATA_PATH=dataDir;
  let server,browser;
  try{
    const sourcePlayer=JSON.parse(fs.readFileSync(path.join(process.cwd(),'players.json'),'utf8')).find(player=>player?.id&&player?.pin);
    assert.ok(sourcePlayer,'Se requiere una cuenta local con PIN para la prueba integrada');
    const player={...sourcePlayer,id:'31111111-1111-4111-8111-111111111111',name:'Number Sense Game Test',pin:String(sourcePlayer.pin)};
    fs.writeFileSync(path.join(dataDir,'players.json'),JSON.stringify([player],null,2));
    server=await startTestServer({waitPath:'/api/ranking/avatars'});
    const authCookie=await signIn(server,player);
    browser=await chromium.launch();
    const context=await browser.newContext({viewport:{width:1280,height:800}});
    await context.addCookies([{...authCookie,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
    const page=await context.newPage();page.baseUrl=server.baseUrl;
    const pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));

    const below=await playAssessment(page,'number-writing',2);
    assert.deepEqual(below,{correct:18,wrong:2,level:1,count:20,outcomeTitle:'Aún no subes de nivel',outcomeText:'Obtuviste 90%. Te faltaron 1 acierto para llegar al 95%.',replayHidden:true,sessionRefreshStopped:true},'Con 90% debe indicar que no subió de nivel y ocultar repetir');
    await page.setViewportSize({width:390,height:844});
    const mobileLayout=await page.evaluate(()=>{
      const card=document.querySelector('#resultsRecommendation'),title=card?.querySelector('h3'),text=document.querySelector('#rRecommendationText');
      const cardBox=card?.getBoundingClientRect(),titleBox=title?.getBoundingClientRect(),textBox=text?.getBoundingClientRect();
      return {cardWidth:cardBox?.width,viewport:innerWidth,textFits:!!text&&text.scrollWidth<=text.clientWidth+1,titleAboveText:!!titleBox&&!!textBox&&titleBox.bottom<=textBox.top+1};
    });
    assert.ok(mobileLayout.cardWidth<=mobileLayout.viewport&&mobileLayout.textFits&&mobileLayout.titleAboveText,`El aviso de resultado debe acomodarse en móvil: ${JSON.stringify(mobileLayout)}`);
    await page.setViewportSize({width:1280,height:800});
    let progress=await (await page.evaluate(async()=>fetch('/api/student/number-sense-progress').then(response=>response.json())));
    assert.equal(progress.progress['number-writing'].unlockedDigits,1,'90% debe conservar el nivel 1');

    const writingPass=await playAssessment(page,'number-writing',1);
    assert.deepEqual(writingPass,{correct:19,wrong:1,level:1,count:20,outcomeTitle:'¡Subiste al nivel 2!',outcomeText:'Obtuviste 95% y desbloqueaste el nivel 2.',replayHidden:true,sessionRefreshStopped:true},'95% debe informar del nivel desbloqueado y ocultar repetir');
    progress=await (await page.evaluate(async()=>fetch('/api/student/number-sense-progress').then(response=>response.json())));
    assert.equal(progress.progress['number-writing'].unlockedDigits,2,'95% en Escritura debe desbloquear el nivel 2');

    const writingLevelTwoPass=await playAssessment(page,'number-writing',1);
    assert.deepEqual(writingLevelTwoPass,{correct:19,wrong:1,level:2,count:20,outcomeTitle:'¡Subiste al nivel 3!',outcomeText:'Obtuviste 95% y desbloqueaste el nivel 3.',replayHidden:true,sessionRefreshStopped:true},'La siguiente evaluación debe elegir automáticamente el nivel 2 y reportar el desbloqueo del 3');
    progress=await (await page.evaluate(async()=>fetch('/api/student/number-sense-progress').then(response=>response.json())));
    assert.equal(progress.progress['number-writing'].unlockedDigits,3,'95% en el nivel 2 debe desbloquear el nivel 3');

    const readingPass=await playAssessment(page,'number-reading',1);
    assert.deepEqual(readingPass,{correct:19,wrong:1,level:1,count:20,outcomeTitle:'¡Subiste al nivel 2!',outcomeText:'Obtuviste 95% y desbloqueaste el nivel 2.',replayHidden:true,sessionRefreshStopped:true},'Lectura también debe aplicar el umbral de 95% y mostrar el desbloqueo');
    progress=await (await page.evaluate(async()=>fetch('/api/student/number-sense-progress').then(response=>response.json())));
    assert.equal(progress.progress['number-reading'].unlockedDigits,2,'95% en Lectura debe desbloquear su nivel 2');
    assert.equal(progress.progress['number-writing'].unlockedDigits,3,'El progreso de Escritura debe conservarse separado');
    assert.deepEqual(pageErrors,[],'El recorrido completo no debe producir errores JavaScript');
    console.log('OK: juego completo de Subir nivel; 90% no desbloquea, 95% desbloquea Escritura y Lectura de forma independiente.');
  }finally{
    if(browser)await browser.close();
    if(server?.server){server.server.kill('SIGINT');if(server.server.exitCode===null)await new Promise(resolve=>server.server.once('exit',resolve));}
    if(previousDataPath===undefined)delete process.env.MATH_ATTACK_DATA_PATH;else process.env.MATH_ATTACK_DATA_PATH=previousDataPath;
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
