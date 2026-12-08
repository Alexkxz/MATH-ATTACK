'use strict';

// Galería aislada: sirve archivos estáticos y nunca escribe datos del juego.
const fs=require('fs');
const http=require('http');
const path=require('path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'output','resultados-por-modo');
fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
const scenarios=[
  ['libre','solo','free','solo'],['contrarreloj','solo','timed','solo'],['vidas','solo','lives','solo'],
  ['cuenta-regresiva','solo','countdown','solo'],['racha','solo','streak','solo'],['supervivencia','solo','survival','solo'],
  ['operaciones','operations','timed','operations'],['sentido-numerico','number-writing','levelup','number-sense'],
  ['contra-bot','solo','bot','solo'],['duelo','duel','free','solo'],['prueba','solo','free','exam'],
];
async function main(){
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname.startsWith('/api/')){res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({ok:true,active:false,players:[],sessions:[],results:[]}));return;}
    const file=path.resolve(root,url.pathname==='/'?'math-attack.html':decodeURIComponent(url.pathname.slice(1)));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
  });
  server.on('upgrade',(_,socket)=>socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const only=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7);
    for(const [name,setup,type,kind] of scenarios.filter(row=>!only||row[0]===only)){
      for(const [size,width,height] of [['escritorio',1440,1000],['movil',390,844]]){
        const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
        const errors=[];page.on('pageerror',error=>errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/math-attack.html`,{waitUntil:'domcontentloaded'});
        await page.evaluate(({name,setup,type,kind})=>{
          Object.assign(window,{sendSessionUpdate:()=>{},sendSaveResult:()=>{},stopSessionReporting:()=>{},stopVoiceCapture:()=>{},stopBotSimulation:()=>{},clearAllPowerEffects:()=>{},clearMpWatchdog:()=>{},stopBgMusic:()=>{},workspaceMusicResumeAfterGame:()=>{},saveToReg:()=>{},playVictory:()=>{},playGameOver:()=>{},launchResultsConfetti:()=>{},updateNumberSenseLevelProgress:async()=>kind==='number-sense'?{level:2,unlockedDigits:3,unlockedNext:true,accuracy:95,passed:true}:null});
          document.querySelectorAll('.screen').forEach(screen=>screen.classList.remove('active'));
          const data={name,setup,type,kind};
          window.eval(`
            gameMode=${JSON.stringify(kind==='exam'?'solo':name==='duelo'?'duel':'solo')}; setupMode=${JSON.stringify(setup)}; gameType=${JSON.stringify(type)};
            difficulty='medium'; ansMode='options'; pName='Alumno de muestra'; pName2='Compañera'; currentPlayer={name:'Alumno de muestra',aureos:1000}; serverAvailable=false;
            currentGameId=${JSON.stringify('galeria-'+name)}; _resultsShownGameId=null; _examPlaythrough=${kind==='exam'}; _pendingExamConfig=${kind==='exam'?JSON.stringify({modes:['individual'],startedAt:Date.now()-125000}):'null'};
            gameStartedAt=Date.now()-125000; totalC=18; totalW=1; totalT=1; qIndex=20; gameScore=1640; bestScore=1200; streak=0; vfxEnabled=false;
            currentLives=2; livesCount=5; countdownTotal=120; survivalTimeLimit=3.2; botScore=1280; isBotMode=${name==='contra-bot'};
            duelScores=[1640,1220]; duelCorrect=[18,14]; duelWrong=[1,4]; duelTimeout=[1,2];
            selectedOps=['×']; selectedTbls=[2,3,4]; tblSelMode='selected'; multMin=2; multMax=9; qpt=20; qptPerTable=7;
            selectedCifras=2; multTopDigits=2; multBottomDigits=1;
            questions=Array.from({length:20},(_,i)=>({op:'×',table:2+i%3,a:2+i%3,b:2+i%8,answer:(2+i%3)*(2+i%8),activityMode:${kind==='number-sense'?'"number-writing"':'null'},numberSense:${kind==='number-sense'}}));
            tblResults={'×':Array.from({length:20},(_,i)=>i===18?'wrong':i===19?'timeout':'correct')};
            tableDetailResults={'×':{'2':['correct','correct','correct','correct','correct','correct','wrong'],'3':['correct','correct','correct','correct','correct','correct','timeout'],'4':['correct','correct','correct','correct','correct','correct']}};
            stepDetailResults={'×':{}}; stepErrors=[];
            if(${kind==='number-sense'}){questions=Array.from({length:20},(_,i)=>({op:'N',numberSense:true,activityMode:'number-writing',prompt:'ciento veinte',answer:120}));tblResults={'N':Array.from({length:20},(_,i)=>i<19?'correct':'wrong')};tableDetailResults={'N':{}};totalC=19;totalW=1;totalT=0;}
            showResults();
          `);
        },{name,setup,type,kind});
        await page.waitForFunction(()=>document.querySelector('#resultsScreen')?.classList.contains('active'));
        await page.waitForTimeout(150);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
        if(errors.length||overflow)throw Error(`${name}/${size}: ${errors.join(' | ')||'desbordamiento horizontal'}`);
        await page.locator('#resultsScreen').evaluate(screen=>{
          screen.style.position='relative';screen.style.inset='auto';screen.style.height='auto';
          screen.style.minHeight='100vh';screen.style.overflow='visible';
        });
        await page.locator('#resultsScreen').screenshot({path:path.join(out,`${name}-${size}.png`)});
        await page.close();
      }
      console.log(`OK ${name}`);
    }
  }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
