'use strict';
const {createTest,createAssignment,createAttempt,createResult,createEvent,appendEvent,applyRevision,transitionTest,transitionAttempt}=require('./testModel');
const fs=require('fs'),path=require('path');
const {assertUuid,assertIso,assertTitleDescription,isUuid,validateTestConfiguration}=require('./testValidation');
const {validateOpsConfig}=require('../../client/maestro/tableRanges');
const {generateConfiguredQuestions,generateNumberSenseQuestions,answerQuestion,scoreFor,clone:cloneFlow}=require('./studentTestFlowService');
const {createProblemBankService}=require('./problemBankService');
const {examGradeMatches}=require('./gradeMatch');
function boundedElapsedMs(value){const elapsed=Number(value);return Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=3600000?Math.round(elapsed):null;}
function answerTimestamp(value){const at=typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;return Number.isFinite(at)&&at>=0?at:null;}
// Tolerancia de reloj por latencia de red al validar plazos con el reloj del servidor (A5).
const CLOCK_TOLERANCE_MS=10000;
const GLOBAL_TIMEOUT_TOLERANCE_MS=1000;
// Barrido de intentos huerfanos (M14): un intento abierto sin actividad durante este tiempo se cierra como incomplete.
const ORPHAN_STALE_MS=7*24*3600*1000;
const OPEN_ATTEMPT_STATES=['pending','started','in_progress','paused','disconnected','reconnected'];
function mergeLiveExamAnswers(questions,previousRows,incomingRows,{late=false,lateFor=null}={}){
 const byId=new Map((previousRows||[]).map(row=>[row.questionId,row]));
 for(const row of Array.isArray(incomingRows)?incomingRows:[]){
  if(!row||typeof row.questionId!=='string'||!row.questionId||!questions.some(question=>question.questionId===row.questionId))continue;
  if(row.status==='pending'&&(row.answer===null||row.answer===undefined)&&row.timeout!==true)continue;
  const prior=byId.get(row.questionId);
  if(prior)continue;
  if(row.status==='timeout'){byId.set(row.questionId,{questionId:row.questionId,answer:null,corrected:false,timeout:true,status:'timeout',elapsedMs:boundedElapsedMs(row.elapsedMs)});continue;}
  if(typeof lateFor==='function'?lateFor(row):late){byId.set(row.questionId,{questionId:row.questionId,answer:null,corrected:false,timeout:true,status:'timeout',late:true,elapsedMs:boundedElapsedMs(row.elapsedMs)});continue;}
  if(row.answer===null||row.answer===undefined)continue;
  const question=questions.find(item=>item.questionId===row.questionId);let corrected;
  try{corrected=answerQuestion(question,row.answer);}catch(_){continue;}
  const answeredAt=answerTimestamp(row.answeredAt);byId.set(row.questionId,{questionId:row.questionId,answer:cloneFlow(row.answer),corrected,timeout:false,status:corrected?'correct':'wrong',elapsedMs:boundedElapsedMs(row.elapsedMs),...(answeredAt!==null?{answeredAt}:{})});
 }
 return [...byId.values()];
}
// Conteos autoritativos: salen solo de las respuestas verificadas por el servidor; lo no respondido cuenta como timeout.
// Respaldos de purga (contienen respuestas de preguntas): se conservan solo los 5 mas recientes creados con este patron de nombre.
function pruneBackups(file,keep){try{const dir=path.dirname(file),prefix=path.basename(file)+'.',ok=n=>n.startsWith(prefix)&&n.endsWith('Z.bak')&&/^[0-9T-]+Z$/.test(n.slice(prefix.length,-4));const old=fs.readdirSync(dir).filter(ok).sort().slice(0,-keep);for(const n of old)try{fs.unlinkSync(path.join(dir,n));}catch(_){}}catch(_){}}
function tallyAnswers(total,answerRows){const rows=Array.isArray(answerRows)?answerRows:[];const correct=Math.min(total,rows.filter(row=>row.corrected===true&&row.timeout!==true).length),incorrect=Math.min(total-correct,rows.filter(row=>row.corrected===false&&row.timeout!==true).length);const rest=Math.max(0,total-correct-incorrect),timeout=Math.min(rest,rows.filter(row=>row.timeout===true).length);return {correct,incorrect,timeout,unanswered:rest-timeout};}
function compactFinishedProgress(progress){const summary={...(progress||{})};delete summary.questions;delete summary.answers;delete summary.problemRecovery;return summary;}
function buildLiveQuestionDetail(questions,answers){
 const byId=new Map((answers||[]).map(row=>[row.questionId,row]));const detail={};
 for(const question of questions||[]){
  const answer=byId.get(question.questionId);if(!answer)continue;
  const operation=question.op||'×';if(!detail[operation])detail[operation]=[];
  const mode=['individual','operations','problems'].includes(question.questionMode)?question.questionMode:'unclassified';
  detail[operation].push({questionId:question.questionId,operation,mode,activityMode:question.activityMode||null,digitLevel:question.digitLevel??null,numberSense:question.numberSense===true,problemKind:question.problemKind||null,answerMode:question.answerMode||null,table:question.table??null,a:question.a??null,b:question.b??null,dividend:question._divA??null,question:question.prompt||question.problem||question.text||`${question.a??''} ${operation} ${question.b??''}`.trim(),studentAnswer:mode==='operations'?null:(answer.answer??null),expectedAnswer:question.answer??null,status:answer.timeout===true||answer.status==='timeout'?'timeout':answer.corrected===true?'correct':'wrong',elapsedMs:boundedElapsedMs(answer.elapsedMs)});
 }
 return detail;
}
function createTestService({store,actor='admin',groupResolver=null,studentGradeResolver=null,clock=()=>Date.now(),problemBankService=createProblemBankService()}={}){
 if(!store)throw Error('store obligatorio');let root=store.load();const persist=()=>store.save(root);
 const LIVE_PROGRESS_PERSIST_INTERVAL_MS=10000,liveProgressPersistedAt=new Map();
 // Transaccion en memoria: si una operacion lanza (validacion o guardado), se restaura el almacen y el servicio sigue operativo.
 const SCHEDULE_PAST_TOLERANCE_MS=120000,SCHEDULE_MAX_YEARS_AHEAD=5;
 // Costo acotado: arrays copiados (membresia) + copia profunda de los objetos que se mutan in situ (pruebas, asignaciones, intentos abiertos y registros de las pruebas con intentos abiertos). Se restaura EN SITIO (misma referencia).
 const deepCopy=value=>typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
 const snapshotRoot=()=>{const open=new Set(root.attempts.filter(a=>OPEN_ATTEMPT_STATES.includes(a.status)).map(a=>a.testId));const snap={arrays:{},objs:[],scalars:{}};for(const key of Object.keys(root)){const value=root[key];if(Array.isArray(value)){snap.arrays[key]=value.slice();for(const item of value){if(!item||typeof item!=='object')continue;const hot=key==='tests'||key==='assignments'||(key==='attempts'?OPEN_ATTEMPT_STATES.includes(item.status):['results','officialAttempts','rankingPublications'].includes(key)&&open.has(item.testId));if(hot)snap.objs.push([item,deepCopy(item)]);}}else snap.scalars[key]=value;}return snap;};
 const restoreRoot=snap=>{for(const [item,copy] of snap.objs){for(const k of Object.keys(item))delete item[k];Object.assign(item,copy);}for(const key of Object.keys(root))delete root[key];for(const key of Object.keys(snap.arrays)){root[key]=snap.arrays[key];}Object.assign(root,snap.scalars);};
 const guarded=fn=>(...args)=>{const snap=snapshotRoot();try{return fn(...args);}catch(error){restoreRoot(snap);throw error;}};
 const assertConfigObject=value=>{if(value!==undefined&&(value===null||typeof value!=='object'||Array.isArray(value)))throw Error('configuration debe ser un objeto');};
 function activationSnapshot(configuration){
  const snapshot=clone(configuration||{}),problem=snapshot.problemConfig;
  if(Array.isArray(snapshot.modes)&&snapshot.modes.includes('problems')&&problem?.selectionMode==='selected')problem.frozenProblems=problemBankService.snapshot(problem.problemIds);
  if(Array.isArray(snapshot.modes)&&snapshot.modes.includes('individual')&&Array.isArray(snapshot.numberSenseConfig?.activities)&&snapshot.numberSenseConfig.activities.length)snapshot.numberSenseConfig.frozenQuestions=generateNumberSenseQuestions(snapshot.numberSenseConfig);
  return snapshot;
 }
 const timestamp=value=>{const raw=value===undefined?clock():value;const parsed=raw instanceof Date?raw.getTime():typeof raw==='number'?raw:Date.parse(raw);if(!Number.isFinite(parsed))throw Error('fecha de evaluación invalida');return parsed;};
 const isoInstant=value=>new Date(timestamp(value)).toISOString();
 const event=(testId,action,attemptId=null,metadata={},eventId)=>appendEvent(root,createEvent({eventId,testId,attemptId,actor,action,metadata}));
 function list(filters={}){evaluateAvailability();return root.tests.filter(t=>(!filters.status||t.status===filters.status)&&(!filters.creator||t.creator===filters.creator)).map(t=>({...t}));}
 function get(testId){assertUuid(testId,'testId');evaluateAvailability();const t=root.tests.find(x=>x.testId===testId);if(!t)throw Error('prueba no encontrada');return t;}
 function nextFolio(){const used=new Set(root.tests.map(item=>Number.parseInt(item.folio,10)).filter(Number.isInteger));let next=0;while(used.has(next))next++;return String(next).padStart(4,'0');}
 function evaluateAvailability(now){
  const at=timestamp(now),atIso=new Date(at).toISOString(),changed=[],activationErrors=[];
  for(const test of root.tests){
   if(test.availabilityOverride==='open'||test.availabilityOverride==='closed')continue;
   let target=null,reason=null;
   if(test.status==='scheduled'){
    const opens=Date.parse(test.startsAt||'');const closes=Date.parse(test.closesAt||'');
    if(Number.isFinite(closes)&&at>=closes){target='closed';reason='scheduled_close';}
    else if(Number.isFinite(opens)&&at>=opens){target='active';reason='scheduled_open';}
   }else if(['active','paused'].includes(test.status)){
    const closes=Date.parse(test.closesAt||'');if(Number.isFinite(closes)&&at>=closes){target='closed';reason='scheduled_close';}
   }
   if(!target||target===test.status)continue;
   let capturedConfiguration=null;
   if(target==='active'){
    try{capturedConfiguration=activationSnapshot(test.configuration);delete test.activationError;}
    catch(error){const message=`No se pudo activar la selección de problemas: ${error.message||'revisa los problemas guardados.'}`;if(test.activationError!==message){event(test.testId,'test_activation_blocked',null,{reason:message});activationErrors.push(test.testId);}test.activationError=message;continue;}
   }
   const previousStatus=test.status;transitionTest(test,target);test.updatedAt=atIso;
   if(target==='active')test.configurationSnapshot=capturedConfiguration;
   event(test.testId,target==='active'?'test_started':'test_closed',null,{source:'schedule',reason,evaluatedAt:atIso});
   changed.push({testId:test.testId,previousStatus,status:target,revision:test.revision});
  }
  if(changed.length||activationErrors.length){try{persist();}catch(_){/* la lectura no debe fallar por un error de escritura; se reintenta en el siguiente guardado */}}
  return {evaluatedAt:atIso,changed};
 }
 function create(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('cuerpo de prueba invalido');
  assertTitleDescription(undefined,input.description);assertConfigObject(input.configuration);
  let folio;if(input.folio!==undefined&&input.folio!==null&&input.folio!==''){if(typeof input.folio!=='string'||!/^\d{4}$/.test(input.folio))throw Error('folio invalido (4 digitos)');if(root.tests.some(item=>item.folio===input.folio))throw Error('folio ya asignado a otra prueba');folio=input.folio;}else folio=nextFolio();
  const creator='00000000-0000-4000-8000-000000000000';// M2: el creador lo fija el servidor (maestro/admin unico); se ignora input.creator.
  const t=createTest({folio,title:folio,description:input.description,configuration:input.configuration,creator,status:'draft'});root.tests.push(t);event(t.testId,'test_created');persist();return t;}
 function update(testId,revision,patch){if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('cuerpo de actualizacion invalido');assertTitleDescription(patch.title===null?undefined:patch.title,patch.description===null?undefined:patch.description);assertConfigObject(patch.configuration);const t=get(testId);if(t.status!=='draft')throw Error('prueba no editable');const configuration=patch.configuration===undefined?t.configuration:{...t.configuration,...patch.configuration,opsConfig:{...(t.configuration?.opsConfig||{}),...(patch.configuration?.opsConfig||{})}};validateTestConfiguration(configuration,{allowIncomplete:true});if(configuration.opsConfig)validateOpsConfig(configuration.opsConfig);const proposedAssignments=patch.assignments===undefined?root.assignments.filter(item=>item.testId===testId):buildAssignmentRows(testId,patch.assignments);assertAssignmentGradeCompatibility(testId,proposedAssignments,configuration);applyRevision(t,revision,{title:patch.title??t.title,description:patch.description??t.description,configuration});if(patch.assignments!==undefined){root.assignments=root.assignments.filter(item=>item.testId!==testId);root.assignments.push(...proposedAssignments);event(testId,'assignments_replaced',null,{assignmentCount:proposedAssignments.length});}event(t.testId,'test_updated');persist();return t;}
 function clone(value){return JSON.parse(JSON.stringify(value));}
 function assignedIdsForRows(testId,rows=root.assignments.filter(item=>item.testId===testId)){
  const ids=new Set();for(const assignment of rows){if(assignment.testId!==testId)continue;if(assignment.targetType==='student'&&assignment.accountPlayerId)ids.add(assignment.accountPlayerId);else if(assignment.targetType==='group'&&typeof groupResolver==='function'){const members=groupResolver(assignment.groupId);if(Array.isArray(members))members.forEach(id=>ids.add(id));}}
  return [...ids];
 }
 function registeredGrade(accountPlayerId){if(typeof studentGradeResolver!=='function')return null;try{const value=studentGradeResolver(accountPlayerId);return value==null?'':String(value);}catch(_){return '';}}
 function isEligible(testId,accountPlayerId,{requireActive=false}={}){
  const test=get(testId);if(requireActive&&test.status!=='active')return false;if(!isAssigned(testId,accountPlayerId))return false;
  if(typeof studentGradeResolver!=='function')return true;
  const grade=registeredGrade(accountPlayerId);if(!grade)return false;
  const config=test.configurationSnapshot||test.configuration||{};return examGradeMatches(config.grade||'',grade);
 }
 function listEligibleAccountPlayerIds(testId){return assignedIdsForRows(testId).filter(id=>isEligible(testId,id));}
 function sanitizeAssignmentItems(items){if(!Array.isArray(items)||items.length>500)throw Error('asignaciones invalidas');return items.map(item=>{if(!item||typeof item!=='object'||Array.isArray(item))throw Error('asignacion invalida');if(item.targetType==='student'){assertUuid(item.accountPlayerId,'accountPlayerId');return {targetType:'student',accountPlayerId:item.accountPlayerId};}if(item.targetType==='group'){if(typeof item.groupId!=='string'||!/^[A-Za-z0-9_.:-]{1,80}$/.test(item.groupId))throw Error('asignación inválida: groupId obligatorio (texto sin espacios, hasta 80 caracteres)');const row={targetType:'group',groupId:item.groupId};if(item.expandGroup===true)row.expandGroup=true;return row;}throw Error('targetType invalido');});}
 function buildAssignmentRows(testId,rawItems){const items=sanitizeAssignmentItems(rawItems);const explicitStudents=new Set(items.filter(item=>item?.targetType==='student'&&item.accountPlayerId).map(item=>item.accountPlayerId)),expanded=[],expandedStudents=new Set(explicitStudents);for(const item of items){if(item?.targetType==='group'&&item.expandGroup===true&&typeof groupResolver==='function'){const members=groupResolver(item.groupId);if(members===undefined)throw Error('grupo no encontrado');expanded.push({...item,expandGroup:undefined});for(const accountPlayerId of members)if(!expandedStudents.has(accountPlayerId)){expandedStudents.add(accountPlayerId);expanded.push({...item,targetType:'student',accountPlayerId,sourceGroupId:item.groupId,expandGroup:undefined});}}else expanded.push(item);}const seen=new Set();return expanded.map(item=>{const key=String(item.targetType)+':'+(item.targetType==='student'?item.accountPlayerId:item.groupId);if(seen.has(key))throw Error('asignacion repetida en la lista');seen.add(key);const prev=root.assignments.find(x=>x.testId===testId&&x.targetType===item.targetType&&(item.targetType==='student'?x.accountPlayerId===item.accountPlayerId:x.groupId===item.groupId));const assignment=createAssignment(prev?{...item,testId,assignmentId:prev.assignmentId,startsAt:prev.startsAt,closesAt:prev.closesAt,createdAt:prev.createdAt,revision:prev.revision,...(item.targetType==='student'&&prev.groupId?{groupId:prev.groupId}:{})}:{...item,testId});if(item.sourceGroupId)assignment.sourceGroupId=item.sourceGroupId;else if(prev&&item.targetType==='student'&&prev.sourceGroupId)assignment.sourceGroupId=prev.sourceGroupId;/* conserva de qué grupo viene un alumno ya asignado: el cliente no puede declararlo */return assignment;});}
 function incompatibleAssignedIds(testId,rows,configuration){if(typeof studentGradeResolver!=='function')return [];return assignedIdsForRows(testId,rows).filter(id=>{const grade=registeredGrade(id);return !grade||!examGradeMatches(configuration?.grade||'',grade);});}
 function assertAssignmentGradeCompatibility(testId,rows,configuration){if(typeof groupResolver==='function'&&rows.some(item=>item.testId===testId&&item.targetType==='group'&&groupResolver(item.groupId)===undefined))throw Error('grupo no encontrado');const incompatible=incompatibleAssignedIds(testId,rows,configuration);if(incompatible.length)throw Error(`asignaciones incompatibles con el grado de la prueba (${incompatible.length})`);return true;}
 function assertEligible(testId,accountPlayerId){if(typeof studentGradeResolver==='function'&&!isEligible(testId,accountPlayerId))throw Error('alumno no elegible para el grado de la prueba');}
 function duplicate(testId){const source=get(testId);const t=create({folio:nextFolio(),description:source.description,configuration:clone(source.configuration),creator:source.creator});const assignments=root.assignments.filter(x=>x.testId===testId).map(x=>createAssignment({...clone(x),assignmentId:undefined,testId:t.testId,createdAt:undefined,revision:1}));root.assignments.push(...assignments);event(t.testId,'test_duplicated',null,{sourceTestId:testId,assignmentCount:assignments.length});persist();return {test:t,assignments};}
 function listAssignments(testId){get(testId);return root.assignments.filter(a=>a.testId===testId).map(clone);}
 function listAssignedAccountPlayerIds(testId){get(testId);return assignedIdsForRows(testId);}
 function verifyPending(testId){
  const test=get(testId);
  if(!['active','paused'].includes(test.status))throw Error('prueba no activa');
  const unresolvedGroupAssignments=root.assignments.filter(item=>item.testId===testId&&item.targetType==='group'&&typeof groupResolver==='function'&&groupResolver(item.groupId)===undefined);
  const accountPlayerIds=listAssignedAccountPlayerIds(testId),students=[];let finished=0,closed=0,open=0,notStarted=0,ineligible=0,unrecovered=unresolvedGroupAssignments.length;
  for(const accountPlayerId of accountPlayerIds){
   if(!isEligible(testId,accountPlayerId)){
    ineligible++;students.push({accountPlayerId,attemptStatus:'ineligible',availabilityBlocked:true,eligible:false});continue;
   }
   const participantAttempts=root.attempts.filter(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId);
   const validFinished=participantAttempts.some(a=>a.status==='finished'&&!a.deletedAt&&root.results.some(r=>r.testId===testId&&r.attemptId===a.attemptId&&r.accountPlayerId===accountPlayerId&&r.complete===true));
   if(validFinished){finished++;continue;}
   const settlement=(root.rewardSettlements||[]).find(item=>item.testId===testId&&item.accountPlayerId===accountPlayerId&&['pending','completed'].includes(item.status));
   if(settlement){closed++;continue;}
   const liveAttempts=participantAttempts.filter(a=>!['deleted','restarted'].includes(a.status));
   const current=liveAttempts.filter(a=>!['finished','incomplete'].includes(a.status));
   if(current.length)open++;else if(!liveAttempts.length)notStarted++;
   const configuration=test.configurationSnapshot||test.configuration||{},maximum=[1,2,3].includes(Number(configuration.allowedAttempts))?Number(configuration.allowedAttempts):1,used=liveAttempts.filter(a=>['finished','incomplete'].includes(a.status)).length;
   const availabilityBlocked=!current.length&&used>=maximum;
   if(availabilityBlocked)unrecovered++;
   students.push({accountPlayerId,attemptStatus:current.at(-1)?.status||(!liveAttempts.length?'not_started':'incomplete'),availabilityBlocked,eligible:true});
  }
  event(testId,'pending_verified',null,{assigned:accountPlayerIds.length,finished,pending:students.filter(item=>item.eligible).length,ineligible,closed,unrecovered,paused:test.status==='paused'});
  persist();
  return {testStatus:test.status,assigned:accountPlayerIds.length,finished,pending:students.filter(item=>item.eligible).length,ineligible,open,notStarted,closed,unrecovered,unresolvedGroupAssignments:unresolvedGroupAssignments.map(item=>({groupId:item.groupId})),students};
 }
 function studentCanAccess(testId,accountPlayerId){
  const test=get(testId);if(!['active','paused','closed'].includes(test.status)||!isEligible(testId,accountPlayerId))return false;
  if((root.rewardSettlements||[]).some(item=>item.testId===testId&&item.accountPlayerId===accountPlayerId&&['pending','completed'].includes(item.status)))return false;
  const attempts=root.attempts.filter(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['deleted','restarted'].includes(a.status));
  if(attempts.some(a=>a.status==='finished'&&!a.deletedAt&&root.results.some(r=>r.testId===testId&&r.attemptId===a.attemptId&&r.accountPlayerId===accountPlayerId&&r.complete===true)))return false;
  const resumable=attempts.some(a=>['started','in_progress','disconnected','reconnected','paused'].includes(a.status));
  if(test.status==='closed')return resumable;
  if(attempts.some(a=>a.status==='paused'))return false;
  const inProgress=attempts.some(a=>['started','in_progress','disconnected','reconnected'].includes(a.status));
  if(inProgress)return true;
  const cfg=test.configurationSnapshot||test.configuration||{},maximum=[1,2,3].includes(Number(cfg.allowedAttempts))?Number(cfg.allowedAttempts):1;
  return attempts.filter(a=>['finished','incomplete'].includes(a.status)).length<maximum;
 }
 function schedule(testId,revision,{startsAt,closesAt,entryToleranceMinutes=0}={}){
  const t=get(testId);if(t.status!=='draft')throw Error('solo se pueden programar borradores');
  const explicitZone=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/i.test(value);
  if(!explicitZone(startsAt))throw Error('startsAt debe incluir zona horaria o desplazamiento ISO');
  if(closesAt!=null&&closesAt!==''&&!explicitZone(closesAt))throw Error('closesAt debe incluir zona horaria o desplazamiento ISO');
  const opening=isoInstant(startsAt),closing=closesAt?isoInstant(closesAt):null;
  if(closing&&Date.parse(closing)<=Date.parse(opening))throw Error('closesAt must follow startsAt');
  {const nowMs=timestamp(),maxYear=new Date(nowMs).getUTCFullYear()+SCHEDULE_MAX_YEARS_AHEAD;
   if(new Date(opening).getUTCFullYear()>maxYear||(closing&&new Date(closing).getUTCFullYear()>maxYear))throw Error('fecha fuera de rango: el año maximo permitido es '+maxYear);
   if(Date.parse(opening)<nowMs-SCHEDULE_PAST_TOLERANCE_MS)throw Error('startsAt ya paso (tolerancia de 2 minutos); elige una fecha futura o inicia la prueba manualmente');
   if(closing&&Date.parse(closing)<=nowMs)throw Error('closesAt ya paso');}
  if(!Number.isInteger(entryToleranceMinutes)||entryToleranceMinutes<0||entryToleranceMinutes>1440)throw Error('invalid tolerance');
  if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');
  validateTestConfiguration(t.configuration);if(t.configuration?.opsConfig)validateOpsConfig(t.configuration.opsConfig);
  const assignments=root.assignments.filter(item=>item.testId===testId);
  assertAssignmentGradeCompatibility(testId,assignments,t.configuration||{});
  if(!listEligibleAccountPlayerIds(testId).length)throw Error('asigna al menos un alumno elegible antes de programar');
  const scheduledAt=isoInstant();transitionTest(t,'scheduled');
  Object.assign(t,{startsAt:opening,closesAt:closing,scheduledAt,entryToleranceMinutes,availabilityOverride:null,revision,updatedAt:scheduledAt});
  event(testId,'test_scheduled',null,{startsAt:opening,closesAt:closing,entryToleranceMinutes,timezone:'UTC'});persist();
  evaluateAvailability(scheduledAt);return t;
 }
 function start(testId,revision,{now=isoInstant(),force=false}={}){
  const t=get(testId);const startedAt=isoInstant(now);if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');
  if(t.status==='scheduled'&&!force){const earliest=Date.parse(t.startsAt)-(t.entryToleranceMinutes||0)*60000;if(Date.parse(startedAt)<earliest)throw Error('start too early');}
  if(t.status==='closed'&&!force)throw Error('prueba cerrada a nuevos inicios');
  if(!['draft','scheduled','active','closed'].includes(t.status))throw Error('prueba no disponible para apertura manual');
  if(t.status==='active'&&t.availabilityOverride==='open')throw Error('la disponibilidad ya está abierta manualmente');
  if(['draft','scheduled'].includes(t.status)&&!t.configurationSnapshot){validateTestConfiguration(t.configuration);if(t.configuration?.opsConfig)validateOpsConfig(t.configuration.opsConfig);}
  if(typeof studentGradeResolver==='function'){const rows=root.assignments.filter(item=>item.testId===testId);assertAssignmentGradeCompatibility(testId,rows,t.configurationSnapshot||t.configuration||{});if(!listEligibleAccountPlayerIds(testId).length)throw Error('asigna al menos un alumno elegible');}
  const capturedConfiguration=t.configurationSnapshot||activationSnapshot(t.configuration);
  if(t.status!=='active')transitionTest(t,'active');
  t.availabilityOverride='open';t.revision=revision;t.updatedAt=startedAt;t.configurationSnapshot=capturedConfiguration;delete t.activationError;
  event(testId,'test_started',null,{startedAt,source:'manual',availabilityOverride:'open'});persist();return t;
 }
 function unschedule(testId,revision){const t=get(testId);if(t.status!=='scheduled')throw Error('solo se puede retirar la programación de una prueba programada');if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');transitionTest(t,'draft');Object.assign(t,{startsAt:null,closesAt:null,scheduledAt:null,entryToleranceMinutes:0,availabilityOverride:null,configurationSnapshot:null,revision,updatedAt:isoInstant()});event(testId,'test_unscheduled');persist();return t;}
 function pause(testId,revision){const t=get(testId);if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');if(t.status==='closed'){for(const a of root.attempts.filter(x=>x.testId===testId&&x.status==='in_progress')){freezeProgress(a);transitionAttempt(a,'paused');}t.revision=revision;t.updatedAt=isoInstant();event(testId,'test_paused',null,{availabilityClosed:true});persist();return t;}transitionTest(t,'paused');t.revision=revision;t.updatedAt=isoInstant();for(const a of root.attempts.filter(x=>x.testId===testId&&x.status==='in_progress')){freezeProgress(a);transitionAttempt(a,'paused');}event(testId,'test_paused');persist();return t;}
 function resume(testId,revision){const t=get(testId);if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');if(typeof studentGradeResolver==='function'){const config=t.configurationSnapshot||t.configuration||{};assertAssignmentGradeCompatibility(testId,root.assignments.filter(item=>item.testId===testId),config);if(!listEligibleAccountPlayerIds(testId).length)throw Error('asigna al menos un alumno elegible');}const paused=root.attempts.filter(x=>x.testId===testId&&x.status==='paused'&&x.origin!=='teacher'&&isEligible(testId,x.accountPlayerId));if(t.status==='closed'&&!paused.length)throw Error('no hay intentos pausados para reanudar después del cierre');const resumedAt=isoInstant();if(t.status!=='closed'){transitionTest(t,'active');t.availabilityOverride='open';}t.revision=revision;t.updatedAt=resumedAt;for(const a of paused){transitionAttempt(a,'in_progress');a.progress={...(a.progress||{}),timeSavedAt:resumedAt};}event(testId,'test_resumed',null,{availabilityClosed:t.status==='closed'});persist();return t;}
 function close(testId,revision){const t=get(testId);if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');if(!['scheduled','active','paused'].includes(t.status))throw Error('prueba no se puede cerrar');transitionTest(t,'closed');t.availabilityOverride='closed';t.revision=revision;t.updatedAt=isoInstant();event(testId,'test_closed',null,{source:'manual',availabilityOverride:'closed',existingAttemptsMayContinue:true});persist();return t;}
 function finish(testId,revision){const t=get(testId);if(revision<=t.revision)throw Error('stale revision');transitionTest(t,'finished');t.revision=revision;t.updatedAt=new Date().toISOString();event(testId,'test_finished');persist();return t;}
 function finishLegacy(testId,revision,reason){const t=get(testId);if(t.status!=='draft')throw Error('solo se pueden cerrar borradores historicos');if(revision<=t.revision)throw Error('stale revision');t.status='finished';t.revision=revision;t.updatedAt=new Date().toISOString();event(testId,'test_finished',null,{legacyRecovery:true,reason:String(reason||'').trim()});persist();return t;}
 function archive(testId,revision){const t=get(testId);if(t.status!=='finished')throw Error('solo se pueden archivar pruebas finalizadas');if(t.archivedAt)throw Error('la prueba ya esta archivada');if(revision!==undefined&&(!Number.isInteger(revision)||revision<=t.revision))throw Error('stale revision');t.archivedAt=new Date().toISOString();t.revision=(revision||t.revision+1);t.updatedAt=t.archivedAt;event(testId,'test_archived');persist();return t;}
 function restore(testId,revision){const t=get(testId);if(t.status!=='finished'||!t.archivedAt)throw Error('solo se pueden restaurar pruebas finalizadas archivadas');if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');t.archivedAt=null;t.revision=revision;t.updatedAt=isoInstant();event(testId,'test_restored_to_history');persist();return t;}
 function deleteDraft(testId,revision){
  const t=get(testId);if(t.status!=='draft')throw Error('solo se pueden eliminar borradores');
  if(!Number.isInteger(revision)||revision<=t.revision)throw Error('stale revision');
  if(root.attempts.some(item=>item.testId===testId)||root.results.some(item=>item.testId===testId)||
     (root.officialAttempts||[]).some(item=>item.testId===testId)||(root.rankingPublications||[]).some(item=>item.testId===testId)||
     (root.rewardSettlements||[]).some(item=>item.testId===testId))throw Error('el borrador tiene intentos o registros derivados y no se puede eliminar');
  const audit={title:t.title,folio:t.folio,revision,deletedAt:isoInstant()};
  root.assignments=root.assignments.filter(item=>item.testId!==testId);
  root.checkpoints=root.checkpoints.filter(item=>item.testId!==testId);
  root.events=root.events.filter(item=>item.testId!==testId);
  root.tests=root.tests.filter(item=>item.testId!==testId);
  event(testId,'test_draft_deleted',null,audit);persist();return {testId,deleted:true,audit};
 }
 function deleteFinishedTests(){
  const removedTests=root.tests.filter(test=>test.status==='finished');
  if(!removedTests.length)return {deletedTests:0,deletedAttempts:0,deletedResults:0,orphanedOfficialAttempts:0,backupFile:null};
  let backupFile=null;
  try{if(typeof store.flushSync==='function')store.flushSync();if(store.file&&fs.existsSync(store.file)){backupFile=`${store.file}.${isoInstant().replace(/[:.]/g,'-')}.bak`;fs.copyFileSync(store.file,backupFile,fs.constants.COPYFILE_EXCL);pruneBackups(store.file,5);}}catch(error){throw Error(`no se pudo crear el respaldo previo a la purga: ${error.message}`);}
  const testIds=new Set(removedTests.map(test=>test.testId));
  const attemptIds=new Set(root.attempts.filter(attempt=>testIds.has(attempt.testId)).map(attempt=>attempt.attemptId));
  const countAndKeep=(key,predicate)=>{if(!Array.isArray(root[key]))return 0;const before=root[key].length;root[key]=root[key].filter(item=>!predicate(item));return before-root[key].length;};
  const deletedAttempts=countAndKeep('attempts',item=>testIds.has(item.testId));
  const deletedResults=countAndKeep('results',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('tests',item=>testIds.has(item.testId));
  countAndKeep('assignments',item=>testIds.has(item.testId));
  countAndKeep('checkpoints',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('events',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  // Published ranking snapshots and settled rewards outlive the test library record.
  let orphanedOfficialAttempts=0;
  if(Array.isArray(root.officialAttempts)){const orphanedAt=isoInstant();root.officialAttempts=root.officialAttempts.map(item=>{if(!item||item.orphaned||!(testIds.has(item.testId)||attemptIds.has(item.attemptId)))return item;orphanedOfficialAttempts++;return {...item,orphaned:true,orphanedAt,orphanReason:'test_purged'};});}
  persist();
  return {deletedTests:removedTests.length,deletedAttempts,deletedResults,orphanedOfficialAttempts,backupFile:backupFile?path.basename(backupFile):null};
 }
 function cancel(testId,revision){const t=get(testId);if(revision<=t.revision)throw Error('stale revision');transitionTest(t,'cancelled');t.revision=revision;t.updatedAt=new Date().toISOString();event(testId,'test_cancelled');persist();return t;}
 function examProjection(testId){const t=get(testId);if(t.status!=='active')return null;const c=t.configurationSnapshot||t.configuration,problemConfig=c.problemConfig?clone(c.problemConfig):null;if(problemConfig)delete problemConfig.frozenProblems;return {testId:t.testId,grade:c.grade||'',tables:Array.isArray(c.tables)?clone(c.tables):[],op:c.op||'mult',ops:Array.isArray(c.ops)?clone(c.ops):[],opsConfig:c.opsConfig?clone(c.opsConfig):null,modes:Array.isArray(c.modes)?clone(c.modes):['individual'],operationsModeConfig:c.operationsModeConfig?clone(c.operationsModeConfig):{},problemConfig,timeLimit:Number(c.timeLimit)||0,timePerQuestion:Number(c.timePerQuestion)||0,questionTimeSeconds:Number(c.questionTimeSeconds)||Number(c.timePerQuestion)||0,enableTimePerQuestion:c.enableTimePerQuestion,enableTotalTime:c.enableTotalTime,totalTimeSeconds:Number(c.totalTimeSeconds)||0,modeTiming:c.modeTiming?clone(c.modeTiming):null,total:Number(c.total)||20,allowedAttempts:[1,2,3].includes(Number(c.allowedAttempts))?Number(c.allowedAttempts):1,answerMode:['options','write','voice'].includes(c.answerMode)?c.answerMode:'options',startedAt:Date.parse(t.scheduledAt||t.updatedAt)};}
 function isAssigned(testId,accountPlayerId,groupId){return root.assignments.some(a=>a.testId===testId&&((a.targetType==='student'&&a.accountPlayerId===accountPlayerId)||(a.targetType==='group'&&((typeof studentGradeResolver!=='function'&&a.groupId===groupId)||(typeof groupResolver==='function'&&Array.isArray(groupResolver(a.groupId))&&groupResolver(a.groupId).includes(accountPlayerId))))));}
 function listAttempts(testId,filters={}){get(testId);return root.attempts.filter(a=>a.testId===testId&&(!filters.accountPlayerId||a.accountPlayerId===filters.accountPlayerId)&&(!filters.status||a.status===filters.status)).map(a=>clone(a));}
 function freezeProgress(a,at=timestamp()){const p=a.progress||{},saved=Date.parse(p.timeSavedAt||at),elapsed=Math.max(0,at-(Number.isFinite(saved)?saved:at));if(p.timeSavedAt){if(Number.isFinite(Number(p.serverActiveMs)))p.serverActiveMs=Number(p.serverActiveMs)+elapsed;p.timeLeft=Math.max(0,(Number(p.timeLeft)||0)-elapsed/1000);p.questionElapsedMs=Math.max(0,(Number(p.questionElapsedMs)||0)+elapsed);p.globalRemainingMs=Math.max(0,(Number(p.globalRemainingMs)||0)-elapsed);const mode=p.currentActivityMode||p.currentQuestionMode,setting=a.configurationSnapshot?.modeTiming?.[mode];if(setting?.type==='mode'&&p.modeRemainingMs&&Number.isFinite(Number(p.modeRemainingMs[mode])))p.modeRemainingMs[mode]=Math.max(0,Number(p.modeRemainingMs[mode])-elapsed);}p.timeSavedAt=new Date(at).toISOString();a.progress=p;}
 // Reloj del servidor (A5): tiempo ACTIVO acumulado del intento (sin pausas ni desconexiones). null = intento antiguo sin contador.
 function activeElapsedMs(a,at){const p=a.progress||{};if(!Number.isFinite(Number(p.serverActiveMs)))return null;let ms=Number(p.serverActiveMs);if(['started','in_progress','reconnected'].includes(a.status)&&p.timeSavedAt){const saved=Date.parse(p.timeSavedAt);if(Number.isFinite(saved))ms+=Math.max(0,at-saved);}return ms;}
 function attemptConfig(a,test){return a?.configurationSnapshot||test.configurationSnapshot||test.configuration||{};}
 function globalLimitMs(c){return c.enableTotalTime&&Number(c.totalTimeSeconds)>0?Number(c.totalTimeSeconds)*1000:0;}
 function perQuestionLimitMs(c){return c.enableTimePerQuestion===true?(Number(c.questionTimeSeconds)||Number(c.timePerQuestion)||Number(c.timeLimit)||0)*1000:0;}
 function isLate(a,test,at){const active=activeElapsedMs(a,at),limit=globalLimitMs(attemptConfig(a,test));return active!==null&&limit>0&&active>limit+CLOCK_TOLERANCE_MS;}
// Plazo POR RESPUESTA: usa `answeredAt` solo si cae dentro de la ventana plausible entre el último guardado y la recepción; si falta o no cuadra, aplica el plazo conservador del servidor.
 function rowLateFn(a,test,at,messageLate){const limit=globalLimitMs(attemptConfig(a,test)),active=activeElapsedMs(a,at),saved=Date.parse(a.progress?.timeSavedAt||'');return row=>{if(!limit||active===null)return false;const raw=row?.answeredAt,ts=typeof raw==='number'?raw:typeof raw==='string'?Date.parse(raw):NaN;if(!Number.isFinite(ts)||ts>at+CLOCK_TOLERANCE_MS||(Number.isFinite(saved)&&ts<saved-CLOCK_TOLERANCE_MS))return messageLate;return ts>at+(limit-active)+CLOCK_TOLERANCE_MS;};}
 function liveExamScore(answerRows,questions,configuration){const cfg=configuration||{},rows=Array.isArray(questions)?questions:[],total=rows.length,multiplier=Math.max(1,Number(cfg.multiplier)||1),globalLimit=globalLimitMs(cfg),questionMap=new Map(rows.map(question=>[question.questionId,question]));return (answerRows||[]).reduce((sum,row)=>{if(row.corrected!==true||row.timeout===true)return sum;const question=questionMap.get(row.questionId),mode=question?.activityMode||question?.questionMode,setting=cfg.modeTiming?.[mode],type=setting?.type||(setting?.enabled===false?'none':'question');let budget=0;if(type==='question')budget=(Number(setting?.questionSeconds)||Number(setting?.seconds)||0)*1000;else if(type==='mode'){const seconds=Number(setting?.modeSeconds)||Number(setting?.seconds)||0,count=rows.filter(item=>(item.activityMode||item.questionMode)===mode).length;budget=count?seconds*1000/count:0;}if(!budget)budget=perQuestionLimitMs(cfg)||(globalLimit>0?globalLimit/Math.max(1,total):0);const elapsed=Number(row.serverElapsedMs),base=budget>0&&Number.isFinite(elapsed)?Math.round(10+90*Math.max(0,Math.min(1,1-elapsed/budget))):50;return sum+Math.round(base*multiplier/5)*5;},0);}
 function reconnectForLive(attempt,at){transitionAttempt(attempt,'reconnected');transitionAttempt(attempt,'in_progress');attempt.progress={...(attempt.progress||{}),timeSavedAt:new Date(at).toISOString()};event(attempt.testId,'attempt_reconnected',attempt.attemptId,{source:'live_exam'});}
 function findStudentAttempt(testId,attemptId,accountPlayerId){assertUuid(testId,'testId');assertUuid(attemptId,'attemptId');assertUuid(accountPlayerId,'accountPlayerId');const a=root.attempts.find(x=>x.testId===testId&&x.attemptId===attemptId&&x.accountPlayerId===accountPlayerId);if(!a)throw Error('intento no encontrado');return a;}
 function getStudentAttempt(testId,attemptId,accountPlayerId){const a=findStudentAttempt(testId,attemptId,accountPlayerId),test=get(testId);assertEligible(testId,accountPlayerId);if(test.status==='closed'&&!['started','in_progress','disconnected','reconnected','paused','finished'].includes(a.status))throw Error('intento no disponible después del cierre');return a;}
 function participantSettlement(testId,accountPlayerId){return (root.rewardSettlements||[]).find(item=>item.testId===testId&&item.accountPlayerId===accountPlayerId&&['pending','completed'].includes(item.status));}
 function openAttempts(testId,accountPlayerId){return root.attempts.filter(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['finished','incomplete','deleted','restarted'].includes(a.status));}
 function latestFinishedAttempt(testId,accountPlayerId){const rows=root.attempts.filter(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&a.status==='finished');return rows.at(-1)||null;}
 function createStudentAttempt({testId,accountPlayerId,studentSnapshot,groupId}){
  const test=get(testId);assertUuid(accountPlayerId,'accountPlayerId');if(!isAssigned(testId,accountPlayerId,groupId))throw Error('alumno no asignado');assertEligible(testId,accountPlayerId);
  if(participantSettlement(testId,accountPlayerId))throw Error('participacion cerrada por aprobacion de recompensas');
  const prior=root.attempts.filter(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['deleted','restarted'].includes(a.status));
  const resumable=prior.find(a=>['started','in_progress','disconnected','reconnected','paused'].includes(a.status));
  if(test.status==='closed'){if(resumable)return resumable;throw Error('disponibilidad cerrada para nuevos inicios');}
  if(test.status!=='active')throw Error('prueba no disponible');
  if(resumable)return resumable;
  const pending=prior.find(a=>a.status==='pending');if(pending)return pending;
  const snapshot=clone(test.configurationSnapshot||test.configuration);const maximum=[1,2,3].includes(Number(snapshot.allowedAttempts))?Number(snapshot.allowedAttempts):1;
  if(prior.length>=maximum){const exhausted=Error('se agotaron los intentos permitidos (ya existe el maximo de intentos)');exhausted.status=409;throw exhausted;}
  const questions=generateConfiguredQuestions(snapshot);const attempt=createAttempt({testId,accountPlayerId,parentAttemptId:prior.at(-1)?.attemptId||null,configurationSnapshot:snapshot,progress:{studentSnapshot:clone(studentSnapshot||{}),questions,answers:[],currentIndex:0,correct:0,incorrect:0,score:0,totalQuestions:questions.length}});root.attempts.push(attempt);event(testId,'attempt_created',attempt.attemptId);persist();return attempt;
 }
 function startStudentAttempt(attemptId,accountPlayerId,groupId,expectedTestId){
  assertUuid(attemptId,'attemptId');assertUuid(accountPlayerId,'accountPlayerId');const a=root.attempts.find(x=>x.attemptId===attemptId&&x.accountPlayerId===accountPlayerId);if(!a||expectedTestId&&a.testId!==expectedTestId)throw Error('intento no encontrado');
  const test=get(a.testId);if(!isAssigned(a.testId,accountPlayerId,groupId))throw Error('alumno no asignado');assertEligible(a.testId,accountPlayerId);
  if(participantSettlement(a.testId,accountPlayerId))throw Error('participacion cerrada por aprobacion de recompensas');
  if(a.status==='paused')throw Error('intento pausado por el docente');
  if(test.status==='closed'&&!['started','in_progress','disconnected','reconnected'].includes(a.status))throw Error('el intento pendiente no se puede iniciar después del cierre');
  if(!['active','closed'].includes(test.status))throw Error('prueba no disponible');
  if(a.status==='pending'){transitionAttempt(a,'started');transitionAttempt(a,'in_progress');a.startedAt=a.updatedAt;a.progress={...(a.progress||{}),serverActiveMs:0,timeSavedAt:isoInstant()};event(a.testId,'attempt_started',a.attemptId);persist();}
  else if(a.status==='disconnected'){transitionAttempt(a,'reconnected');transitionAttempt(a,'in_progress');a.progress={...(a.progress||{}),timeSavedAt:isoInstant()};event(a.testId,'attempt_reconnected',a.attemptId);persist();}
  else if(a.status==='started'){transitionAttempt(a,'in_progress');if(!Number.isFinite(Number(a.progress?.serverActiveMs)))a.progress={...(a.progress||{}),serverActiveMs:0,timeSavedAt:isoInstant()};persist();}
  return a;
 }
 function answerStudentQuestion({testId,attemptId,accountPlayerId,questionId,answer,eventId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId),test=get(testId);if(!['active','closed'].includes(test.status))throw Error('prueba no activa');assertEligible(testId,accountPlayerId);if(!['in_progress','reconnected'].includes(a.status))throw Error('intento no activo');if(eventId){const prior=root.events.find(item=>item.eventId===eventId);if(prior){if(prior.attemptId!==attemptId||prior.action!=='answer_submitted'||prior.metadata.questionId!==questionId||JSON.stringify(prior.metadata.answer)!==JSON.stringify(answer))throw Error('eventId contradictorio');return {attempt:a,duplicate:true,correct:prior.metadata.correct};}assertUuid(eventId,'eventId');}const p=a.progress||{};const questions=Array.isArray(p.questions)?p.questions:[];const index=Number.isInteger(p.currentIndex)?p.currentIndex:0;const question=questions.find(item=>item.questionId===questionId);if(!question)throw Error('pregunta no encontrada');if(!Array.isArray(p.answers))p.answers=[];if(p.answers.some(item=>item.questionId===questionId))throw Error('pregunta ya respondida');const at=timestamp(),activeNow=activeElapsedMs(a,at),cfg=attemptConfig(a,test),gl=globalLimitMs(cfg),ql=perQuestionLimitMs(cfg);const late=activeNow!==null&&((gl>0&&activeNow>gl+CLOCK_TOLERANCE_MS)||(ql>0&&activeNow-(Number(p.lastAnswerActiveMs)||0)>ql+CLOCK_TOLERANCE_MS));const correct=late?false:answerQuestion(question,answer);if(late){p.answers.push({questionId,answer:null,corrected:false,timeout:true,status:'timeout',late:true});p.timeout=Number(p.timeout||0)+1;}else{p.answers.push({questionId,answer,corrected:correct});p.correct=Number(p.correct||0)+(correct?1:0);p.incorrect=Number(p.incorrect||0)+(correct?0:1);}if(activeNow!==null){p.serverActiveMs=activeNow;p.timeSavedAt=new Date(at).toISOString();p.lastAnswerActiveMs=activeNow;}p.score=scoreFor(p.correct,a.configurationSnapshot?.multiplier);p.currentIndex=Math.min(index+1,questions.length);a.progress=p;a.revision++;a.updatedAt=isoInstant();event(a.testId,'answer_submitted',a.attemptId,{eventId,questionId,answer,correct,...(late?{timedOut:true}:{})},eventId);persist();return {attempt:a,duplicate:false,correct,...(late?{timeout:true}:{})};}
 function disconnectStudentAttempt({testId,attemptId,accountPlayerId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId);assertEligible(testId,accountPlayerId);if(a.status==='in_progress'){freezeProgress(a);transitionAttempt(a,'disconnected');persist();}return a;}
 function reconnectStudentAttempt({testId,attemptId,accountPlayerId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId);assertEligible(testId,accountPlayerId);if(a.status==='disconnected'){transitionAttempt(a,'reconnected');transitionAttempt(a,'in_progress');a.progress={...(a.progress||{}),timeSavedAt:isoInstant()};}persist();return a;}
 function finishStudentAttempt({testId,attemptId,accountPlayerId,eventId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId);assertEligible(testId,accountPlayerId);const existing=root.results.find(item=>item.attemptId===attemptId);if(existing)return {attempt:a,result:existing,duplicate:true};if(!['in_progress','reconnected'].includes(a.status))throw Error('intento no finalizable');if(eventId){const prior=root.events.find(item=>item.eventId===eventId);if(prior){if(prior.attemptId!==attemptId||prior.action!=='attempt_finished')throw Error('eventId contradictorio');return {attempt:a,result:root.results.find(item=>item.attemptId===attemptId),duplicate:true};}assertUuid(eventId,'eventId');}transitionAttempt(a,'finished');a.finishedAt=a.updatedAt;const p=a.progress||{},qs=Array.isArray(p.questions)?p.questions:[];let total=qs.length||Number(p.totalQuestions)||0,tally={correct:Number(p.correct)||0,incorrect:Number(p.incorrect)||0,timeout:Number(p.timeout)||0};if(qs.length){const rows=Array.isArray(p.answers)?p.answers.slice():[],seen=new Set(rows.map(row=>row.questionId));for(const q of qs)if(!seen.has(q.questionId))rows.push({questionId:q.questionId,answer:null,corrected:false,timeout:true,status:'timeout'});p.answers=rows;tally=tallyAnswers(total,rows);}const score=scoreFor(tally.correct,a.configurationSnapshot?.multiplier);Object.assign(p,{correct:tally.correct,incorrect:tally.incorrect,timeout:tally.timeout,score,totalQuestions:total,currentIndex:total});a.progress=p;const result=createResult({testId,attemptId,accountPlayerId,score,correct:tally.correct,incorrect:tally.incorrect,timeout:tally.timeout,total,complete:true,breakdown:{multiplier:a.configurationSnapshot?.multiplier||1}});root.results.push(result);event(testId,'attempt_finished',attemptId,{eventId,resultId:result.resultId},eventId);persist();return {attempt:a,result,duplicate:false};}
 function normalizeProblemRecoveryState(value,questions,currentIndex,answerRows){
  const question=questions?.[currentIndex];
  if(!value||value.phase!=='solve'||question?.questionMode!=='problems'||question?.problemKind!=='complete'||!question.questionId||!question.problemId||value.questionId!==question.questionId||value.problemId!==question.problemId||value.chosenOperation!==question.op)return null;
  if(value.operationCorrect!==undefined&&typeof value.operationCorrect!=='boolean')return null;
  if(value.selectedOperation!==undefined&&(typeof value.selectedOperation!=='string'||!value.selectedOperation.trim()))return null;
  if(answerRows.some(answer=>answer.questionId===question.questionId))return null;
  const selectedOperation=String(value.selectedOperation??question.op).trim().slice(0,80),normalized=selectedOperation.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
  const aliases={'+':['+','suma','sumar','adicion'],'\u2212':['\u2212','-','resta','restar','sustraccion'],'\u00d7':['\u00d7','x','multiplicacion','multiplicar'],'\u00f7':['\u00f7','division','dividir']};
  const operationCorrect=(aliases[question.op]||[]).some(alias=>alias===selectedOperation||alias===normalized);
  if(value.operationCorrect!==undefined&&value.operationCorrect!==operationCorrect)return null;
  if(operationCorrect&&selectedOperation!==question.op)return null;
  const cursor=Number(value.cursor),savedAt=Number(value.savedAt),problemElapsedMs=Number(value.problemElapsedMs);
  return {questionId:question.questionId,problemId:question.problemId,phase:'solve',chosenOperation:question.op,selectedOperation,operationCorrect,cursor:Number.isInteger(cursor)?Math.max(0,Math.min(100,cursor)):0,entryValue:String(value.entryValue??'').replace(/[^0-9]/g,'').slice(0,12),stepHadError:Array.isArray(value.stepHadError)?value.stepHadError.slice(0,32).map(Boolean):[],problemElapsedMs:Number.isFinite(problemElapsedMs)?Math.max(0,Math.min(86400000,problemElapsedMs)):0,savedAt:Number.isFinite(savedAt)?savedAt:0};
 }
 function recordLiveExamProgress({testId,accountPlayerId,studentSnapshot,message}={}){
  const test=get(testId);assertUuid(accountPlayerId,'accountPlayerId');
  if(!['active','closed'].includes(test.status)||!isEligible(testId,accountPlayerId))return {attempt:null,duplicate:true,ignored:true,reason:test.status==='paused'?'paused':'closed'};
  const examStartedAt=message?.examStartedAt;if(!examStartedAt)return {attempt:null,duplicate:false};
  const at=timestamp(),now=new Date(at).toISOString();let attempt=root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&a.progress?.examStartedAt===examStartedAt);
  if(!attempt)attempt=root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['finished','incomplete','deleted','restarted'].includes(a.status));
  if(test.status==='closed'&&(!attempt||!['started','in_progress','disconnected','reconnected'].includes(attempt.status)))return {attempt:null,duplicate:true,ignored:true,reason:'closed'};
  // Senal explicita para que el cliente reintente (paused) o sepa que ya no hay nada que enviar (closed).
  if(attempt&&attempt.status==='paused')return {attempt,duplicate:true,ignored:true,reason:'paused'};
  if(attempt&&['finished','incomplete','deleted','restarted'].includes(attempt.status))return {attempt,duplicate:true,ignored:true,reason:'closed'};
  // Sin intento abierto: no se crea otro si el alumno ya agoto los intentos permitidos (evita intentos huerfanos tras entregar).
  if(!attempt){const cfg=test.configurationSnapshot||test.configuration||{},maximum=[1,2,3].includes(Number(cfg.allowedAttempts))?Number(cfg.allowedAttempts):1;if(root.attempts.filter(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&['finished','incomplete'].includes(a.status)).length>=maximum)return {attempt:null,duplicate:true,ignored:true,reason:'closed'};}
  // M11: un intento desconectado del MISMO alumno que vuelve a enviar avance se considera reconectado.
  const wasDisconnected=attempt?.status==='disconnected';if(wasDisconnected)reconnectForLive(attempt,at);
  const snapshot=attempt?.configurationSnapshot||test.configurationSnapshot||test.configuration||{};
  const questions=attempt?.progress?.questions||generateConfiguredQuestions(snapshot);
  const previous=Array.isArray(attempt?.progress?.answers)?attempt.progress.answers:[];const answers=new Map(previous.map(row=>[row.questionId,row]));const prior=attempt?.progress||{};
  const activeNow=attempt?(activeElapsedMs(attempt,at)??0):0,late=attempt?isLate(attempt,test,at):false,lateFor=attempt?rowLateFn(attempt,test,at,late):(()=>false);
  const incoming=Array.isArray(message?.examQuestions)?message.examQuestions:[],newSubmitted=incoming.filter(row=>row&&typeof row.questionId==='string'&&!answers.has(row.questionId)&&(row.status==='timeout'||(row.answer!==null&&row.answer!==undefined))),lastAnswerActiveMs=Number(prior.lastAnswerActiveMs)||0,serverElapsedForBatch=newSubmitted.length?Math.max(0,activeNow-lastAnswerActiveMs)/newSubmitted.length:0;
  for(const row of incoming){
   if(!row||typeof row.questionId!=='string'||answers.has(row.questionId)||(row.status==='pending'&&(row.answer===null||row.answer===undefined)&&row.timeout!==true))continue;
   const index=questions.findIndex(question=>question.questionId===row.questionId);if(index<0)continue;
   const rowLate=row.status!=='timeout'&&lateFor(row);if(row.status==='timeout'||rowLate){answers.set(row.questionId,{questionId:row.questionId,answer:null,corrected:false,timeout:true,status:'timeout',...(rowLate?{late:true}:{}),elapsedMs:boundedElapsedMs(row.elapsedMs),serverElapsedMs:serverElapsedForBatch});continue;}
   if(row.answer===null||row.answer===undefined)continue;
   let corrected;try{corrected=answerQuestion(questions[index],row.answer);}catch(_){continue;}
   const answeredAt=answerTimestamp(row.answeredAt);answers.set(row.questionId,{questionId:row.questionId,answer:cloneFlow(row.answer),corrected,timeout:false,status:corrected?'correct':'wrong',elapsedMs:boundedElapsedMs(row.elapsedMs),serverElapsedMs:serverElapsedForBatch,...(answeredAt!==null?{answeredAt}:{})});
  }
  const answerRows=[...answers.values()],correct=answerRows.filter(row=>row.corrected===true&&row.timeout!==true).length,incorrect=answerRows.filter(row=>row.corrected===false&&!row.timeout).length,timeout=answerRows.filter(row=>row.timeout===true).length;
  const reportedIndex=Math.max(0,Number(message?.qIndex??message?.currentIndex)||0),answeredIndex=questions.reduce((max,q,index)=>answers.has(q.questionId)?Math.max(max,index+1):max,0);
  const priorTime=Number(prior.timeLeft),reportedTime=Math.max(0,Number(message?.timeLeft)||0),priorGlobal=Number(prior.globalRemainingMs),reportedGlobal=Math.max(0,Number(message?.globalRemainingMs)||0);
  const reportedModeRemaining=message?.modeRemainingMs&&typeof message.modeRemainingMs==='object'?message.modeRemainingMs:{};
  const modeRemainingMs={...(prior.modeRemainingMs||{})};for(const mode of ['individual','operations','problems','number-writing','number-reading']){const value=Number(reportedModeRemaining[mode]),setting=(attempt?.configurationSnapshot||test.configurationSnapshot||test.configuration||{}).modeTiming?.[mode],configured=setting?.type==='mode'?(Number(setting.modeSeconds)||Number(setting.seconds)||0)*1000:0;if(setting?.type==='mode'&&Number.isFinite(value)&&value>=0){const bounded=Math.min(configured,value);modeRemainingMs[mode]=Number.isFinite(Number(modeRemainingMs[mode]))?Math.min(Number(modeRemainingMs[mode]),bounded):bounded;}}
  const currentIndex=Math.min(questions.length,Math.max(Number(prior.currentIndex)||0,reportedIndex,answeredIndex));
  const currentQuestionMode=['individual','operations','problems'].includes(message?.currentQuestionMode)?message.currentQuestionMode:questions[Math.min(questions.length-1,Math.max(0,reportedIndex))]?.questionMode||prior.currentQuestionMode||null;
  const currentActivityMode=questions[Math.min(questions.length-1,Math.max(0,reportedIndex))]?.activityMode||null;
  const problemRecovery=normalizeProblemRecoveryState(message?.problemRecovery===undefined?prior.problemRecovery:message.problemRecovery,questions,currentIndex,answerRows);
  // A1: el puntaje lo calcula el servidor (correct verificadas x multiplicador); el score del cliente se ignora.
  const progress={...prior,studentSnapshot:clone(studentSnapshot||{}),examStartedAt,currentIndex,totalQuestions:questions.length,correct,incorrect,timeout,score:liveExamScore(answerRows,questions,snapshot),questions,answers:answerRows,serverActiveMs:activeNow,...(newSubmitted.length?{lastAnswerActiveMs:activeNow}:{}),timeLeft:prior.timeSavedAt&&priorTime>0?Math.min(priorTime,reportedTime):reportedTime,questionElapsedMs:Math.max(Number(prior.questionElapsedMs)||0,Number(message?.questionElapsedMs)||0),globalRemainingMs:prior.timeSavedAt&&priorGlobal>0?Math.min(priorGlobal,reportedGlobal):reportedGlobal,modeRemainingMs,currentQuestionMode,currentActivityMode,problemRecovery,timeSavedAt:now};
  const isNewAttempt=!attempt;
  if(!attempt){attempt=createAttempt({testId,accountPlayerId,status:'in_progress',origin:'live_exam',configurationSnapshot:clone(snapshot),startedAt:new Date(Number(examStartedAt)).toISOString(),updatedAt:now,progress});root.attempts.push(attempt);event(testId,'attempt_created',attempt.attemptId,{origin:'live_exam',live:true});}
  else{attempt.progress=progress;attempt.updatedAt=now;attempt.revision++;}
  const lastPersistedAt=liveProgressPersistedAt.get(attempt.attemptId)||Date.parse(prior.timeSavedAt||'')||0;
  if(!lastPersistedAt||wasDisconnected||newSubmitted.length||at-lastPersistedAt>=LIVE_PROGRESS_PERSIST_INTERVAL_MS){
   // Un intento nuevo o reconectado agrega eventos: se guarda completo. El avance normal va a la bitácora.
   if(isNewAttempt||wasDisconnected||!store.saveAttempt)persist();else store.saveAttempt(attempt);
   liveProgressPersistedAt.set(attempt.attemptId,at);
  }
  return {attempt,duplicate:false};
 }
 function recordLiveExamResult({testId,accountPlayerId,studentSnapshot,message}={}){
  const test=get(testId);assertUuid(accountPlayerId,'accountPlayerId');if(!['active','closed'].includes(test.status)||!isEligible(testId,accountPlayerId))return {attempt:null,result:null,duplicate:true,ignored:true,reason:test.status==='paused'?'paused':'closed'};
  const existing=root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&a.progress?.examStartedAt===message?.examStartedAt)||root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['finished','incomplete','deleted','restarted'].includes(a.status));
  if(test.status==='closed'&&(!existing||!['started','in_progress','disconnected','reconnected'].includes(existing.status)))return {attempt:null,result:null,duplicate:true,ignored:true,reason:'closed'};
  // M13: sin un intento previo con preguntas generadas por el servidor no se acepta ningun resultado.
  if(!existing)return {attempt:null,result:null,duplicate:false,ignored:true,reason:'no_attempt'};
  const prior=root.results.find(item=>item.attemptId===existing.attemptId);if(prior)return {attempt:existing,result:prior,duplicate:true};
  if(['deleted','restarted','finished','incomplete'].includes(existing.status))return {attempt:existing,result:null,duplicate:true,ignored:true,reason:'closed'};
  if(existing.status==='paused')return {attempt:existing,result:null,duplicate:true,ignored:true,reason:'paused'};
  const questions=Array.isArray(existing.progress?.questions)?existing.progress.questions:[];
  if(!questions.length)return {attempt:existing,result:null,duplicate:false,ignored:true,reason:'no_server_questions'};
  const completed=message?.finished!==false,total=Number(message?.total)||0,expectedTotal=questions.length;
  const at=timestamp(),now=new Date(at).toISOString();
  // M11: resultado de un intento desconectado del mismo alumno que ya volvio: se reconecta y se acepta.
  if(existing.status==='disconnected')reconnectForLive(existing,at);
  // A5: lo que llegue fuera del plazo global (reloj del servidor, descontando pausas/desconexion) cuenta como timeout.
  const late=isLate(existing,test,at),activeNow=activeElapsedMs(existing,at),lateFor=rowLateFn(existing,test,at,late);
  const configuredGlobalLimit=globalLimitMs(attemptConfig(existing,test));
  const verifiedGlobalTimeout=message?.finishReason==='global_timeout'&&configuredGlobalLimit>0&&activeNow!==null&&activeNow+GLOBAL_TIMEOUT_TOLERANCE_MS>=configuredGlobalLimit;
  if(completed&&total!==expectedTotal&&!verifiedGlobalTimeout)return {attempt:existing,result:null,duplicate:false,ignored:true,premature:true,reason:'premature',expectedTotal,reportedTotal:total};
  existing.status=completed?'finished':'incomplete';existing.revision++;existing.finishedAt=now;existing.updatedAt=now;
  let answers=mergeLiveExamAnswers(questions,existing.progress?.answers,message?.examQuestions,{late,lateFor});
  if(completed){const seen=new Set(answers.map(row=>row.questionId));answers=answers.concat(questions.filter(q=>!seen.has(q.questionId)).map(q=>({questionId:q.questionId,answer:null,corrected:false,timeout:true,status:'timeout',elapsedMs:null})));}
  // A1: contadores y puntaje salen solo de las respuestas verificadas por el servidor, acotados a 0..total.
  const {correct,incorrect,timeout,unanswered}=tallyAnswers(expectedTotal,answers),score=liveExamScore(answers,questions,existing.configurationSnapshot||{});
  const clientDuration=Number(message?.durationMs);let duration=Number.isFinite(clientDuration)&&clientDuration>=0?Math.min(Math.round(clientDuration),86400000):null;
  if(activeNow!==null&&activeNow>0)duration=duration===null?Math.round(activeNow):Math.min(Math.max(duration,Math.round(activeNow)-120000),Math.round(activeNow)+CLOCK_TOLERANCE_MS);
  duration=duration||0;
  const modeRemainingMs=message?.modeRemainingMs&&typeof message.modeRemainingMs==='object'?message.modeRemainingMs:existing.progress?.modeRemainingMs||{};
  existing.progress={...(existing.progress||{}),studentSnapshot:clone(studentSnapshot||existing.progress?.studentSnapshot||{}),currentIndex:expectedTotal,totalQuestions:expectedTotal,correct,incorrect,timeout,unanswered,score,answers,modeRemainingMs,...(activeNow!==null?{serverActiveMs:activeNow}:{}),timeSavedAt:now};
  const result=createResult({testId,attemptId:existing.attemptId,accountPlayerId,score,correct,incorrect,timeout,total:expectedTotal,complete:completed,duration,breakdown:{multiplier:existing.configurationSnapshot?.multiplier||1,scoring:'server-verified-speed-v1'},stepErrors:Array.isArray(message?.stepErrors)?cloneFlow(message.stepErrors.slice(0,200)):[]});
  result.unanswered=unanswered;result.progress=clone(existing.progress);
  result.modeTiming=clone(existing.configurationSnapshot?.modeTiming||{});result.globalTimeLimitSeconds=Number(existing.configurationSnapshot?.enableTotalTime?existing.configurationSnapshot?.totalTimeSeconds:existing.configurationSnapshot?.timeLimit)||0;result.modeTimeRemainingMs=clone(modeRemainingMs);
  result.questionDetail=buildLiveQuestionDetail(questions,answers);
  // Las respuestas completas y la clave quedan una sola vez en questionDetail para la revisión docente;
  // el intento cerrado conserva solo el resumen que necesitan libreta, ranking y supervisión.
  existing.progress=compactFinishedProgress(existing.progress);result.progress=compactFinishedProgress(result.progress);
  result.stepDetail=message?.stepDetail&&typeof message.stepDetail==='object'?cloneFlow(message.stepDetail):{};
  result.problemResults=message?.problemResults&&typeof message.problemResults==='object'?cloneFlow(message.problemResults):null;
  root.results.push(result);event(testId,completed?'attempt_finished':'attempt_incomplete',existing.attemptId,{resultId:result.resultId,origin:'live_exam',...(verifiedGlobalTimeout?{reason:'global_timeout'}:{})});persist();liveProgressPersistedAt.delete(existing.attemptId);return {attempt:existing,result,duplicate:false};
 }
 // M14: cierra como incomplete los intentos abiertos huerfanos. Umbral conservador: pruebas finalizadas/canceladas (o inexistentes) cierran todo;
 // en cualquier otro estado solo los intentos started/in_progress/disconnected/reconnected sin actividad durante ORPHAN_STALE_MS (7 dias).
 // Nunca toca intentos pausados por el docente ni pendientes de una prueba vigente, y no genera resultado ni puntos.
 function sweepOrphanAttempts({now=timestamp(),staleMs=ORPHAN_STALE_MS}={}){
  const at=typeof now==='number'?now:Date.parse(now),iso=new Date(at).toISOString();let count=0;
  for(const a of root.attempts){
   if(!OPEN_ATTEMPT_STATES.includes(a.status))continue;
   const test=root.tests.find(item=>item.testId===a.testId),over=!test||['finished','cancelled'].includes(test.status);
   let stale=false;if(!over&&['started','in_progress','disconnected','reconnected'].includes(a.status)){const last=Math.max(Date.parse(a.updatedAt)||0,Date.parse(a.progress?.timeSavedAt||'')||0);stale=last>0&&at-last>staleMs;}
   if(!over&&!stale)continue;
   const previous=a.status;a.status='incomplete';a.revision++;a.finishedAt=iso;a.updatedAt=iso;a.progress={...(a.progress||{}),orphanedAt:iso};
   event(a.testId,'attempt_incomplete',a.attemptId,{origin:a.origin||null,reason:over?'orphan_test_over':'orphan_stale',previousStatus:previous});count++;
  }
  if(count)persist();return count;
 }
 function finishActiveExamAttempts(testId,{reason='exam_stopped'}={}){const test=get(testId);const now=new Date().toISOString();const active=new Set(['pending','started','in_progress','paused','disconnected','reconnected']);const finished=[];for(const attempt of root.attempts.filter(item=>item.testId===testId&&item.origin==='live_exam'&&active.has(item.status)&&isEligible(testId,item.accountPlayerId))){const prior=root.results.find(item=>item.attemptId===attempt.attemptId);if(prior){attempt.status='finished';attempt.finishedAt=attempt.finishedAt||now;finished.push({attempt,result:prior,duplicate:true});continue;}const snapshot=attempt.configurationSnapshot||test.configurationSnapshot||test.configuration||{};const questions=Array.isArray(attempt.progress?.questions)&&attempt.progress.questions.length?attempt.progress.questions:generateConfiguredQuestions(snapshot);const progress=attempt.progress||{};const answers=Array.isArray(progress.answers)?progress.answers.slice():[];const correct=Math.max(0,Number(progress.correct)||answers.filter(answer=>answer.corrected===true).length);const incorrect=Math.max(0,Number(progress.incorrect)||answers.filter(answer=>answer.corrected===false&&!answer.timeout).length);const knownAnswered=Math.min(questions.length,Math.max(answers.length,Number(progress.currentIndex)||0));const answeredIds=new Set(answers.map(answer=>answer.questionId));let remainingCorrect=Math.max(0,correct-answers.filter(answer=>answer.corrected===true).length);let remainingIncorrect=Math.max(0,incorrect-answers.filter(answer=>answer.corrected===false&&!answer.timeout).length);for(let index=0;index<knownAnswered;index+=1){const question=questions[index];if(!question||answeredIds.has(question.questionId))continue;const synthetic=remainingCorrect>0?{questionId:question.questionId,corrected:true}:remainingIncorrect>0?{questionId:question.questionId,corrected:false}:{questionId:question.questionId,timeout:true,status:'timeout'};if(synthetic.corrected===true)remainingCorrect-=1;else if(synthetic.corrected===false)remainingIncorrect-=1;answers.push(synthetic);answeredIds.add(question.questionId);}for(const question of questions){if(!answeredIds.has(question.questionId))answers.push({questionId:question.questionId,timeout:true,status:'timeout'});}const timeout=Math.max(0,questions.length-correct-incorrect);const total=questions.length||Number(progress.totalQuestions)||correct+incorrect+timeout;const score=Number(progress.score)||scoreFor(correct,snapshot.multiplier);transitionAttempt(attempt,'finished');attempt.finishedAt=now;attempt.progress={...progress,questions,answers,currentIndex:total,totalQuestions:total,correct,incorrect,timeout,score};const result=createResult({testId,attemptId:attempt.attemptId,accountPlayerId:attempt.accountPlayerId,score,correct,incorrect,timeout,total,complete:true,duration:attempt.startedAt?Math.max(0,Date.parse(now)-Date.parse(attempt.startedAt)):0,breakdown:{multiplier:snapshot.multiplier||1,reason}});root.results.push(result);event(testId,'attempt_finished',attempt.attemptId,{resultId:result.resultId,origin:'live_exam',reason,timeout});finished.push({attempt,result,duplicate:false});}if(finished.length)persist();return finished;}
 function replaceAssignmentsWithGroups(testId,items,{revision}={}){const test=get(testId);if(['cancelled','finished','closed'].includes(test.status))throw Error('prueba no asignable');if(revision!==undefined&&revision!==null)applyRevision(test,revision,{});// M3: revision opcional (compatibilidad); si viene y no es posterior a la actual -> 409.
 const next=buildAssignmentRows(testId,items);assertAssignmentGradeCompatibility(testId,next,test.configurationSnapshot||test.configuration||{});if(['active','paused'].includes(test.status)){const keep=new Set(assignedIdsForRows(testId,next)),removed=assignedIdsForRows(testId).filter(id=>!keep.has(id)&&openAttempts(testId,id).length);if(removed.length)throw Error(`asignacion no editable: ${removed.length} alumno(s) retirado(s) tienen un intento abierto; espera a que terminen`);}root.assignments=root.assignments.filter(item=>item.testId!==testId);root.assignments.push(...next);event(testId,'assignments_replaced',null,{assignmentCount:next.length,groupExpansion:items.some(item=>item?.targetType==='group'&&item.expandGroup===true)});persist();return next;}
 function canApproveRewards({testId,attemptId,accountPlayerId}){const test=get(testId);if(test.status!=='finished')throw Error('la prueba debe detenerse antes de aprobar recompensas');const a=findStudentAttempt(testId,attemptId,accountPlayerId),latest=latestFinishedAttempt(testId,accountPlayerId);if(a.status!=='finished'||!latest||latest.attemptId!==attemptId)throw Error('solo se puede aprobar el ultimo intento terminado');if(openAttempts(testId,accountPlayerId).length)throw Error('el alumno tiene un intento abierto');if(participantSettlement(testId,accountPlayerId)?.status==='completed')throw Error('la participacion ya fue cerrada');return a;}
 function recoverAfterRestart({now=Date.now()}={}){const timestamp=new Date(now).toISOString();let count=0;for(const a of root.attempts.filter(item=>item.status==='in_progress')){a.progress={...(a.progress||{}),timeSavedAt:timestamp};transitionAttempt(a,'disconnected');count++;}const swept=sweepOrphanAttempts({now});if(count&&!swept)persist();return count;}
 function prepareForShutdown({now=Date.now()}={}){let count=0;for(const a of root.attempts.filter(item=>item.status==='in_progress')){freezeProgress(a,now);transitionAttempt(a,'disconnected');count++;}if(count)persist();return count;}
 // Compatibilidad: los callers antiguos conservan la semántica del checkpoint de reinicio.
 function recoverDisconnectedAttempts(options){return recoverAfterRestart(options);}
 const tx=guarded;
 return {create:tx(create),list,get,update:tx(update),duplicate:tx(duplicate),replaceAssignments:tx(replaceAssignmentsWithGroups),listAssignments,listAssignedAccountPlayerIds,listEligibleAccountPlayerIds,isEligible,verifyPending,studentCanAccess,evaluateAvailability,schedule:tx(schedule),unschedule:tx(unschedule),start:tx(start),pause:tx(pause),resume:tx(resume),close:tx(close),finish:tx(finish),finishLegacy:tx(finishLegacy),archive:tx(archive),restore:tx(restore),deleteDraft:tx(deleteDraft),deleteFinishedTests:tx(deleteFinishedTests),cancel:tx(cancel),examProjection,isAssigned,listAttempts,createStudentAttempt:tx(createStudentAttempt),startStudentAttempt:tx(startStudentAttempt),getStudentAttempt,assertStudentEligible:assertEligible,answerStudentQuestion:tx(answerStudentQuestion),disconnectStudentAttempt:tx(disconnectStudentAttempt),reconnectStudentAttempt:tx(reconnectStudentAttempt),finishStudentAttempt:tx(finishStudentAttempt),recordLiveExamProgress:tx(recordLiveExamProgress),recordLiveExamResult:tx(recordLiveExamResult),finishActiveExamAttempts:tx(finishActiveExamAttempts),canApproveRewards,latestFinishedAttempt,openAttempts,recoverAfterRestart,sweepOrphanAttempts:tx(sweepOrphanAttempts),prepareForShutdown,recoverDisconnectedAttempts};
}
module.exports={createTestService};
