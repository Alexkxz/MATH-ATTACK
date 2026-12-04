'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');

const html=fs.readFileSync(path.join(__dirname,'..','math-attack.html'),'utf8');
assert.match(html,/ansMode=\['options','write','voice'\]\.includes\(config\.answerMode\)\?config\.answerMode:'options'/);
assert.match(html,/optionsGrid.*style\.display=isOptions\?'grid':'none'/s);
assert.match(html,/writeArea\.style\.display=\(isOperationsGame\(\)\|\|problemSolve\)\?'none':\(\(isWrite\|\|isVoice\)\?'flex':'none'\)/);

(async()=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'math-attack-exam-write-ui-'));
  const port=await new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const value=server.address().port;server.close(()=>resolve(value));});});
  const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),MATH_ATTACK_DATA_PATH:dataDir,MATH_ATTACK_TESTS_PATH:path.join(dataDir,'pruebas.json')},stdio:'ignore',windowsHide:true});
  let browser;
  try{
    browser=await chromium.launch();
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    for(let index=0;index<50;index+=1){try{if((await fetch(`http://127.0.0.1:${port}/api/exam/status`)).ok)break;}catch(_){ }await new Promise(resolve=>setTimeout(resolve,100));}
    const adminHeaders={'X-Admin-Password':'admin','Content-Type':'application/json'};
    const finishedFixture=await fetch(`http://127.0.0.1:${port}/api/exams`,{method:'POST',headers:adminHeaders,body:JSON.stringify({title:'Finalizada ficticia para eliminar',status:'finished',configuration:{}})});
    assert.equal(finishedFixture.status,201,'la prueba finalizada ficticia se prepara en persistencia temporal.');
    const finishedTest=(await finishedFixture.json()).test,finishedTestId=finishedTest.testId;
    const finishFixture=await fetch(`http://127.0.0.1:${port}/api/exams/${finishedTestId}/state`,{method:'POST',headers:adminHeaders,body:JSON.stringify({action:'finish_legacy',revision:finishedTest.revision+1,reason:'fixture ficticio'})});
    assert.equal(finishFixture.status,200,'la prueba ficticia termina antes de probar la limpieza.');
    await page.goto(`http://127.0.0.1:${port}/maestro`,{waitUntil:'domcontentloaded'});
    await page.locator('input[type="text"]').first().fill('admin');
    await page.locator('input[type="password"]').first().fill('admin');
    await page.getByRole('button',{name:/entrar/i}).click();
    await page.getByRole('button',{name:'PRUEBAS'}).waitFor({state:'visible',timeout:5000});
    await page.getByRole('button',{name:'PRUEBAS'}).click();
    await page.getByText('CENTRO DE PRUEBAS',{exact:true}).waitFor({state:'visible',timeout:5000});
    const createDraftResponse=page.waitForResponse(response=>response.url().endsWith('/api/exams')&&response.request().method()==='POST');
    await page.getByRole('button',{name:/Nueva prueba/}).click();
    const createdDraft=(await (await createDraftResponse).json()).test;
    const individualMode=page.locator('[data-test-mode="individual"]');
    if(await individualMode.getAttribute('aria-pressed')==='true')await individualMode.click();
    await page.locator('[data-test-mode="problems"]').click();
    await page.locator('[data-problem-selection="selected"]').click();
    await page.locator('[data-problem-kind="complete"]').click();
    await page.locator('[data-complete-wrong-operation-behavior="skip"]').click();
    assert.equal(await page.locator('[data-complete-wrong-operation-behavior="skip"]').getAttribute('aria-pressed'),'true','El configurador permite elegir saltar el problema tras una operación incorrecta.');
    await page.locator('[data-save-draft]').click();
    await page.waitForFunction(()=>document.body.innerText.includes('Configuración y asignaciones guardadas.')||!!document.querySelector('[role="alert"]'),null,{timeout:7000});
    const saveText=await page.locator('body').innerText();
    assert(saveText.includes('Configuración y asignaciones guardadas.'),`Guardar borrador debe aceptar la opción de Completa. Pantalla: ${saveText.slice(-1200)}`);
    await page.getByRole('dialog').getByRole('button',{name:'Entendido'}).click();
    await page.getByRole('button',{name:'Historial',exact:true}).click();
    const savedDraft=page.locator('article').filter({hasText:String(createdDraft.folio)}).last();
    await savedDraft.waitFor({state:'visible',timeout:5000});
    await savedDraft.getByRole('button',{name:'Abrir',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-complete-wrong-operation-behavior="skip"]')?.getAttribute('aria-pressed')==='true',null,{timeout:7000});
    await page.getByRole('button',{name:'Historial',exact:true}).click();
    await page.locator('[data-testid="delete-finished-tests"]').click();
    const purgeConfirmation=page.getByRole('alertdialog');
    await purgeConfirmation.waitFor({state:'visible'});
    const purgeDescription=await purgeConfirmation.locator('#confirm-action-description').innerText();
    assert(/borradores/.test(purgeDescription)&&/activas/.test(purgeDescription)&&/ranking/.test(purgeDescription),'La confirmación aclara exclusiones y conservación del ranking.');
    await purgeConfirmation.getByRole('button',{name:'ELIMINAR FINALIZADAS'}).click();
    const purgeFeedback=page.getByRole('dialog');
    await purgeFeedback.waitFor({state:'visible'});
    assert((await purgeFeedback.innerText()).includes('Se eliminaron 1 prueba(s)'),'El panel informa cuántas pruebas finalizadas eliminó.');
    await purgeFeedback.getByRole('button',{name:'Entendido'}).click();
    const remainingAfterPurge=await page.evaluate(async()=>{const response=await fetch('/api/maestro/tests?includeArchived=1&limit=100',{headers:{'X-Admin-Password':sessionStorage.getItem('maestroPwd')}});return (await response.json()).tests;});
    assert(!remainingAfterPurge.some(test=>test.testId===finishedTestId),'La limpieza elimina la prueba finalizada.');
    assert(remainingAfterPurge.some(test=>test.status==='draft'),'La limpieza conserva los borradores.');
    await page.goto(`http://127.0.0.1:${port}/math-attack.html`,{waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'write-ui-test',startedAt:Date.now(),total:1,op:'mult',grade:'',answerMode:'write',tables:[2],questions:[{a:2,b:3,op:'×'}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'),null,{timeout:10000});
    assert.equal(await page.locator('#optionsGrid').evaluate(el=>getComputedStyle(el).display),'none');
    assert.notEqual(await page.locator('#writeArea').evaluate(el=>getComputedStyle(el).display),'none');
    assert.equal(await page.locator('#writeInput').isVisible(),true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'mixed-answer-mode-test',startedAt:Date.now(),total:2,op:'mixed',grade:'',answerMode:'options',modeTiming:{individual:{type:'question',questionSeconds:30},operations:{type:'question',questionSeconds:30}},questions:[{questionMode:'operations',questionId:'operation-q',a:2,b:3,op:'+',answer:5},{questionMode:'individual',questionId:'mental-q',a:4,b:2,op:'×',answer:8}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
    assert.equal(await page.locator('#optionsGrid').evaluate(el=>getComputedStyle(el).display),'none','Operaciones debe ocultar las opciones.');
    await page.evaluate(()=>{qIndex=1;loadQuestion();});
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('optionsGrid')).display==='grid');
    assert.equal(await page.locator('#opt0').isVisible(),true,'al volver a Cálculo Mental deben reaparecer las opciones.');
    assert.equal(await page.locator('#writeArea').evaluate(el=>getComputedStyle(el).display),'none','Cálculo Mental con opciones no debe mostrar el campo escrito.');
    await page.waitForTimeout(300);
    assert.doesNotMatch(await page.locator('#feedbackEl').innerText(),/tiempo agotado/i,'el temporizador debe dejar que el alumno use las opciones restauradas.');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'mixed-problem-answer-mode-test',startedAt:Date.now(),total:2,op:'mixed',grade:'',answerMode:'options',problemConfig:{kind:'operation',answerMode:'options'},modeTiming:{individual:{type:'question',questionSeconds:30},problems:{type:'question',questionSeconds:30}},questions:[{questionMode:'problems',problemKind:'operation',questionId:'problem-q',problemId:'problem-1',problem:'Una situación ficticia para elegir la operación.',a:2,b:3,op:'+',answer:5},{questionMode:'individual',questionId:'mental-q',a:4,b:2,op:'×',answer:8}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
    await page.waitForFunction(()=>!document.getElementById('gameWrap')?.classList.contains('problem-generating'),null,{timeout:5000});
    assert.equal(await page.locator('#optionsGrid').evaluate(el=>getComputedStyle(el).display),'grid','Problemas por operación debe mostrar sus opciones.');
    await page.evaluate(()=>window.handleProblemIdentification('+'));
    await page.waitForFunction(()=>document.getElementById('progressEl')?.textContent.includes('2/2'),null,{timeout:5000});
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('optionsGrid')).display==='grid');
    assert.equal(await page.locator('#opt0').isVisible(),true,'al volver de Problemas a Cálculo Mental deben reaparecer las opciones.');
    assert.equal(await page.locator('#writeArea').evaluate(el=>getComputedStyle(el).display),'none','Cálculo Mental con opciones no debe quedar en respuesta escrita tras Problemas.');
    await page.waitForTimeout(300);
    assert.doesNotMatch(await page.locator('#feedbackEl').innerText(),/tiempo agotado/i,'el temporizador sigue activo con opciones después de Problemas.');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'mixed-written-answer-mode-test',startedAt:Date.now(),total:2,op:'mixed',grade:'',answerMode:'write',modeTiming:{individual:{type:'question',questionSeconds:30},operations:{type:'question',questionSeconds:30}},questions:[{questionMode:'operations',questionId:'operation-q',a:2,b:3,op:'+',answer:5},{questionMode:'individual',questionId:'mental-q',a:4,b:2,op:'\u00d7',answer:8}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
    await page.evaluate(()=>{qIndex=1;loadQuestion();});
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('writeArea')).display==='flex');
    assert.equal(await page.locator('#writeInput').isVisible(),true,'written answer input returns after Operations.');
    assert.equal(await page.locator('#writeInput').isEnabled(),true,'written answer input is enabled after Operations.');
    assert.equal(await page.locator('#optionsGrid').evaluate(el=>getComputedStyle(el).display),'none','written mode keeps options hidden after Operations.');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'mixed-problem-written-answer-mode-test',startedAt:Date.now(),total:2,op:'mixed',grade:'',answerMode:'write',problemConfig:{kind:'operation',answerMode:'options'},modeTiming:{individual:{type:'question',questionSeconds:30},problems:{type:'question',questionSeconds:30}},questions:[{questionMode:'problems',problemKind:'operation',questionId:'problem-q',problemId:'problem-1',problem:'Synthetic story chooses an operation.',a:2,b:3,op:'+',answer:5},{questionMode:'individual',questionId:'mental-q',a:4,b:2,op:'\u00d7',answer:8}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
    await page.waitForFunction(()=>!document.getElementById('gameWrap')?.classList.contains('problem-generating'),null,{timeout:5000});
    await page.evaluate(()=>window.handleProblemIdentification('+'));
    await page.waitForFunction(()=>document.getElementById('progressEl')?.textContent.includes('2/2'),null,{timeout:5000});
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('writeArea')).display==='flex');
    assert.equal(await page.locator('#writeInput').isVisible(),true,'written answer input returns after Problems.');
    assert.equal(await page.locator('#writeInput').isEnabled(),true,'written answer input is enabled after Problems.');
    assert.equal(await page.locator('#optionsGrid').evaluate(el=>getComputedStyle(el).display),'none','written mode keeps options hidden after Problems.');
    const verifyCompleteToMental = async answerMode => {
      await page.reload({waitUntil:'domcontentloaded'});
      await page.evaluate(mode=>{
        document.getElementById('loginScreen')?.classList.remove('active');
        document.getElementById('step1Screen')?.classList.add('active');
        document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
        window.handleExamStart({testId:`complete-subtraction-to-mental-${mode}`,startedAt:Date.now(),total:5,op:'mixed',grade:'',answerMode:mode,problemConfig:{kind:'complete',answerMode:'options'},modeTiming:{individual:{type:'question',questionSeconds:30},problems:{type:'question',questionSeconds:30}},questions:[
          {questionMode:'problems',problemKind:'complete',questionId:'complete-subtraction',problemId:'complete-subtraction',problem:'Una situacion ficticia de resta.',a:9,b:4,op:'\u2212',answer:5},
          {questionMode:'individual',questionId:'mental-add',a:3,b:2,op:'+',answer:5},
          {questionMode:'individual',questionId:'mental-sub',a:9,b:4,op:'\u2212',answer:5},
          {questionMode:'individual',questionId:'mental-mult',a:3,b:4,op:'\u00d7',answer:12},
          {questionMode:'individual',questionId:'mental-div',a:12,b:3,op:'\u00f7',answer:4},
        ]});
      },answerMode);
      await page.evaluate(()=>window.applyPrueba());
      await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
      await page.waitForFunction(()=>!document.getElementById('gameWrap')?.classList.contains('problem-generating'),null,{timeout:5000});
      await page.evaluate(()=>window.handleProblemIdentification('\u2212'));
      await page.waitForFunction(()=>{const input=document.getElementById('verticalInlineInput');return !!input&&getComputedStyle(input).display!=='none';},null,{timeout:8000});
      await page.evaluate(async()=>{
        for(let stepIndex=0;stepIndex<12;stepIndex++){
          if(examQuestionMode!=='problems'||problemPhase!=='solve'||(verticalOpState&&verticalOpState.cursor>=verticalOpState.steps.length))return;
          const step=verticalOpState?.steps?.[verticalOpState.cursor];
          if(!step)throw new Error('No se encontro el paso vertical de Completa.');
          const input=document.getElementById('verticalInlineInput');
          input.value=String(step.expected);
          submitVerticalStep();
          await new Promise(resolve=>setTimeout(resolve,320));
        }
        throw new Error('Completa no avanzo a la pregunta siguiente.');
      });
      await page.waitForFunction(()=>document.getElementById('progressEl')?.textContent.startsWith('2/5'),null,{timeout:7000});
      const operations=[['+',5],['\u2212',5],['\u00d7',12],['\u00f7',4]];
      for(let index=0;index<operations.length;index++){
        const [operation,result]=operations[index];
        if(answerMode==='options'){
          await page.waitForFunction(()=>getComputedStyle(document.getElementById('optionsGrid')).display==='grid');
          assert.equal(await page.locator('#opt0').isVisible(),true,`Opciones debe verse para ${operation} despues de Completa.`);
          assert.equal(await page.locator('#writeArea').evaluate(el=>getComputedStyle(el).display),'none',`Escritura debe ocultarse para ${operation} en modo Opciones.`);
          const buttonIndex=await page.locator('#optionsGrid .opt-btn').evaluateAll((buttons,value)=>buttons.findIndex(button=>button.textContent.trim()===String(value)),result);
          assert.notEqual(buttonIndex,-1,`La respuesta ${result} debe estar entre las opciones para ${operation}.`);
          await page.locator(`#opt${buttonIndex}`).click();
        }else{
          await page.waitForFunction(()=>getComputedStyle(document.getElementById('writeArea')).display==='flex');
          assert.equal(await page.locator('#writeInput').isVisible(),true,`El campo escrito debe verse para ${operation} despues de Completa.`);
          assert.equal(await page.locator('#writeInput').isEnabled(),true,`El campo escrito debe estar habilitado para ${operation}.`);
          assert.equal(await page.locator('#optionsGrid').evaluate(el=>getComputedStyle(el).display),'none',`Opciones deben ocultarse para ${operation} en modo escrito.`);
          await page.locator('#writeInput').fill(String(result));
          await page.locator('#writeSubmit').click();
        }
        if(index<operations.length-1)await page.waitForFunction((next)=>document.getElementById('progressEl')?.textContent.startsWith(`${next}/5`),index+3,{timeout:5000});
      }
    };
    await verifyCompleteToMental('options');
    await verifyCompleteToMental('write');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'complete-wrong-operation-continues',startedAt:Date.now(),total:1,op:'mixed',grade:'',answerMode:'options',problemConfig:{kind:'complete',answerMode:'options'},modeTiming:{problems:{type:'question',questionSeconds:30}},questions:[{questionMode:'problems',problemKind:'complete',questionId:'complete-subtraction',problemId:'complete-subtraction',problem:'Synthetic subtraction story.',a:9,b:4,op:'\u2212',answer:5}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
    await page.waitForFunction(()=>!document.getElementById('gameWrap')?.classList.contains('problem-generating'),null,{timeout:5000});
    await page.evaluate(()=>window.handleProblemIdentification('+'));
    await page.waitForFunction(()=>document.getElementById('verticalInlineInput')&&problemPhase==='solve',null,{timeout:5000});
    assert.equal(await page.evaluate(()=>verticalOpState.op),'\u2212','tras elegir mal se muestra la resta correcta para resolver.');
    assert.equal(await page.evaluate(()=>problemSelectionCorrect),false,'la selección incorrecta queda registrada.');
    await page.evaluate(async()=>{
      for(let stepIndex=0;stepIndex<12;stepIndex++){
        if(qIndex>0||(verticalOpState&&verticalOpState.cursor>=verticalOpState.steps.length))return;
        const step=verticalOpState?.steps?.[verticalOpState.cursor];if(!step)throw new Error('Falta el siguiente paso vertical.');
        document.getElementById('verticalInlineInput').value=String(step.expected);submitVerticalStep();await new Promise(resolve=>setTimeout(resolve,320));
      }
      throw new Error('No terminó la resolución vertical después del error de selección.');
    });
    await page.waitForFunction(()=>document.getElementById('resultsScreen')?.classList.contains('active'),null,{timeout:7000});
    const incorrectComplete=await page.evaluate(()=>({answer:_examAnswers[0],correct:totalC,incorrect:totalW,reviews:problemReviewItems.map(({stage,response,correct})=>({stage,response,correct}))}));
    assert.deepEqual(incorrectComplete.answer.answer,{operation:'+',value:5},'el resultado conserva la operación elegida incorrectamente y la cuenta resuelta.');
    assert.equal(incorrectComplete.answer.corrected,false,'el problema se califica mal por la identificación incorrecta.');
    assert.equal(incorrectComplete.correct,0);
    assert.equal(incorrectComplete.incorrect,1,'el problema cuenta una sola vez.');
    assert(incorrectComplete.reviews.some(item=>item.stage==='operation'&&item.response==='+'&&!item.correct),'el detalle marca incorrecta la selección de operación.');
    assert(incorrectComplete.reviews.some(item=>item.stage==='solve'&&item.correct),'el detalle conserva que la resta vertical se resolvió bien.');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      document.getElementById('loginScreen')?.classList.remove('active');
      document.getElementById('step1Screen')?.classList.add('active');
      document.getElementById('step1Screen')?.querySelector('[data-mode="solo"]')?.click();
      window.handleExamStart({testId:'complete-wrong-operation-skip',startedAt:Date.now(),total:2,op:'mixed',grade:'',answerMode:'options',problemConfig:{kind:'complete',answerMode:'options',wrongOperationBehavior:'skip'},modeTiming:{problems:{type:'question',questionSeconds:30},individual:{type:'question',questionSeconds:30}},questions:[{questionMode:'problems',problemKind:'complete',questionId:'complete-skip-subtraction',problemId:'complete-skip-subtraction',problem:'Synthetic subtraction story.',a:9,b:4,op:'\u2212',answer:5},{questionMode:'individual',questionId:'after-skip-mental',a:3,b:2,op:'+',answer:5}]});
    });
    await page.evaluate(()=>window.applyPrueba());
    await page.waitForFunction(()=>document.getElementById('gameScreen')?.classList.contains('active'));
    await page.waitForFunction(()=>!document.getElementById('gameWrap')?.classList.contains('problem-generating'),null,{timeout:5000});
    await page.evaluate(()=>window.handleProblemIdentification('+'));
    await page.waitForFunction(()=>qIndex===1&&examQuestionMode==='individual',null,{timeout:5000});
    assert.equal(await page.evaluate(()=>verticalOpState),null,'Saltar no abre la operación vertical.');
    assert.equal(await page.evaluate(()=>totalW),1,'Saltar registra un único error para el problema.');
    assert.equal(await page.evaluate(()=>_examAnswers[0]?.answer?.value),null,'La selección incorrecta se conserva como respuesta final del problema omitido.');
    const skippedSummary=await page.evaluate(()=>buildProblemResultSummary());
    assert.equal(skippedSummary.incorrectCount,1,'El resumen conserva un solo problema incorrecto.');
    assert.equal(skippedSummary.items[0].solvingAttempted,false,'El resumen no dice que resolvió una operación que se saltó.');
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('optionsGrid')).display==='grid');
    assert.equal(await page.locator('#opt0').isVisible(),true,'Cálculo Mental recupera las opciones después de saltar Completa.');
    const skipChoice=await page.locator('#optionsGrid .opt-btn').evaluateAll(buttons=>buttons.findIndex(button=>button.textContent.trim()==='5'));
    assert.notEqual(skipChoice,-1,'La respuesta del modo siguiente está disponible después de saltar.');
    await page.locator(`#opt${skipChoice}`).click();
    await page.waitForFunction(()=>document.getElementById('resultsScreen')?.classList.contains('active'),null,{timeout:7000});
    assert.equal(await page.evaluate(()=>({correct:totalC,incorrect:totalW})).then(result=>result.correct),1,'El siguiente problema se puede completar después del salto.');
    assert.equal(await page.evaluate(()=>totalW),1,'El salto no duplica el error al cerrar el intento.');
    assert.deepEqual(errors,[]);
    console.log('OK UI: Operaciones/Problemas → Cálculo Mental restaura opciones o campo escrito segun la configuracion.');
  }finally{if(browser) await browser.close();child.kill('SIGINT');await new Promise(resolve=>setTimeout(resolve,150));fs.rmSync(dataDir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exit(1);});
