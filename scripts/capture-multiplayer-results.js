'use strict';

// Captura de demostración, en memoria, de la pantalla final multijugador.
// El servidor sirve archivos estáticos y rechaza escrituras en rutas API.
const fs=require('fs');
const http=require('http');
const path=require('path');
const {chromium}=require('playwright');

const ROOT=path.resolve(__dirname,'..');
const OUTPUT=path.join(ROOT,'output','captura-resultados-multijugador.png');
const MIME={'.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.wav':'audio/wav','.webp':'image/webp'};

async function main(){
  const server=http.createServer((req,res)=>{
    const pathname=new URL(req.url,'http://127.0.0.1').pathname;
    if(pathname.startsWith('/api/')){
      if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end('Read-only capture');return;}
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({ok:true,active:false,players:[],sessions:[],results:[]}));return;
    }
    const relative=pathname==='/'?'math-attack.html':decodeURIComponent(pathname.slice(1));
    const filePath=path.resolve(ROOT,relative);
    if(!filePath.startsWith(ROOT+path.sep)||!fs.existsSync(filePath)||!fs.statSync(filePath).isFile()){res.writeHead(404);res.end('Not found');return;}
    res.writeHead(200,{'Content-Type':MIME[path.extname(filePath).toLowerCase()]||'application/octet-stream'});fs.createReadStream(filePath).pipe(res);
  });
  server.on('upgrade',(_req,socket)=>socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
    const pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/math-attack.html`,{waitUntil:'domcontentloaded'});
    await page.evaluate(()=>{
      window.sendSessionUpdate=()=>{};window.sendSaveResult=()=>{};window.stopSessionReporting=()=>{};
      window.mpSendGame=()=>{};window.mpFinalizeWinnerBonus=()=>{};
      window.stopVoiceCapture=()=>{};window.stopBotSimulation=()=>{};window.clearAllPowerEffects=()=>{};
      window.clearMpWatchdog=()=>{};window.stopBgMusic=()=>{};window.workspaceMusicResumeAfterGame=()=>{};
      window.saveToReg=()=>{};window.saveBestScore=()=>{};window.loadBestScore=()=>0;
      window.playVictory=()=>{};window.playGameOver=()=>{};window.launchResultsConfetti=()=>{};
      document.querySelectorAll('.screen').forEach(screen=>screen.classList.remove('active'));
      document.querySelectorAll('.overlay.active,.pause-overlay.active,.blind-overlay.active,.frozen-overlay.active,.blackout-overlay.active,.peer-effect-overlay.active').forEach(overlay=>overlay.classList.remove('active'));
      window.eval(`
        gameMode='online'; gameType='timed'; difficulty='medium'; ansMode='write'; setupMode='tables';
        pName='Alex'; pName2='Sofía'; currentPlayer={id:'capture-player',aureos:540,experiencia:100}; serverAvailable=true;
        currentGameId='screenshot-multiplayer'; _resultsShownGameId=null; _examPlaythrough=false;
        gameStartedAt=Date.now()-196000; totalC=13; totalW=2; totalT=1; qIndex=16; gameScore=1280;
        bestScore=1100; streak=5; vfxEnabled=false; mpGameMode='race'; mpMyIdx=0; mpPlayerCount=4; mpOriginalPlayerCount=4;
        lanWS={readyState:WebSocket.OPEN,send(){}};
        mpPlayers=[{name:'Alex',idx:0},{name:'Sofía',idx:1},{name:'Mateo',idx:2},{name:'Valentina',idx:3}];
        duelScores=[1280,1540,970,620]; duelCorrect=[13,14,9,6]; duelWrong=[2,1,4,3]; duelTimeout=[1,1,2,1];
        window.mpFinishedPlayers={1:{score:1540,name:'Sofía',correct:14,wrong:1,timeout:1},2:{score:970,name:'Mateo',correct:9,wrong:4,timeout:2},3:{score:620,name:'Valentina',correct:6,wrong:3,timeout:1}};
        window.mpRewardByPlayer={0:{baseAmount:22,winnerBonus:22,known:true},1:{baseAmount:30,winnerBonus:30,known:true},2:{baseAmount:18,winnerBonus:0,known:true},3:{baseAmount:12,winnerBonus:0,known:true}};
        earnedAureosThisGame=22; _mpWinnerBonusThisGame=22;
        mpFinishedPlayers={}; mpPeerWantsReplay=false; mpIWantReplay=false; mpReturnToRoomReady=false; mpPeerReturnReady=false;
        tblResults={'×':[]}; tableDetailResults={'×':{}}; stepDetailResults={'×':{}};
        questions=Array.from({length:16},(_,i)=>({op:'×',table:(i%4)+2,b:(i%8)+2}));
        selectedOps=['×']; selectedTbls=[2,3,4,5]; tblSelMode='selected'; multMin=2; multMax=9; qptPerTable=4;
      `);
      showResults();
      window.mpFinishedPlayers={1:{score:1540,name:'Sofía',correct:14,wrong:1,timeout:1},2:{score:970,name:'Mateo',correct:9,wrong:4,timeout:2},3:{score:620,name:'Valentina',correct:6,wrong:3,timeout:1}};
      showFinalOnlineResults(false);
      renderOwnMultiplayerReward();
    });
    await page.waitForTimeout(500);
    const desktop=await page.evaluate(()=>({
      screen:document.querySelector('#resultsScreen').className,
      title:document.querySelector('#rName').textContent,
      winner:document.querySelector('#dwName').textContent,
      players:[...document.querySelectorAll('#dwScores .dw-box')].length,
      playerDetails:[...document.querySelectorAll('#dwScores .dw-stats')].map(el=>el.textContent),
      finished:window.mpFinishedPlayers,
      ownAureos:document.querySelector('#aureosEarnedVal')?.textContent||'',
      metrics:document.querySelector('#rMetricQuestions').textContent,
      responsesHidden:getComputedStyle(document.querySelector('#resultsResponseLine')).display==='none',
      operationBreakdownHidden:getComputedStyle(document.querySelector('.results-secondary .tbl-wrap')).display==='none',
      modeRecommendationHidden:getComputedStyle(document.querySelector('#resultsRecommendation')).display==='none',
      overflow:document.documentElement.scrollWidth>innerWidth+1,
      actionsVisible:[...document.querySelectorAll('#replayBtn,#backStartBtn')].every(el=>el.getBoundingClientRect().width>0)
    }));
    if(!desktop.screen.includes('results-multiplayer')||desktop.title!=='Resultados multijugador'||desktop.winner!=='Sofía'||desktop.players!==4||desktop.metrics!=='16/16'||desktop.playerDetails.some(detail=>!detail.includes('aciertos')||!detail.includes('Premio +'))||!desktop.playerDetails[0].includes('Premio +60')||!desktop.playerDetails[1].includes('Premio +44')||!desktop.ownAureos.includes('+44')||!desktop.responsesHidden||!desktop.operationBreakdownHidden||!desktop.modeRecommendationHidden||desktop.overflow||!desktop.actionsVisible)throw new Error(`Resultado multijugador inesperado: ${JSON.stringify(desktop)}`);
    await page.screenshot({path:OUTPUT});
    for(const viewport of [{width:820,height:1180},{width:390,height:844},{width:360,height:800}]){
      await page.setViewportSize(viewport);
      const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,scoreboard:document.querySelector('#duelWinner').getBoundingClientRect().width,players:[...document.querySelectorAll('#dwScores .dw-box')].every(el=>el.getBoundingClientRect().width>0),actions:[...document.querySelectorAll('#replayBtn,#backStartBtn')].every(el=>el.getBoundingClientRect().width>0)}));
      if(state.overflow||!state.players||!state.actions)throw new Error(`Diseño responsive inesperado: ${JSON.stringify(viewport)} ${JSON.stringify(state)}`);
    }
    if(pageErrors.length)throw new Error(`Errores de JavaScript: ${pageErrors.join(' | ')}`);
    console.log(`OK: marcador multijugador para ${desktop.players} jugadores, métricas personales y diseño adaptable. Captura: ${OUTPUT}`);
  }finally{
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

main().catch(error=>{console.error(`ERROR: ${error.message||error}`);process.exitCode=1;});
