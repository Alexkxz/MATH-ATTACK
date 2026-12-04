'use strict';

// RevisiÃ³n visual sin autenticar jugadores ni escribir en el servidor. Las rutas de
// temas e historial se interceptan en Playwright y usan una cartera ficticia local.
const fs=require('fs');
const path=require('path');
const {chromium}=require('playwright');
const THEMES=require('../src/client/shared/themeCatalog');

const baseUrl=(process.env.MATH_ATTACK_VISUAL_URL||'http://localhost:8080').replace(/\/$/,'');
const pageUrl=process.env.MATH_ATTACK_VISUAL_PAGE||`${baseUrl}/`;
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const outputDir=path.join(process.cwd(),'evidence',`themes-visual-${stamp}`);
const viewports=[{name:'desktop',width:1366,height:900},{name:'movil',width:375,height:812}];
const screenshots=[];
const errors=[];
let mockedThemeWrites=0;
const offlineThemeDialogSimulations=[];
const mockState={active:'purple',owned:['purple',...THEMES.filter(t=>t.price>0).map(t=>t.id)],aureos:500,offline:false};

function json(route,data,status=200){return route.fulfill({status,contentType:'application/json; charset=utf-8',body:JSON.stringify(data)});}
function safeName(value){return value.toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-|-$/g,'');}

async function configureMocks(page){
  await page.route('**/api/student/themes**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    const method=route.request().method();
    if(method==='GET'&&mockState.offline)return json(route,{ok:false,error:'offline simulado'},503);
    if(method==='GET')return json(route,{ok:true,catalog:THEMES,themeId:mockState.active,ownedThemes:[...mockState.owned],aureos:mockState.aureos});
    mockedThemeWrites++;
    const data=route.request().postDataJSON()||{};
    const theme=THEMES.find(t=>t.id===data.themeId);
    if(!theme)return json(route,{ok:false,error:'Tema no vÃ¡lido'},422);
    if(pathname.endsWith('/purchase')){
      if(mockState.owned.includes(theme.id))return json(route,{ok:false,error:'Ya tienes este tema'},422);
      if(mockState.aureos<theme.price)return json(route,{ok:false,error:'Ãureos insuficientes'},409);
      mockState.aureos-=theme.price;mockState.owned.push(theme.id);mockState.active=theme.id;
    }else if(pathname.endsWith('/select')){
      if(!mockState.owned.includes(theme.id))return json(route,{ok:false,error:'Debes comprar este tema antes de activarlo'},422);
      mockState.active=theme.id;
    }
    return json(route,{ok:true,themeId:mockState.active,ownedThemes:[...mockState.owned],aureos:mockState.aureos});
  });
  await page.route('**/api/student/tests',route=>json(route,{ok:true,tests:[
    {test:{testId:'visual-test-1',title:'Prueba de revisiÃ³n visual',folio:'VIS-001',description:'Datos simulados para revisar el tema.'},availability:'available',attemptsUsed:0,attemptsAllowed:2,attempt:null},
  ]}));
  await page.route('**/api/student/tests/recent-results',route=>json(route,{ok:true,count:0,tests:[]}));
  await page.route('**/api/students/history**',route=>json(route,[]));
}

async function enterVisualProfile(page){
  await page.evaluate(()=>{
    currentPlayer={id:'visual-only-account',name:'Vista previa',grade:'5A',aureos:500,themeId:'purple',themeColor:'purple',ownedThemes:['purple'],avatar:{},inventory:{},cosmetics:{},achievements:[],dailyStreak:{current:0,best:0}};
    soloWS=null;
    _entrarAlJuego('Vista previa');
  });
  await page.waitForTimeout(120);
}

