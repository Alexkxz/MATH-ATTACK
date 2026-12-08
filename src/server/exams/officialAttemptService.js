'use strict';
const {randomUUID}=require('crypto');
const {assertUuid}=require('./testValidation');
const {buildLegacyIdentityMap,resolveAccountPlayerId}=require('./legacyIdentityAdapter');
const {percentOf,limitRanking}=require('../../game/ranking');
const clone=value=>JSON.parse(JSON.stringify(value));
const now=()=>new Date().toISOString();
const OFFICIAL_STATES=new Set(['finished']);
const REJECTED_STATES=new Set(['pending','started','in_progress','paused','disconnected','reconnected','incomplete','restarted','deleted','reopened']);
function buildQuestionDetail(result){
  if(result?.questionDetail&&typeof result.questionDetail==='object'&&Object.keys(result.questionDetail).length) return clone(result.questionDetail);
  const questions=result?.progress?.questions;
  const answers=result?.progress?.answers;
  if(!Array.isArray(questions)||!questions.length||!Array.isArray(answers)) return {};
  const byId=new Map(answers.map(item=>[item.questionId,item]));
  return questions.reduce((out,q)=>{
    const answer=byId.get(q.questionId);
    const status=answer?.timeout===true||answer?.status==='timeout'?'timeout':answer?.corrected===true?'correct':answer?'wrong':'timeout';
    const op=q.op||'×';
    if(!out[op]) out[op]=[];
    out[op].push({questionId:q.questionId||null,operation:op,mode:['individual','operations','problems'].includes(q.questionMode)?q.questionMode:'unclassified',activityMode:q.activityMode||null,digitLevel:q.digitLevel??null,numberSense:q.numberSense===true,problemKind:q.problemKind||null,answerMode:q.answerMode||null,table:q.table??q.a??null,a:q.a??null,b:q.b??null,dividend:q._divA??null,question:q.prompt||q.problem||q.text||`${q.a??''} ${op} ${q.b??''}`.trim(),studentAnswer:q.questionMode==='operations'?null:(answer?.answer??null),expectedAnswer:q.answer??null,elapsedMs:Number.isFinite(Number(answer?.elapsedMs))?Number(answer.elapsedMs):null,status});
    return out;
  },{});
}
function createOfficialAttemptService({root,loadRanking=()=>[],saveRanking=()=>{},loadPlayers=()=>[],persist=()=>{},actor='admin'}={}){
  if(!root)throw Error('root obligatorio');
  if(!Array.isArray(root.officialAttempts))root.officialAttempts=[];
  if(!Array.isArray(root.rankingPublications))root.rankingPublications=[];
  const audit=(testId,attemptId,action,eventId,reason,metadata={})=>{root.events.push({eventId,testId,attemptId,actor,action,reason,revision:1,occurredAt:now(),metadata});};
  const findTest=testId=>{assertUuid(testId,'testId');const test=(root.tests||[]).find(x=>x.testId===testId);if(!test)throw Error('prueba no encontrada');return test;};
  const assertTestFinished=testId=>{const test=findTest(testId);if(test.status!=='finished')throw Error('la prueba debe detenerse antes de publicar resultados');return test;};
  const findAttempt=(testId,attemptId)=>{findTest(testId);assertUuid(attemptId,'attemptId');const attempt=(root.attempts||[]).find(x=>x.attemptId===attemptId);if(!attempt)throw Error('intento no encontrado');if(attempt.testId!==testId)throw Error('testId inconsistente');return attempt;};
  function validateRequest({testId,attemptId,accountPlayerId,actor:requestActor,eventId,reason}={}){findTest(testId);assertUuid(attemptId,'attemptId');assertUuid(eventId,'eventId');if(requestActor!==actor)throw Error('actor no autorizado');if(accountPlayerId!==undefined)assertUuid(accountPlayerId,'accountPlayerId');if(typeof reason!=='string'||!reason.trim())throw Error('motivo obligatorio');}
  function eventFor(eventId,testId,attemptId,action,reason){const event=(root.events||[]).find(x=>x.eventId===eventId);if(!event)return null;const same=event.testId===testId&&event.attemptId===attemptId&&event.action===action&&(!reason||event.reason===reason.trim()); if(!same)throw Error('eventId contradictorio');return event;}
  function resultFor(attempt){const result=(root.results||[]).find(x=>x.attemptId===attempt.attemptId&&x.testId===attempt.testId);if(!result)throw Error('resultado no encontrado');if(result.accountPlayerId!==attempt.accountPlayerId)throw Error('resultado inconsistente');if(result.complete===false||!Number.isFinite(Number(result.score))||!Number.isFinite(Number(result.correct))||!Number.isFinite(Number(result.incorrect)))throw Error('resultado invalido');return result;}
  function safeOfficial(item){return item?{officialAttemptId:item.officialAttemptId,testId:item.testId,attemptId:item.attemptId,accountPlayerId:item.accountPlayerId,resultId:item.resultId,officialAt:item.officialAt,actor:item.actor,reason:item.reason}:null;}
  function officialFor(testId,attemptId){return root.officialAttempts.find(x=>x.testId===testId&&x.attemptId===attemptId)||null;}
  function latestFinishedAttempt(testId,accountPlayerId){const attempts=root.attempts||[];return attempts.filter(item=>item.testId===testId&&item.accountPlayerId===accountPlayerId&&item.status==='finished').at(-1)||null;}
  function officialResult(item){return clone(item.resultSnapshot);}
  function officialize(input={}){
    validateRequest(input);const {testId,attemptId,accountPlayerId,eventId,reason}=input;assertTestFinished(testId);const attempt=findAttempt(testId,attemptId);if(accountPlayerId!==undefined&&attempt.accountPlayerId!==accountPlayerId)throw Error('intento pertenece a otro alumno');
    const priorEvent=eventFor(eventId,testId,attemptId,'attempt_officialized',reason);if(priorEvent){const existing=root.officialAttempts.find(x=>x.attemptId===attemptId);return {officialAttempt:safeOfficial(existing),duplicate:true};}
    if(!OFFICIAL_STATES.has(attempt.status))throw Error(REJECTED_STATES.has(attempt.status)?'estado no oficializable':'estado invalido');
    const result=resultFor(attempt),existing=officialFor(testId,attemptId);if(existing)return {officialAttempt:safeOfficial(existing),duplicate:true};
    const officialAttemptId=existing?.officialAttemptId||attempt.officialAttemptId||randomUUID();const record={officialAttemptId,testId,attemptId,accountPlayerId:attempt.accountPlayerId,resultId:result.resultId,resultSnapshot:clone(result),officialAt:now(),actor,reason:reason.trim()};
    root.officialAttempts.push(record);attempt.official=true;attempt.officialAttemptId=officialAttemptId;attempt.officialAt=record.officialAt;audit(testId,attemptId,'attempt_officialized',eventId,record.reason,{officialAttemptId,resultId:result.resultId});persist();return {officialAttempt:safeOfficial(record),duplicate:false};
  }
  function getOfficialAttempt({testId,attemptId,accountPlayerId}={}){const attempt=findAttempt(testId,attemptId);if(accountPlayerId!==undefined&&attempt.accountPlayerId!==accountPlayerId)throw Error('intento pertenece a otro alumno');return safeOfficial(root.officialAttempts.find(x=>x.attemptId===attemptId)||null);}
  function listOfficialAttempts(testId){findTest(testId);return root.officialAttempts.filter(x=>x.testId===testId).map(safeOfficial);}
  function preparePublication({testId,attemptId}={}){const attempt=findAttempt(testId,attemptId),official=root.officialAttempts.find(x=>x.testId===testId&&x.attemptId===attemptId);if(!official)throw Error('intento no oficial');if(attempt.status!=='finished')throw Error('intento no publicable');const result=officialResult(official);return buildRankingRecord(official,result);}
  // Grupo y grado se toman de la ficha del alumno; el snapshot del intento queda como respaldo.
  function profileFor(accountPlayerId){const players=loadPlayers()||[],map=buildLegacyIdentityMap(players);return players.find(item=>{try{return resolveAccountPlayerId(item,map)===accountPlayerId;}catch(_){return false;}})||null;}
  function buildRankingRecord(official,result){const profile=profileFor(official.accountPlayerId),profileGroup=String(profile?.groupLabel||'').trim();const attempt=(root.attempts||[]).find(item=>item.attemptId===official.attemptId);const test=(root.tests||[]).find(item=>item.testId===official.testId);const snapshot=result.progress?.studentSnapshot||result.studentSnapshot||attempt?.progress?.studentSnapshot||{};const configuration=attempt?.configurationSnapshot||test?.configurationSnapshot||test?.configuration||{};const groups=Array.isArray(snapshot.groups)?clone(snapshot.groups):[];const correct=Number(result.correct)||0,wrong=Number(result.incorrect??result.wrong)||0,total=Number(result.total)||correct+wrong;const pct=percentOf(correct,total);return {id:official.rankingPublicationId||randomUUID(),name:String(result.name||snapshot.name||'?'),grade:String(result.grade||snapshot.grade||profile?.grade||''),group:profileGroup||groups.map(item=>item.name).filter(Boolean).join(', '),groupId:groups.length===1?groups[0].groupId||'': '',groups,accountPlayerId:official.accountPlayerId,score:Number(result.score)||0,duration:Number(result.duration)||0,correct,wrong,timeout:Number(result.timeout)||0,total,pct:result.isExam===true?pct:(Number(result.pct)||pct),streak:Number(result.streak)||0,gameMode:result.gameMode||'solo',setupMode:result.setupMode||result.gameMode||'solo',mpGameMode:result.mpGameMode||'',gameType:result.gameType||'timed',difficulty:result.difficulty||'',op:result.op||'mult',vs:result.vs||'',tables:Array.isArray(result.tables)?clone(result.tables):[],tblResults:result.tblResults&&typeof result.tblResults==='object'?clone(result.tblResults):{},tableDetail:result.tableDetail&&typeof result.tableDetail==='object'?clone(result.tableDetail):{},questionDetail:buildQuestionDetail(result),stepDetail:result.stepDetail&&typeof result.stepDetail==='object'?clone(result.stepDetail):{},problemResults:result.problemResults&&typeof result.problemResults==='object'?clone(result.problemResults):null,stepErrors:Array.isArray(result.stepErrors)?clone(result.stepErrors):[],modeTiming:configuration.modeTiming&&typeof configuration.modeTiming==='object'?clone(configuration.modeTiming):{},globalTimeLimitSeconds:Number(configuration.enableTotalTime?configuration.totalTimeSeconds:configuration.timeLimit)||0,modeTimeRemainingMs:result.modeTimeRemainingMs&&typeof result.modeTimeRemainingMs==='object'?clone(result.modeTimeRemainingMs):{},isExam:true,date:new Date().toLocaleDateString('es-MX'),time:new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}),complete:true,testId:official.testId,testTitle:String(test?.title||test?.configuration?.title||test?.configurationSnapshot?.title||test?.folio||'Prueba sin nombre'),testFolio:String(test?.folio||''),attemptId:official.attemptId,officialAttemptId:official.officialAttemptId,rankingPublicationId:official.rankingPublicationId||null,publicationType:'official_exam'};}
  // Inserta el registro de una publicación en ranking.json si falta (idempotente por rankingPublicationId).
  // Reemplaza las publicaciones anteriores del mismo alumno y prueba. Solo actúa si es la publicación vigente.
  // El ranking conserva todos los registros, incluidas las publicaciones oficiales.
  function reconcilePublication(publication){
    const id=publication.rankingPublicationId,ranking=loadRanking();
    if(ranking.some(x=>x.rankingPublicationId===id||x.id===id))return false;
    const mine=root.rankingPublications.filter(x=>x.testId===publication.testId&&x.accountPlayerId===publication.accountPlayerId);
    if(mine.at(-1)?.rankingPublicationId!==id)return false;
    const priorIds=new Set(mine.filter(x=>x.rankingPublicationId!==id).map(x=>x.rankingPublicationId));
    const kept=ranking.filter(x=>!(x.testId===publication.testId&&(x.accountPlayerId===publication.accountPlayerId||priorIds.has(x.rankingPublicationId)||priorIds.has(x.id))));
    saveRanking(limitRanking([clone(publication.record),...kept]));return true;
  }
  function reconcileAll(){let n=0;for(const p of root.rankingPublications)if(reconcilePublication(p))n++;return n;}
  function publish(input={}){
    validateRequest(input);const {testId,attemptId,eventId,reason}=input;assertTestFinished(testId);const official=root.officialAttempts.find(x=>x.testId===testId&&x.attemptId===attemptId);if(!official)throw Error('intento no oficial');const priorEvent=eventFor(eventId,testId,attemptId,'ranking_published',reason);if(priorEvent){const publication=root.rankingPublications.find(x=>x.testId===testId&&x.attemptId===attemptId);if(publication)reconcilePublication(publication);return {publication:publication?clone(publication):null,duplicate:true};}const attempt=findAttempt(testId,attemptId);if(attempt.status!=='finished')throw Error('intento no publicable');if(latestFinishedAttempt(testId,attempt.accountPlayerId)?.attemptId!==attemptId)throw Error('solo se puede publicar el ultimo intento terminado');const previous=root.rankingPublications.find(x=>x.testId===testId&&x.attemptId===attemptId);if(previous){reconcilePublication(previous);return {publication:clone(previous),duplicate:true};}const record=buildRankingRecord(official,official.resultSnapshot),rankingPublicationId=record.id;record.rankingPublicationId=rankingPublicationId;const publishedAt=now();record.publishedAt=publishedAt;official.rankingPublicationId=rankingPublicationId;if(loadRanking().some(x=>x.rankingPublicationId===rankingPublicationId||x.id===rankingPublicationId))throw Error('rankingPublicationId ya existe');const publication={rankingPublicationId,testId,attemptId,officialAttemptId:official.officialAttemptId,accountPlayerId:official.accountPlayerId,publishedAt,actor,reason:reason.trim(),record:clone(record)};root.rankingPublications.push(publication);audit(testId,attemptId,'ranking_published',eventId,publication.reason,{officialAttemptId:official.officialAttemptId,rankingPublicationId});
    // M17: pruebas.json (fuente de verdad) se persiste primero; ranking.json después. Si el proceso cae
    // entre ambos, un reintento (mismo eventId) o reconcilePublication() completa el ranking sin duplicar.
    persist();reconcilePublication(publication);return {publication:clone(publication),duplicate:false};
  }
  function getPublication({testId,attemptId}={}){findAttempt(testId,attemptId);const item=root.rankingPublications.find(x=>x.testId===testId&&x.attemptId===attemptId);return item?{rankingPublicationId:item.rankingPublicationId,testId:item.testId,attemptId:item.attemptId,officialAttemptId:item.officialAttemptId,publishedAt:item.publishedAt,actor:item.actor}:null;}
  return {officialize,getOfficialAttempt,listOfficialAttempts,preparePublication,publish,getPublication,reconcileAll};
}
module.exports={createOfficialAttemptService,OFFICIAL_STATES,REJECTED_STATES};
