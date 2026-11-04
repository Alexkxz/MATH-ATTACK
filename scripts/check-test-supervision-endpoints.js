'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {createRoot,createTest,createAttempt}=require('../src/server/exams/testModel');

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const free=()=>new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
function write(dir,name,value){fs.writeFileSync(path.join(dir,name),JSON.stringify(value),'utf8');}

(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'math-attack-supervision-'));
 const adminPassword='synthetic-admin-password';
 const root=createRoot(),testId='11111111-1111-4111-8111-111111111111',accountPlayerId='22222222-2222-4222-8222-222222222222';
 const test=createTest({testId,title:'Prueba ficticia',creator:'33333333-3333-4333-8333-333333333333',status:'active',configuration:{total:2,opsConfig:{add:{qty:2}},enableTimePerQuestion:true,questionTimeSeconds:30,enableTotalTime:true,totalTimeSeconds:120}});
 const attempt=createAttempt({testId,accountPlayerId,status:'in_progress',startedAt:'2026-10-27T10:00:00.000Z'});
 attempt.progress={studentSnapshot:{name:'Ana Ficticia',grade:'3A',pin:'must-not-leak'},questions:[{questionId:'44444444-4444-4444-8444-444444444444',a:2,b:1,op:'+',answer:3},{questionId:'55555555-5555-4555-8555-555555555555',a:4,b:2,op:'+',answer:6}],answers:[],currentIndex:0,totalQuestions:2,correct:0,incorrect:0,timeLeft:12,questionElapsedMs:5000,globalRemainingMs:75000,timeSavedAt:new Date().toISOString()};
 root.tests.push(test);root.attempts.push(attempt);write(dir,'pruebas.json',root);
 write(dir,'players.json',[{id:accountPlayerId,name:'Ana Ficticia',pin:'not-for-output',grade:'3A',aureos:0,experiencia:0,avatar:{skin:'canela',hairStyle:'short'},themeColor:'cyan'}]);
 write(dir,'ranking.json',[]);write(dir,'aureosLog.json',[]);write(dir,'devices.json',[]);write(dir,'config.json',{adminUsername:'admin',adminPassword});
 write(dir,'groups.json',{schemaVersion:1,groups:[],events:[]});
 const port=await free(),base=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['server.js'],{cwd:process.cwd(),env:{...process.env,PORT:String(port),MATH_ATTACK_DATA_PATH:dir,MATH_ATTACK_TESTS_PATH:path.join(dir,'pruebas.json'),MATH_ATTACK_GROUPS_PATH:path.join(dir,'groups.json'),MATH_ATTACK_LOG_PATH:path.join(dir,'server.log')},stdio:'ignore',windowsHide:true});
 try{
  for(let i=0;i<50;i++){try{if((await fetch(base+'/api/exam/status')).ok)break;}catch(_){}await wait(100);}
  const url=`/api/maestro/tests/${testId}/attempts`;
  assert.equal((await fetch(base+url)).status,401);
  const key=encodeURIComponent(adminPassword),response=await fetch(base+url+'?pwd='+key);
  assert.equal(response.status,200);
  const body=await response.json(),row=body.attempts[0];
  assert.equal(row.pin,undefined);assert.equal(row.answers,undefined);assert.deepEqual(row.avatar,{skin:'canela',hairStyle:'short'});assert.equal(row.themeColor,'cyan');
  assert.equal(row.currentQuestion,'2 + 1');assert.equal(row.currentQuestionIndex,0);assert.equal(row.answer,undefined);assert.equal(row.questions,undefined);
  assert(row.timers.timeLeft<=12&&row.timers.timeLeft>0);assert(row.timers.questionElapsedMs>=5000);assert(row.timers.globalRemainingMs<=75000);
  assert.equal((await fetch(base+url+'?password='+key)).status,200);
  assert.equal((await fetch(base+url+'?pwd='+key+'&sort=bad')).status,422);
  console.log('OK: supervision autentica al maestro, incluye solo perfil/ítem actual/relojes y excluye PIN, respuestas y preguntas futuras.');
 }finally{child.kill('SIGINT');await wait(150);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exit(1);});