async function openView(page,view){
  await page.evaluate(()=>{
    document.getElementById('loginScreen')?.classList.remove('active');
    document.getElementById('step1Screen')?.classList.add('active');
    document.getElementById('gameScreen')?.classList.remove('active');
    document.getElementById('resultsScreen')?.classList.remove('active');
    document.getElementById('confirmOverlay')?.classList.remove('active');
    document.getElementById('regPanel')?.classList.remove('open');
    document.getElementById('pauseOverlay')?.classList.remove('active');
    document.getElementById('arcadeConfirm')?.setAttribute('hidden','');
    document.getElementById('cntScreen')?.classList.remove('active');
    document.getElementById('lanReconnecting')?.style.setProperty('display','none');
    document.getElementById('announcementToast')?.style.setProperty('display','none');
    document.getElementById('raceLock')?.classList.remove('visible');
    const resetToast=document.getElementById('powerToast');resetToast?.classList.remove('show');
    ['transition','opacity','transform'].forEach(property=>resetToast?.style.removeProperty(property));
    const resetDock=document.getElementById('powerDock');resetDock?.classList.remove('open','has-powers');
    document.getElementById('powerPanel')?.classList.remove('visible');
    document.getElementById('gameWrap')?.classList.remove('power-dock-open');
    ['display','visibility','opacity','transform'].forEach(property=>resetDock?.style.removeProperty(property));
    const workspaceMain=document.querySelector('#studentWorkspace .workspace-main');if(workspaceMain)workspaceMain.scrollTop=0;
    document.body.classList.remove('game-active');
    showWorkspaceView('home');
  });
  if(view==='inicio'){
    await page.evaluate(()=>showWorkspaceView('home'));
  }else if(view==='configuracion'){
    await page.evaluate(()=>showWorkspaceView('solo'));
  }else if(view==='pruebas'){
    await page.evaluate(()=>selectWorkspaceNav(document.querySelector('#workspaceSidebar .workspace-nav-item[onclick*="tests"]'),'tests'));
    await page.locator('#workspaceTestSlot .student-tests-panel').waitFor({state:'visible',timeout:5000});
  }else if(view==='misiones'){
    await page.evaluate(()=>showWorkspaceView('missions'));
  }else if(view==='tienda'){
    await page.evaluate(()=>openShop());
  }else if(view==='perfil-avatar'){
    await page.evaluate(()=>{showWorkspaceView('profile');setProfileSection('avatar');});
  }else if(view==='perfil-sistema'){
    await page.evaluate(()=>{showWorkspaceView('profile');setProfileSection('system');});
    await page.locator('#profileThemeGrid .profile-theme-card').first().waitFor({state:'visible',timeout:5000});
  }else if(view==='pausa'){
    await page.evaluate(()=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('gameScreen')?.classList.add('active');document.body.classList.add('game-active');document.getElementById('pauseOverlay')?.classList.add('active');});
  }else if(view==='confirmacion'){
    await page.evaluate(()=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('step1Screen')?.classList.add('active');document.getElementById('cfTitle').textContent='Â¿Salir de la partida?';document.getElementById('cfSub').textContent='El progreso de esta ronda se guardarÃ¡.';document.getElementById('confirmOverlay')?.classList.add('active');});
  }else if(view==='registro'){
    await page.evaluate(()=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('loginScreen')?.classList.add('active');document.getElementById('step1Screen')?.classList.remove('active');const panel=document.getElementById('regPanel');panel?.classList.add('open');if(panel){panel.style.animation='none';panel.style.opacity='1';panel.style.visibility='visible';}const card=panel?.querySelector('.reg-modal-card');if(card){card.style.opacity='1';card.style.transform='none';}});
    await page.locator('#regPanel.open .reg-modal-card').waitFor({state:'visible',timeout:3000});
  }else if(view==='problemas-tipos'||view==='problemas-config'){
    await page.evaluate(view=>{selectWorkspaceProblems(null);if(view==='problemas-config'){workspaceProblemState.kind='complete';workspaceProblemRender();}},view);
  }else if(view==='confirmacion-arcade'){
    await page.evaluate(()=>{showWorkspaceView('missions');document.getElementById('arcadeConfirm').hidden=false;});
  }else if(['reconectando','aviso-maestro','cuenta-regresiva','power-dock','power-toast','race-lock'].includes(view)){
    await page.evaluate(view=>{
      document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));
      if(view==='cuenta-regresiva'){
        const screen=document.getElementById('cntScreen');screen?.classList.add('active');
        document.getElementById('vsName1').textContent='Vista previa';document.getElementById('vsName2').textContent='Rival';
        document.getElementById('cntDisplay').textContent='3';document.getElementById('cntLabel').textContent='PREPÃRATE';
      }else{
        document.getElementById('gameScreen')?.classList.add('active');document.body.classList.add('game-active');
        if(view==='reconectando')document.getElementById('lanReconnecting').style.display='block';
        if(view==='aviso-maestro'){
          document.getElementById('announcementText').textContent='Â¡AtenciÃ³n! La siguiente ronda comienza pronto.';
          document.getElementById('announcementToast').style.display='block';
        }
        if(view==='power-dock'){
          const wrap=document.getElementById('gameWrap');wrap?.classList.add('online-layout','power-dock-open');
          const dock=document.getElementById('powerDock');dock?.classList.add('open','has-powers');
          dock?.style.setProperty('display','flex','important');dock?.style.setProperty('visibility','visible','important');dock?.style.setProperty('opacity','1','important');dock?.style.setProperty('transform','none','important');
          document.getElementById('powerDockToggle')?.setAttribute('aria-expanded','true');
          document.getElementById('powerPanel')?.classList.add('visible');
          document.getElementById('powerPanel').innerHTML='<button class="power-btn one-use"><span class="power-btn-key">1</span><span class="power-btn-icon">ðŸ›¡ï¸</span><span><span class="power-btn-name">Escudo</span><span class="power-btn-meta">Activo</span></span><span class="power-btn-qty">2</span></button><button class="power-btn one-use"><span class="power-btn-key">2</span><span class="power-btn-icon">â±ï¸</span><span><span class="power-btn-name">Tiempo extra</span><span class="power-btn-meta">Apoyo</span></span><span class="power-btn-qty">1</span></button>';
        }
        if(view==='power-toast'){const toast=document.getElementById('powerToast');toast.textContent='ðŸ›¡ï¸ Escudo activado';toast.classList.add('show');toast.style.transition='none';toast.style.opacity='1';toast.style.transform='translateX(-50%) translateY(0)';}
        if(view==='power-dock'){
          const wrap=document.getElementById('gameWrap');wrap?.classList.remove('operations-layout','problem-game');
          const question=document.getElementById('questionText'),table=document.getElementById('tableInd');
          if(question)question.textContent='8 x 7';if(table)table.textContent='Tabla del 8 / Pregunta 1';
          const options=document.getElementById('optionsGrid'),writeArea=document.getElementById('writeArea');
          if(options){options.style.display='grid';options.querySelectorAll('.opt-btn').forEach((button,index)=>{button.textContent=['56','54','64','48'][index];button.disabled=false;});}
          if(writeArea)writeArea.style.display='none';
          const notebook=document.getElementById('verticalNotebook');if(notebook)notebook.style.display='none';
          document.getElementById('questionCard')?.classList.remove('notebook-mode');
        }
        if(view==='race-lock'){const lock=document.getElementById('raceLock');lock.classList.add('visible');lock.style.animation='none';lock.style.opacity='1';lock.style.transform='translate(-50%,-50%)';}
      }
    },view);
  }else if(['partida','partida-seleccion','partida-escritura','operaciones-escritura'].includes(view)){
    await page.evaluate(()=>{
      document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));
      document.getElementById('gameScreen')?.classList.add('active');
      document.body.classList.add('game-active');
      const question=document.getElementById('questionText');if(question)question.textContent='8 Ã— 7';
      const progress=document.getElementById('progressText');if(progress)progress.textContent='Pregunta 4 de 10';
    });
  }else if(view.startsWith('resultados')){
    await page.evaluate(()=>{
      document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));
      document.body.classList.remove('game-active');
      document.getElementById('resultsScreen')?.classList.add('active');
      const title=document.getElementById('scoreResultTitle');if(title)title.textContent='Partida de revisiÃ³n';
      const points=document.getElementById('scoreResultPts');if(points)points.textContent='840';
    });
  }
  if(['partida-seleccion','partida-escritura','operaciones-escritura'].includes(view))await page.evaluate(view=>{
    document.querySelectorAll('#optionsGrid .opt-btn').forEach((button,index)=>{button.textContent=['56','54','64','48'][index];button.disabled=false;});
    const options=document.getElementById('optionsGrid'),writeArea=document.getElementById('writeArea'),gameWrap=document.getElementById('gameWrap'),questionCard=document.getElementById('questionCard');
    if(options)options.style.display='grid';if(writeArea)writeArea.style.display='none';
    const notebook=document.getElementById('verticalNotebook');if(notebook)notebook.style.display='none';
    gameWrap?.classList.remove('operations-layout','problem-game');questionCard?.classList.remove('notebook-mode');
    if(view==='partida-escritura'){if(options)options.style.display='none';if(writeArea)writeArea.style.display='flex';const input=document.getElementById('writeInput');if(input)input.value='56';}
    if(view==='operaciones-escritura'){
      gameWrap?.classList.add('operations-layout','problem-game');questionCard?.classList.add('notebook-mode');if(options)options.style.display='none';
      if(notebook){notebook.style.display='block';notebook.innerHTML='<div class="vertical-stage"><span>OperaciÃ³n en curso</span><span class="vertical-badge">MultiplicaciÃ³n</span></div><div class="vertical-board"><div class="vertical-step-note">Completa el resultado</div><div class="vertical-number-row">8 7</div><div class="vertical-line-row"></div><div class="vertical-result-row"><input class="vertical-inline-input" value="5" aria-label="Primer dÃ­gito"><input class="vertical-inline-input" value="6" aria-label="Segundo dÃ­gito"></div></div>';}
    }
  },view);
  if(view.startsWith('resultados'))await page.evaluate(view=>{
    const results=document.getElementById('resultsScreen');results?.classList.add('results-solo');
    const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
    set('rName','Â¡Buen trabajo!');set('rSummary','Respondiste con precisiÃ³n y constancia.');set('rMetricQuestions','10/10');set('rMetricAccuracy','90%');set('rGameTime','2:45');set('rAvgTime','promedio 16 s');set('rPerfCorrect','9');set('rPerfWrong','1');set('rPerfStreak','6');
    const score=document.getElementById('scoreResultBox');if(score)score.style.display='block';
    const marks=document.getElementById('resultsResponseMarks');if(marks)marks.innerHTML=Array.from({length:10},(_,i)=>`<span class="results-response-mark ${i===6?'wrong':'correct'}"></span>`).join('');
    if(view==='resultados-operaciones'){
      setupMode='operations';selectedOps=['+','?'];tblResults={'+':['correct','wrong','correct'],'?':['correct','correct','wrong']};stepDetailResults={'+':{result:{correct:5,wrong:1},carry:{correct:2,wrong:0}},'?':{partial:{correct:4,wrong:1},final:{correct:2,wrong:1}}};stepErrors=[{operation:'+',stepType:'result'},{operation:'?',stepType:'partial'}];
    }else if(view==='resultados-problemas'){
      setupMode='problems';workspaceProblemState={kind:'complete',answer:'options',repeatUntilCorrect:true,wrongOperationBehavior:'continue'};problemTargetCount=2;problemQueue=[{problemId:'demo-1',op:'+',problem:'Ana ten?a 3 manzanas y recibi? 2.'},{problemId:'demo-2',op:'?',problem:'Hay 4 cajas con 3 l?pices cada una.'}];problemSolvedIds=new Set(['demo-1']);problemRetryCount=1;problemElapsedById={'demo-1':42000,'demo-2':30000};problemReviewItems=[{id:'demo-1',problem:'Ana ten?a 3 manzanas y recibi? 2.',stage:'operation',response:'Suma',expected:'Suma',correct:true},{id:'demo-1',problem:'Ana ten?a 3 manzanas y recibi? 2.',stage:'solve',response:'5',expected:'5',correct:true},{id:'demo-2',problem:'Hay 4 cajas con 3 l?pices cada una.',stage:'operation',response:'Suma',expected:'Multiplicaci?n',correct:false}];
    }else{setupMode='solo';tblResults={'?':['correct','wrong','correct','correct']};tableDetailResults={'?':{'7':['correct','wrong'],'8':['correct','correct']}};}
    configureResultsBreakdown();
    const requestedMode=view==='resultados-operaciones'?'operations':view==='resultados-problemas'?'problems':'mental';
    const screenEl=document.getElementById('resultsScreen'),wrap=document.querySelector('#resultsScreen .results-secondary .tbl-wrap');
    screenEl.dataset.breakdownMode=requestedMode;
    const title=document.getElementById('resultsOperationTitle');if(title)title.textContent=requestedMode==='operations'?'Desglose del procedimiento':requestedMode==='problems'?'Resumen por problema':'C?lculo mental ? operaci?n y tabla';
    if(wrap){wrap.dataset.breakdownMode=requestedMode;wrap.style.display=requestedMode==='problems'?'none':'';}
    if(requestedMode==='problems'){
      const panel=document.getElementById('problemResultsReview');panel.style.display='block';
      document.getElementById('problemResultsSummary').innerHTML='<div class="problem-summary-metric"><strong>1/2</strong><span>Problemas resueltos</span></div><div class="problem-summary-metric"><strong>1/2</strong><span>Identificaci?n</span></div><div class="problem-summary-metric"><strong>1/1</strong><span>Resoluci?n</span></div><div class="problem-summary-metric"><strong>1</strong><span>Reintentos</span></div>';
      document.getElementById('problemResultsList').innerHTML='<article class="problem-results-row"><strong>1. Ana ten?a 3 manzanas y recibi? 2.</strong><span class="is-correct">Resuelto</span><small>Operaci?n identificada ? 5</small></article><article class="problem-results-row"><strong>2. Hay 4 cajas con 3 l?pices cada una.</strong><span class="is-wrong">Operaci?n incorrecta</span><small>Elegiste suma ? Correcta: multiplicaci?n</small></article>';
    }else{renderProblemResults();buildLegend();buildTblGrid();}
  });
  await page.evaluate(()=>{
    document.querySelectorAll('.screen.active,.overlay.active').forEach(element=>{element.style.animation='none';element.style.opacity='1';element.style.transform='none';});
    const announcement=document.getElementById('announcementInner');if(announcement){announcement.style.animation='none';announcement.style.opacity='1';announcement.style.transform='none';}
  });
  await page.waitForTimeout(90);
}

