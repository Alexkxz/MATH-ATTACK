'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {startTestServer}=require('./server-test-utils');

const digitWords=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve'];
const wordsUnderThirty=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'];
function numberFromSpanishUnderHundred(text){
  const normalized=String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const direct=wordsUnderThirty.findIndex(word=>word.normalize('NFD').replace(/[\u0300-\u036f]/g,'')===normalized);
  if(direct>=0)return direct;
  const [tens,unit]=normalized.split(' y ');
  const values={treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
  if(values[tens]===undefined)return null;
  if(!unit)return values[tens];
  const ones=digitWords.indexOf(unit);
  return ones>0?values[tens]+ones:null;
}
async function signIn(server,player){
  const response=await fetch(`${server.baseUrl}/api/student/auth`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:player.name,pin:player.pin})});
  assert.equal(response.status,200,`Login válido de ${player.name}`);
  return response.headers.get('set-cookie').split(';')[0];
}
async function stopServer(server){
  if(server?.server){server.server.kill('SIGINT');if(server.server.exitCode===null)await new Promise(resolve=>server.server.once('exit',resolve));}
}
async function api(server,cookie,pathName,body){
  return fetch(`${server.baseUrl}${pathName}`,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body??{})});
}
async function answerAttempt(server,cookie,attempt,mode,wrongIndices=[]){
  let correct=0;
  for(const question of attempt.questions){
    const numeric=mode==='number-writing'?numberFromSpanishUnderHundred(question.prompt):Number(question.prompt.replace(/[,.\s]/g,''));
    assert.ok(Number.isInteger(numeric)&&numeric>=0&&numeric<=99,`Pregunta esperada de dos cifras o menos: ${question.prompt}`);
    const isWrong=wrongIndices.includes(question.index);
    let answer=mode==='number-writing'?String(numeric):digitWords[numeric];
    if(isWrong)answer=mode==='number-writing'?String((numeric+1)%100):'respuesta incorrecta';
    const response=await api(server,cookie,`/api/student/number-sense-attempts/${attempt.attemptId}/answer`,{index:question.index,answer});
    assert.equal(response.status,200,`Respuesta secuencial ${question.index}`);
    const result=await response.json();
    assert.equal(result.answered,question.index+1);
    assert.equal(result.correct,!isWrong);
    if(!isWrong)correct++;
  }
  return correct;
}
async function startAttempt(server,cookie,mode,level){
  const response=await api(server,cookie,'/api/student/number-sense-attempts',{mode,level});
  return {response,body:await response.json()};
}
async function main(){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'math-attack-number-sense-'));
  const previousDataPath=process.env.MATH_ATTACK_DATA_PATH;
  const previousAttemptTtl=process.env.MATH_ATTACK_NUMBER_SENSE_ATTEMPT_TTL_MS;
  process.env.MATH_ATTACK_DATA_PATH=dataDir;
  process.env.MATH_ATTACK_NUMBER_SENSE_ATTEMPT_TTL_MS='1800000';
  let server;
  try{
    const sourcePlayers=JSON.parse(fs.readFileSync(path.join(process.cwd(),'players.json'),'utf8')).filter(player=>player?.id&&player?.pin).slice(0,2);
    assert.equal(sourcePlayers.length,2,'Se requieren dos jugadores del fixture local para probar aislamiento');
    const players=sourcePlayers.map((player,index)=>({...player,id:`${index+1}1111111-1111-4111-8111-111111111111`,name:`Number Sense Test ${index+1}`,pin:String(player.pin)}));
    fs.writeFileSync(path.join(dataDir,'players.json'),JSON.stringify(players,null,2));
    fs.writeFileSync(path.join(dataDir,'numberSenseProgress.json'),JSON.stringify({players:{[players[1].id]:{'number-writing':{unlockedDigits:2,bestByLevel:{1:98}}}}},null,2));
    server=await startTestServer({waitPath:'/api/ranking/avatars'});
    const cookie=await signIn(server,players[0]),otherCookie=await signIn(server,players[1]);
    const getProgress=authCookie=>fetch(`${server.baseUrl}/api/student/number-sense-progress`,{headers:{Cookie:authCookie}});
    assert.equal((await getProgress('')).status,401,'El progreso requiere sesión autenticada');
    const initial=await (await getProgress(cookie)).json();
    assert.equal(initial.progress['number-writing'].unlockedDigits,1);
    assert.equal(initial.progress['number-reading'].unlockedDigits,1);
    assert.equal((await api(server,cookie,'/api/student/number-sense-progress',{mode:'number-writing',level:1,correct:20,total:20,gameType:'levelup'})).status,410,'El endpoint antiguo de conteos no puede desbloquear');
    assert.equal((await api(server,'','/api/student/number-sense-attempts',{mode:'number-writing',level:1})).status,401,'Crear evaluación requiere sesión');
    assert.equal((await api(server,cookie,'/api/student/number-sense-attempts',{mode:'number-writing',level:2})).status,409,'No se puede iniciar un nivel bloqueado');
    assert.equal((await api(server,cookie,'/api/student/number-sense-attempts',{mode:'division',level:1})).status,400,'Solo Escritura y Lectura pueden crear evaluaciones');

    const previous=await (await getProgress(otherCookie)).json();
    assert.equal(previous.progress['number-writing'].unlockedDigits,2,'Se conserva nivel desbloqueado de datos anteriores');
    assert.equal(previous.progress['number-writing'].bestByLevel[1],98,'Se conserva el mejor resultado previo');
    const priorLevelAttempt=await startAttempt(server,otherCookie,'number-writing',2);
    assert.equal(priorLevelAttempt.response.status,201,'Los datos existentes permiten continuar desde nivel 2');
    assert.equal(priorLevelAttempt.body.questions.length,20);
    const priorCorrect=await answerAttempt(server,otherCookie,priorLevelAttempt.body,'number-writing',[0]);
    const priorFinished=await api(server,otherCookie,`/api/student/number-sense-attempts/${priorLevelAttempt.body.attemptId}/finish`,{});
    assert.equal(priorFinished.status,200);
    const priorResult=await priorFinished.json();
    assert.equal(priorCorrect,19);
    assert.equal(priorResult.accuracy,95);
    assert.equal(priorResult.progress.unlockedDigits,3,'El progreso previo avanza con una evaluación válida');

    const failed=await startAttempt(server,cookie,'number-writing',1);
    assert.equal(failed.response.status,201);
    assert.equal(failed.body.total,20);
    assert.equal(failed.body.questions.length,20);
    assert.ok(failed.body.questions.every((question,index)=>question.index===index&&typeof question.prompt==='string'));
    const levelOneDistribution=Object.fromEntries(Array.from({length:10},(_,digit)=>[digit,failed.body.questions.filter(question=>numberFromSpanishUnderHundred(question.prompt)===digit).length]));
    assert.deepEqual(Object.values(levelOneDistribution),Array(10).fill(2),'El nivel de una cifra incluye dos veces cada dÃ­gito');
    assert.equal(Object.hasOwn(failed.body.questions[0],'answer'),false,'No se envía la clave al cliente');
    assert.equal((await api(server,otherCookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/answer`,{index:0,answer:'cero'})).status,404,'El intento queda ligado a su cuenta');
    assert.equal((await api(server,cookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/answer`,{index:1,answer:'0'})).status,409,'Rechaza respuestas fuera de orden');
    assert.equal((await api(server,cookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/finish`,{correct:20,total:20})).status,400,'El cierre rechaza conteos del cliente');
    assert.equal((await api(server,cookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/finish`,{})).status,409,'No cierra antes de recibir las 20 respuestas');
    const failedCorrect=await answerAttempt(server,cookie,failed.body,'number-writing',[0,1]);
    assert.equal(failedCorrect,18);
    assert.equal((await api(server,cookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/answer`,{index:0,answer:'1'})).status,409,'Rechaza reenvío o replay de una respuesta');
    const failedFinish=await api(server,cookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/finish`,{});
    assert.equal(failedFinish.status,200);
    const failedResult=await failedFinish.json();
    assert.equal(failedResult.correct,18);
    assert.equal(failedResult.accuracy,90);
    assert.equal(failedResult.passed,false);
    assert.equal(failedResult.progress.unlockedDigits,1,'90% no desbloquea');
    assert.equal((await api(server,cookie,`/api/student/number-sense-attempts/${failed.body.attemptId}/finish`,{})).status,409,'Un intento cerrado no puede repetirse');

    const passed=await startAttempt(server,cookie,'number-writing',1);
    assert.equal(passed.response.status,201);
    await answerAttempt(server,cookie,passed.body,'number-writing',[0]);
    const passedFinish=await api(server,cookie,`/api/student/number-sense-attempts/${passed.body.attemptId}/finish`,{});
    assert.equal(passedFinish.status,200);
    const passedResult=await passedFinish.json();
    assert.equal(passedResult.accuracy,95);
    assert.equal(passedResult.unlockedNext,true);
    assert.equal(passedResult.progress.unlockedDigits,2,'95% real verificado desbloquea nivel 2');
    assert.equal((await startAttempt(server,cookie,'number-writing',1)).response.status,409,'Tras avanzar, el nivel anterior ya no inicia otra evaluación');

    const reading=await startAttempt(server,cookie,'number-reading',1);
    assert.equal(reading.response.status,201);
    await answerAttempt(server,cookie,reading.body,'number-reading',[0]);
    const readingFinish=await api(server,cookie,`/api/student/number-sense-attempts/${reading.body.attemptId}/finish`,{});
    assert.equal(readingFinish.status,200);
    const readingResult=await readingFinish.json();
    assert.equal(readingResult.accuracy,95,'La validación de lectura acepta palabras españolas canónicas');
    assert.equal(readingResult.progress.unlockedDigits,2,'Lectura conserva avance propio');
    const isolated=await (await getProgress(cookie)).json();
    assert.equal(isolated.progress['number-writing'].unlockedDigits,2);
    assert.equal(isolated.progress['number-reading'].unlockedDigits,2);

    await stopServer(server);server=null;
    process.env.MATH_ATTACK_NUMBER_SENSE_ATTEMPT_TTL_MS='1000';
    server=await startTestServer({waitPath:'/api/ranking/avatars'});
    const expiryCookie=await signIn(server,players[0]);
    const expiring=await startAttempt(server,expiryCookie,'number-reading',2);
    assert.equal(expiring.response.status,201);
    await new Promise(resolve=>setTimeout(resolve,1100));
    assert.equal((await api(server,expiryCookie,`/api/student/number-sense-attempts/${expiring.body.attemptId}/answer`,{index:0,answer:'veintiuno'})).status,410,'Los intentos expirados se rechazan');
    console.log('OK: intento servidor 20 respuestas, validación real de Escritura/Lectura, umbral 95%, orden, replay, cuenta, nivel, legacy 410, progreso previo y expiración.');
  }finally{
    await stopServer(server);
    if(previousDataPath===undefined)delete process.env.MATH_ATTACK_DATA_PATH;else process.env.MATH_ATTACK_DATA_PATH=previousDataPath;
    if(previousAttemptTtl===undefined)delete process.env.MATH_ATTACK_NUMBER_SENSE_ATTEMPT_TTL_MS;else process.env.MATH_ATTACK_NUMBER_SENSE_ATTEMPT_TTL_MS=previousAttemptTtl;
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