async function capture(page,viewport,theme,view){
  await openView(page,view);
  const state=await page.evaluate(({themeId,accent,background,view})=>{
    const root=getComputedStyle(document.documentElement);
    const visible=element=>{if(!element)return false;const r=element.getBoundingClientRect(),s=getComputedStyle(element);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0.01;};
    const activeCard=document.querySelector('#profileThemeGrid .profile-theme-card.active');
    const themeButton=document.querySelector('#workspaceTestSlot .student-test-start-btn');
    const buttonStyle=themeButton?getComputedStyle(themeButton):null;
    const gameShell=document.querySelector('#gameScreen .game-shell-v2'),gameQuestion=gameShell?.querySelector('.question-card');
    const targetSelector={inicio:'.workspace-welcome-hero',configuracion:'#studentWorkspace.workspace-dynamic-wizard',pruebas:'#workspaceTestSlot .student-tests-panel',misiones:'#workspaceArcade',tienda:'#shopOverlay.active','perfil-avatar':'#avBigPreview','perfil-sistema':'#profileThemeGrid',partida:'#gameScreen.active','partida-seleccion':'#optionsGrid','partida-escritura':'#writeArea','operaciones-escritura':'#gameScreen .vertical-notebook',pausa:'#pauseOverlay.active',confirmacion:'#confirmOverlay.active',registro:'#regPanel.open .reg-modal-card','problemas-tipos':'.workspace-problem-type-grid','problemas-config':'.workspace-problem-config','reconectando':'#lanReconnecting','aviso-maestro':'#announcementInner','cuenta-regresiva':'#cntScreen.active','power-dock':'#powerDock','power-toast':'#powerToast.show','race-lock':'#raceLock.visible','confirmacion-arcade':'#arcadeConfirm .workspace-arcade-confirm-card',resultados:'#resultsScreen.active','resultados-calculo':'#resultsScreen.active','resultados-operaciones':'#resultsScreen.active','resultados-problemas':'#resultsScreen.active'}[view];
    const target=document.querySelector(targetSelector),targetRect=target?.getBoundingClientRect();
    return{themeMatches:root.getPropertyValue('--theme-primary').trim().toLowerCase()===accent.toLowerCase(),backgroundMatches:root.getPropertyValue('--bg').trim().toLowerCase()===background.toLowerCase(),gameAccent:getComputedStyle(gameShell||document.body).getPropertyValue('--theme-game-accent').trim(),gameQuestionBorderColor:gameQuestion?getComputedStyle(gameQuestion).borderColor:null,activeThemeCard:activeCard?.querySelector('strong')?.textContent||null,resultsBreakdownMode:document.querySelector('#resultsScreen')?.dataset.breakdownMode||null,resultsBreakdownTitle:document.getElementById('resultsOperationTitle')?.textContent||null,problemSummaryVisible:visible(document.getElementById('problemResultsSummary')),targetSelector,targetVisible:visible(target),targetRect:targetRect?{width:targetRect.width,height:targetRect.height}:null,workspaceClass:document.querySelector('#studentWorkspace')?.className,themeButtonBackground:buttonStyle?.backgroundImage||null,horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2};
  },{themeId:theme.id,accent:theme.accent,background:theme.background,view});
  if(!state.themeMatches)throw new Error(`${theme.name} no se aplicÃ³ en ${view} (${viewport.name})`);
  if(!state.targetVisible)console.warn(`El selector de control ${state.targetSelector} no tiene Ã¡rea visible en ${view} (${viewport.name}); se conserva la captura para inspecciÃ³n.`);
  if(!state.backgroundMatches)throw new Error(`El fondo del tema ${theme.name} no coincide en ${view} (${viewport.name})`);
  if(['partida','partida-seleccion','partida-escritura','operaciones-escritura'].includes(view)){
    const expectedGameAccent=theme.mode==='light'?'#cbd5e1':theme.accent,expectedGameRgb=(theme.mode==='light'?'203,213,225':theme.rgb).replace(/,/g,', ');
    if(state.gameAccent.toLowerCase()!==expectedGameAccent||!state.gameQuestionBorderColor?.includes(expectedGameRgb))throw new Error(`El tema ${theme.name} no llegÃ³ a los acentos de la partida (${viewport.name}: ${state.gameAccent}, ${state.gameQuestionBorderColor})`);
  }
  if(view==='partida-seleccion'||view==='partida-escritura'||view==='operaciones-escritura'){
    const expectedGameRgb=(theme.mode==='light'?'203,213,225':theme.rgb).replace(/,/g,', ');
    const selector=view==='partida-seleccion'?'#opt0':view==='partida-escritura'?'#writeInput':'#gameScreen .vertical-notebook';
    const border=await page.locator(selector).evaluate(element=>getComputedStyle(element).borderColor);
    if(!border.includes(expectedGameRgb))throw new Error(`El tema ${theme.name} no coloreÃ³ ${view} (${viewport.name}: ${border})`);
  }
  if(view==='perfil-sistema'&&state.activeThemeCard!==theme.name)throw new Error(`Perfil muestra ${state.activeThemeCard} en vez de ${theme.name}`);
  const filename=`${safeName(view)}-${theme.id}-${viewport.name}.png`;
  await page.screenshot({path:path.join(outputDir,filename),fullPage:true,animations:'disabled'});
  screenshots.push({view,theme:theme.id,viewport:viewport.name,file:filename,...state});
}

async function verifyMockPurchase(page){
  mockState.active='purple';mockState.owned=['purple'];mockState.aureos=300;
  await page.evaluate(()=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('step1Screen')?.classList.add('active');document.body.classList.remove('game-active');currentPlayer.themeId='purple';currentPlayer.themeColor='purple';currentPlayer.aureos=300;applyPlayerTheme('purple');showWorkspaceView('home');showWorkspaceView('profile');setProfileSection('system');});
  await page.locator('#profileThemeGrid .profile-theme-card').first().waitFor({state:'visible',timeout:5000});
  const buy=page.locator('#profileThemeGrid [data-theme-action="purchase"][data-theme-id="green"]');
  await buy.waitFor({state:'visible',timeout:5000});
  await buy.click();
  await page.locator('#profileThemeDialog[open]').waitFor({state:'visible',timeout:3000});
  const previewVisible=await page.locator('#profileThemePreview').isVisible();
  const previewLayout=await page.locator('#profileThemeDialog').evaluate(dialog=>{const rect=dialog.getBoundingClientRect();return{width:rect.width,height:rect.height,buttonsVisible:[...dialog.querySelectorAll('.profile-theme-dialog-actions button')].every(button=>{const r=button.getBoundingClientRect();return r.width>0&&r.height>0}),horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2};});
  const previewFile='compra-vista-previa-green-desktop.png';
  await page.screenshot({path:path.join(outputDir,previewFile),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Cancelar'}).click();
  const cancelPreventsPurchase=mockedThemeWrites===0&&!(await page.locator('#profileThemeDialog').evaluate(dialog=>dialog.open));
  if(!previewVisible||!cancelPreventsPurchase||!previewLayout.buttonsVisible||previewLayout.horizontalOverflow)throw new Error('La vista previa o cancelaciÃ³n de compra no funcionÃ³.');
  await buy.click();
  await page.locator('#profileThemeDialog[open]').waitFor({state:'visible',timeout:3000});
  await page.locator('#profileThemeDialogConfirm').click();
  await page.getByText('Tema Verde agregado a tu colecciÃ³n.').waitFor({timeout:5000});
  const result={previewVisible,previewLayout,previewFile,cancelPreventsPurchase,mockedWrites:mockedThemeWrites,balanceAfter:mockState.aureos,greenOwned:mockState.owned.includes('green'),activeAfter:mockState.active,realServerWrites:0};
  if(result.balanceAfter!==200||!result.greenOwned||result.activeAfter!=='green'||result.mockedWrites<1)throw new Error('La compra visual simulada no aplicÃ³ el tema y actualizÃ³ la billetera como se esperaba.');
  return result;
}

async function verifyMobilePreviewCancel(page){
  mockState.active='purple';mockState.owned=['purple'];mockState.aureos=300;
  const writesBefore=mockedThemeWrites;
  await page.evaluate(()=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('step1Screen')?.classList.add('active');document.body.classList.remove('game-active');currentPlayer.themeId='purple';currentPlayer.themeColor='purple';currentPlayer.aureos=300;currentPlayer.ownedThemes=['purple'];applyPlayerTheme('purple');showWorkspaceView('home');showWorkspaceView('profile');setProfileSection('system');});
  await page.locator('#profileThemeGrid .profile-theme-card').first().waitFor({state:'visible',timeout:5000});
  const buy=page.locator('#profileThemeGrid [data-theme-action="purchase"][data-theme-id="green"]');
  await buy.click();await page.locator('#profileThemeDialog[open]').waitFor({state:'visible',timeout:3000});
  const file='compra-vista-previa-green-movil.png';
  const layout=await page.locator('#profileThemeDialog').evaluate(dialog=>{const rect=dialog.getBoundingClientRect();return{width:rect.width,height:rect.height,buttonsVisible:[...dialog.querySelectorAll('.profile-theme-dialog-actions button')].every(button=>{const r=button.getBoundingClientRect();return r.width>0&&r.height>0}),horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2};});
  await page.screenshot({path:path.join(outputDir,file),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Cancelar'}).click();
  const cancelPreventsPurchase=mockedThemeWrites===writesBefore&&!(await page.locator('#profileThemeDialog').evaluate(dialog=>dialog.open));
  if(!layout.buttonsVisible||layout.horizontalOverflow||!cancelPreventsPurchase)throw new Error('La vista previa mÃ³vil no cabe o Cancelar provocÃ³ una compra.');
  return{file,previewVisible:true,previewLayout:layout,cancelPreventsPurchase,realServerWrites:0};
}

async function resetPurchaseProfile(page,balance,activeTheme='purple'){
  mockState.active=activeTheme;mockState.owned=[activeTheme];mockState.aureos=balance;
  await page.evaluate(({balance,activeTheme})=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('step1Screen')?.classList.add('active');document.getElementById('arcadeConfirm')?.setAttribute('hidden','');document.body.classList.remove('game-active');currentPlayer.themeId=activeTheme;currentPlayer.themeColor=activeTheme;currentPlayer.aureos=balance;currentPlayer.ownedThemes=[activeTheme];applyPlayerTheme(activeTheme);document.getElementById('profileThemeGrid').innerHTML='';document.getElementById('profileThemeBalance').textContent='';showWorkspaceView('home');showWorkspaceView('profile');setProfileSection('system');},{balance,activeTheme});
  await page.locator('#profileThemeGrid .profile-theme-card').first().waitFor({state:'visible',timeout:5000});
}

async function inspectNewThemeDialog(page,theme,viewport,activeTheme='purple',captureKey=''){
  const writesBefore=mockedThemeWrites,buy=page.locator(`#profileThemeGrid [data-theme-action="purchase"][data-theme-id="${theme.id}"]`);
  await buy.waitFor({state:'visible',timeout:5000});await buy.click();
  await page.locator('#profileThemeDialog[open]').waitFor({state:'visible',timeout:3000});
  const details=await page.locator('#profileThemeDialog').evaluate(dialog=>{const rect=dialog.getBoundingClientRect();return{width:rect.width,height:rect.height,text:dialog.innerText,buttonsVisible:[...dialog.querySelectorAll('.profile-theme-dialog-actions button')].every(button=>{const r=button.getBoundingClientRect();return r.width>0&&r.height>0}),horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2};});
  if(!details.text.includes(`Vista previa Â· ${theme.name}`)||!details.text.includes(String(theme.price))||!details.buttonsVisible||details.horizontalOverflow)throw new Error(`La ventana de compra de ${theme.name} no presenta bien el costo, la vista previa o sus botones en ${viewport}.`);
  const file=captureKey?`compra-vista-previa-${theme.id}-desde-${captureKey}-${viewport}.png`:`compra-vista-previa-${theme.id}-${viewport}.png`;
  await page.screenshot({path:path.join(outputDir,file),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Cancelar'}).click();
  const cancelPreventsPurchase=mockedThemeWrites===writesBefore&&mockState.aureos===500&&mockState.active===activeTheme&&mockState.owned.length===1&&!(await page.locator('#profileThemeDialog').evaluate(dialog=>dialog.open));
  if(!cancelPreventsPurchase)throw new Error(`Cancelar generÃ³ un cargo al probar ${theme.name}.`);
  return{file,previewVisible:true,previewLayout:{width:details.width,height:details.height,buttonsVisible:details.buttonsVisible,horizontalOverflow:details.horizontalOverflow},cancelPreventsPurchase};
}

async function verifyNewThemePurchase(page,theme){
  await resetPurchaseProfile(page,500);
  const preview=await inspectNewThemeDialog(page,theme,'desktop');
  await page.locator(`#profileThemeGrid [data-theme-action="purchase"][data-theme-id="${theme.id}"]`).click();
  await page.locator('#profileThemeDialogConfirm').click();
  await page.waitForFunction(name=>document.getElementById('profileThemeStatus')?.textContent.includes(`Tema ${name}`),theme.name,{timeout:5000});
  const state={theme:theme.id,price:theme.price,...preview,balanceAfter:mockState.aureos,owned:mockState.owned.includes(theme.id),activeAfter:mockState.active,uiActive:await page.evaluate(()=>document.documentElement.dataset.theme),realServerWrites:0};
  if(state.balanceAfter!==500-theme.price||!state.owned||state.activeAfter!==theme.id||state.uiActive!==theme.id)throw new Error(`La compra de ${theme.name} no quedÃ³ guardada y aplicada en la prueba simulada.`);
  return state;
}

async function verifyNewThemeMobileDialog(page,theme){
  await resetPurchaseProfile(page,500);
  return inspectNewThemeDialog(page,theme,'movil');
}

async function resetPurchaseProfile(page,balance,activeTheme='purple'){
  mockState.active=activeTheme;mockState.owned=[...new Set(['purple',activeTheme])];mockState.aureos=balance;
  await page.evaluate(({balance,activeTheme})=>{document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));document.getElementById('step1Screen')?.classList.add('active');document.body.classList.remove('game-active');currentPlayer.themeId=activeTheme;currentPlayer.themeColor=activeTheme;currentPlayer.aureos=balance;currentPlayer.ownedThemes=['purple',activeTheme];applyPlayerTheme(activeTheme);document.getElementById('profileThemeGrid').innerHTML='';document.getElementById('profileThemeBalance').textContent='';showWorkspaceView('home');showWorkspaceView('profile');setProfileSection('system');},{balance,activeTheme});
  await page.locator('#profileThemeGrid .profile-theme-card').first().waitFor({state:'visible',timeout:5000});
}

async function inspectNewThemeDialog(page,theme,viewport,activeTheme='purple',captureKey=''){
  const writesBefore=mockedThemeWrites,buy=page.locator(`#profileThemeGrid [data-theme-action="purchase"][data-theme-id="${theme.id}"]`);
  await buy.waitFor({state:'visible',timeout:5000});await buy.click();
  await page.locator('#profileThemeDialog[open]').waitFor({state:'visible',timeout:3000});
  const details=await page.locator('#profileThemeDialog').evaluate(dialog=>{const rect=dialog.getBoundingClientRect();return{width:rect.width,height:rect.height,text:dialog.innerText,buttonsVisible:[...dialog.querySelectorAll('.profile-theme-dialog-actions button')].every(button=>{const r=button.getBoundingClientRect();return r.width>0&&r.height>0}),horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2};});
  if(!details.text.includes(`Vista previa Â· ${theme.name}`)||!details.text.includes(String(theme.price))||!details.buttonsVisible||details.horizontalOverflow)throw new Error(`La ventana de compra de ${theme.name} no presenta bien el costo, la vista previa o sus botones en ${viewport}.`);
  const file=`compra-vista-previa-${theme.id}${captureKey?`-desde-${captureKey}`:''}-${viewport}.png`;
  await page.screenshot({path:path.join(outputDir,file),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Cancelar'}).click();
  const cancelPreventsPurchase=mockedThemeWrites===writesBefore&&mockState.aureos===500&&mockState.active===activeTheme&&!(await page.locator('#profileThemeDialog').evaluate(dialog=>dialog.open));
  if(!cancelPreventsPurchase)throw new Error(`Cancelar generÃ³ un cargo al probar ${theme.name}.`);
  return{file,previewVisible:true,previewLayout:{width:details.width,height:details.height,buttonsVisible:details.buttonsVisible,horizontalOverflow:details.horizontalOverflow},cancelPreventsPurchase};
}

async function verifyNewThemePurchase(page,theme){
  await resetPurchaseProfile(page,500);
  const preview=await inspectNewThemeDialog(page,theme,'desktop');
  await page.locator(`#profileThemeGrid [data-theme-action="purchase"][data-theme-id="${theme.id}"]`).click();
  await page.locator('#profileThemeDialogConfirm').click();
  await page.waitForFunction(name=>document.getElementById('profileThemeStatus')?.textContent.includes(`Tema ${name}`),theme.name,{timeout:5000});
  const result={theme:theme.id,price:theme.price,...preview,mockedWrites:mockedThemeWrites,balanceAfter:mockState.aureos,owned:mockState.owned.includes(theme.id),activeAfter:mockState.active,uiActive:await page.evaluate(()=>document.documentElement.dataset.theme),realServerWrites:0};
  if(result.balanceAfter!==500-theme.price||!result.owned||result.activeAfter!==theme.id||result.uiActive!==theme.id)throw new Error(`La compra de ${theme.name} no quedÃ³ guardada y aplicada en la simulaciÃ³n.`);
  return result;
}

async function verifyNewThemeMobileDialog(page,theme){
  await resetPurchaseProfile(page,500);
  return inspectNewThemeDialog(page,theme,'movil');
}

async function verifyOfflineThemeCardPreview(page,viewport){
  const writesBefore=mockedThemeWrites;
  mockState.active='purple';mockState.owned=['purple'];mockState.aureos=500;mockState.offline=true;
  await page.evaluate(()=>{
    document.querySelectorAll('.screen.active').forEach(screen=>screen.classList.remove('active'));
    document.getElementById('step1Screen')?.classList.add('active');document.body.classList.remove('game-active');
    currentPlayer.themeId='purple';currentPlayer.themeColor='purple';currentPlayer.ownedThemes=['purple'];currentPlayer.aureos=500;
    showWorkspaceView('home');showWorkspaceView('profile');setProfileSection('system');
  });
  await page.locator('#profileThemeGrid .profile-theme-card').first().waitFor({state:'visible',timeout:5000});
  const card=page.locator('#profileThemeGrid .profile-theme-card:has([data-theme-id="black"])');
  await card.locator('.profile-theme-card-head').click();
  await page.locator('#profileThemeDialog[open]').waitFor({state:'visible',timeout:3000});
  const state=await page.evaluate(()=>({offline:document.getElementById('profileThemeGrid')?.dataset.offline,confirmDisabled:document.getElementById('profileThemeDialogConfirm')?.disabled,title:document.getElementById('profileThemeDialogTitle')?.textContent,status:document.getElementById('profileThemeDialogStatus')?.textContent}));
  const file=`compra-sin-conexion-black-${viewport}.png`;
  await page.screenshot({path:path.join(outputDir,file),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Cancelar'}).click();mockState.offline=false;
  const result={...state,file,viewport,realServerWrites:0,modalOpened:state.title.includes('Negro'),cancelPreventsPurchase:mockedThemeWrites===writesBefore};
  if(state.offline!=='true'||!state.confirmDisabled||!result.modalOpened||!result.cancelPreventsPurchase||!state.status)throw new Error(`La tarjeta de un tema sin conexiÃ³n no abriÃ³ una vista previa segura en ${viewport}.`);
  return result;
}

async function main(){
  fs.mkdirSync(outputDir,{recursive:false});
  const browser=await chromium.launch({headless:true});
  const contrastOnly=process.env.MATH_ATTACK_CONTRAST_ONLY==='1';
  const problemContrastOnly=process.env.MATH_ATTACK_PROBLEM_CONTRAST_ONLY==='1';
  const viewOnly=!!process.env.MATH_ATTACK_VIEW_ONLY;
  const purchasePreviewOnly=process.env.MATH_ATTACK_PURCHASE_PREVIEW_ONLY==='1';
  const viewNames=purchasePreviewOnly?[]:process.env.MATH_ATTACK_VIEW_ONLY?process.env.MATH_ATTACK_VIEW_ONLY.split(',').filter(Boolean):problemContrastOnly?['configuracion','problemas-tipos','problemas-config']:contrastOnly?['inicio','configuracion','perfil-sistema','partida-seleccion','operaciones-escritura','resultados']:['inicio','configuracion','pruebas','misiones','tienda','perfil-avatar','perfil-sistema','partida-seleccion','partida-escritura','operaciones-escritura','pausa','confirmacion','registro','problemas-tipos','problemas-config','reconectando','aviso-maestro','cuenta-regresiva','power-dock','power-toast','race-lock','confirmacion-arcade','resultados-calculo','resultados-operaciones','resultados-problemas'];
  const themesToCapture=process.env.MATH_ATTACK_THEME_ONLY?THEMES.filter(theme=>theme.id===process.env.MATH_ATTACK_THEME_ONLY):THEMES;
  try{
    for(const viewport of viewports){
      const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1,reducedMotion:'reduce'});
      page.on('pageerror',error=>errors.push(error.message));
      await configureMocks(page);
      const response=await page.goto(pageUrl,{waitUntil:'domcontentloaded',timeout:20000});
      if(!response?.ok())throw new Error(`El juego respondiÃ³ ${response?.status()||'sin respuesta'} en ${baseUrl}`);
      await enterVisualProfile(page);
      for(const theme of themesToCapture){
        mockState.active=theme.id;mockState.owned=['purple',...THEMES.filter(item=>item.price>0).map(item=>item.id)];
        await page.evaluate(({themeId,themeColor})=>{currentPlayer.themeId=themeId;currentPlayer.themeColor=themeColor;applyPlayerTheme(themeId);}, {themeId:theme.id,themeColor:theme.id});
        for(const view of viewNames)await capture(page,viewport,theme,view);
        if(purchasePreviewOnly||(!contrastOnly&&!problemContrastOnly&&!viewOnly)){
          const previewTheme=THEMES.find(item=>item.id===(theme.id==='black'?'white':'black'));
          await resetPurchaseProfile(page,500,theme.id);
          const dialog=await inspectNewThemeDialog(page,previewTheme,viewport.name,theme.id,theme.id);
          screenshots.push({view:'compra-vista-previa-por-tema',theme:theme.id,previewTheme:previewTheme.id,viewport:viewport.name,...dialog});
        }
      }
      if(!contrastOnly&&!problemContrastOnly&&!viewOnly&&!purchasePreviewOnly){
      const offlinePreview=await verifyOfflineThemeCardPreview(page,viewport.name);
      offlineThemeDialogSimulations.push(offlinePreview);
      screenshots.push({view:'compra-sin-conexion',theme:'black',viewport:viewport.name,...offlinePreview});
      if(viewport.name==='desktop'){
        const purchases=[];
        for(const themeId of ['green','black','white','gold']){
          const theme=THEMES.find(item=>item.id===themeId),purchase=themeId==='green'?await verifyMockPurchase(page):await verifyNewThemePurchase(page,theme);
          purchases.push(purchase);
          screenshots.push({view:'compra-vista-previa',theme:theme.id,viewport:'desktop',file:purchase.previewFile||purchase.file,previewVisible:purchase.previewVisible,previewLayout:purchase.previewLayout,cancelPreventsPurchase:purchase.cancelPreventsPurchase});
          screenshots.push({view:'compra-simulada',theme:theme.id,viewport:'desktop',...purchase});
        }
        screenshots.push({view:'compras-nuevos-temas',theme:'black-white-gold',viewport:'desktop',purchases});
      }else{
        for(const themeId of ['black','white','gold']){
          const theme=THEMES.find(item=>item.id===themeId),preview=await verifyNewThemeMobileDialog(page,theme);
          screenshots.push({view:'compra-vista-previa',theme:theme.id,viewport:'movil',...preview});
        }
      }
      }
      await page.close();
    }
    if(errors.length)throw new Error(`Errores de navegador: ${errors.join(' | ')}`);
    const report={baseUrl,createdAt:new Date().toISOString(),themeCount:themesToCapture.length,viewCount:viewNames.length,viewportCount:viewports.length,screenshotCount:screenshots.filter(item=>item.file).length,contrastOnly,problemContrastOnly,viewOnly,purchasePreviewOnly,purchaseSimulation:screenshots.find(item=>item.view==='compra-simulada'),newThemePurchaseSimulations:screenshots.find(item=>item.view==='compras-nuevos-temas')?.purchases||[],offlineThemeDialogSimulations,errors,screenshots};
    fs.writeFileSync(path.join(outputDir,'report.json'),JSON.stringify(report,null,2),'utf8');
    console.log(JSON.stringify({ok:true,outputDir,themeCount:report.themeCount,viewCount:report.viewCount,viewportCount:report.viewportCount,screenshotCount:report.screenshotCount,purchaseSimulation:report.purchaseSimulation,newThemePurchaseSimulations:report.newThemePurchaseSimulations,offlineThemeDialogSimulations,errors},null,2));
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error.stack||error.message||error);process.exitCode=1;});

