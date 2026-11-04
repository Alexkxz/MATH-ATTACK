'use strict';
const {createTest,createAssignment,createAttempt,createResult,createEvent,appendEvent,applyRevision,transitionTest,transitionAttempt}=require('./testModel');
const {assertUuid,assertIso,validateTestConfiguration}=require('./testValidation');
const {validateOpsConfig}=require('../../client/maestro/tableRanges');
const {generateConfiguredQuestions,answerQuestion,scoreFor,clone:cloneFlow}=require('./studentTestFlowService');
const {examGradeMatches}=require('./gradeMatch');
function createTestService({store,actor='admin',groupResolver=null,studentGradeResolver=null,clock=()=>Date.now()}={}){
 if(!store)throw Error('store obligatorio');let root=store.load();const persist=()=>store.save(root);
 const timestamp=value=>{const raw=value===undefined?clock():value;const parsed=raw instanceof Date?raw.getTime():typeof raw==='number'?raw:Date.parse(raw);if(!Number.isFinite(parsed))throw Error('fecha de evaluación invalida');return parsed;};
 const isoInstant=value=>new Date(timestamp(value)).toISOString();
 const event=(testId,action,attemptId=null,metadata={},eventId)=>appendEvent(root,createEvent({eventId,testId,attemptId,actor,action,metadata}));
 function list(filters={}){evaluateAvailability();return root.tests.filter(t=>(!filters.status||t.status===filters.status)&&(!filters.creator||t.creator===filters.creator)).map(t=>({...t}));}
 function get(testId){assertUuid(testId,'testId');evaluateAvailability();const t=root.tests.find(x=>x.testId===testId);if(!t)throw Error('prueba no encontrada');return t;}
 function nextFolio(){const used=new Set(root.tests.filter(item=>!item.archivedAt).map(item=>Number.parseInt(item.folio,10)).filter(Number.isInteger));let next=0;while(used.has(next))next++;return String(next).padStart(4,'0');}
 function evaluateAvailability(now){
  const at=timestamp(now),atIso=new Date(at).toISOString(),changed=[];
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
   const previousStatus=test.status;transitionTest(test,target);test.updatedAt=atIso;
   if(target==='active')test.configurationSnapshot=clone(test.configuration);
   event(test.testId,target==='active'?'test_started':'test_closed',null,{source:'schedule',reason,evaluatedAt:atIso});
   changed.push({testId:test.testId,previousStatus,status:target,revision:test.revision});
  }
  if(changed.length)persist();
  return {evaluatedAt:atIso,changed};
 }
 function create(input){const folio=input.folio||nextFolio();const creator=input.creator||'00000000-0000-4000-8000-000000000000';const t=createTest({...input,folio,title:folio,creator,status:'draft'});root.tests.push(t);event(t.testId,'test_created');persist();return t;}
 function update(testId,revision,patch){const t=get(testId);if(t.status!=='draft')throw Error('prueba no editable');const configuration=patch.configuration===undefined?t.configuration:{...t.configuration,...patch.configuration,opsConfig:{...(t.configuration?.opsConfig||{}),...(patch.configuration?.opsConfig||{})}};validateTestConfiguration(configuration,{allowIncomplete:true});if(configuration.opsConfig)validateOpsConfig(configuration.opsConfig);const proposedAssignments=patch.assignments===undefined?root.assignments.filter(item=>item.testId===testId):buildAssignmentRows(testId,patch.assignments);assertAssignmentGradeCompatibility(testId,proposedAssignments,configuration);applyRevision(t,revision,{title:patch.title??t.title,description:patch.description??t.description,configuration});if(patch.assignments!==undefined){root.assignments=root.assignments.filter(item=>item.testId!==testId);root.assignments.push(...proposedAssignments);event(testId,'assignments_replaced',null,{assignmentCount:proposedAssignments.length});}event(t.testId,'test_updated');persist();return t;}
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
 function buildAssignmentRows(testId,items){if(!Array.isArray(items)||items.length>500)throw Error('asignaciones invalidas');const explicitStudents=new Set(items.filter(item=>item?.targetType==='student'&&item.accountPlayerId).map(item=>item.accountPlayerId)),expanded=[],expandedStudents=new Set(explicitStudents);for(const item of items){if(item?.targetType==='group'&&item.expandGroup===true&&typeof groupResolver==='function'){const members=groupResolver(item.groupId);if(members===undefined)throw Error('grupo no encontrado');expanded.push({...item,expandGroup:undefined});for(const accountPlayerId of members)if(!expandedStudents.has(accountPlayerId)){expandedStudents.add(accountPlayerId);expanded.push({...item,targetType:'student',accountPlayerId,sourceGroupId:item.groupId,expandGroup:undefined});}}else expanded.push(item);}const seen=new Set();return expanded.map(item=>{const key=String(item.targetType)+':'+(item.targetType==='student'?item.accountPlayerId:item.groupId);if(seen.has(key))throw Error('asignacion duplicada');seen.add(key);const assignment=createAssignment({...item,testId});if(item.sourceGroupId)assignment.sourceGroupId=item.sourceGroupId;return assignment;});}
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
  if(typeof studentGradeResolver==='function'){const rows=root.assignments.filter(item=>item.testId===testId);assertAssignmentGradeCompatibility(testId,rows,t.configurationSnapshot||t.configuration||{});if(!listEligibleAccountPlayerIds(testId).length)throw Error('asigna al menos un alumno elegible');}
  if(t.status!=='active')transitionTest(t,'active');
  t.availabilityOverride='open';t.revision=revision;t.updatedAt=startedAt;t.configurationSnapshot=t.configurationSnapshot||clone(t.configuration);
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
  if(!removedTests.length)return {deletedTests:0,deletedAttempts:0,deletedResults:0};
  const testIds=new Set(removedTests.map(test=>test.testId));
  const attemptIds=new Set(root.attempts.filter(attempt=>testIds.has(attempt.testId)).map(attempt=>attempt.attemptId));
  const countAndKeep=(key,predicate)=>{if(!Array.isArray(root[key]))return 0;const before=root[key].length;root[key]=root[key].filter(item=>!predicate(item));return before-root[key].length;};
  const deletedAttempts=countAndKeep('attempts',item=>testIds.has(item.testId));
  const deletedResults=countAndKeep('results',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('tests',item=>testIds.has(item.testId));
  countAndKeep('assignments',item=>testIds.has(item.testId));
  countAndKeep('checkpoints',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('events',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('officialAttempts',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('rankingPublications',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  countAndKeep('rewardSettlements',item=>testIds.has(item.testId)||attemptIds.has(item.attemptId));
  persist();
  return {deletedTests:removedTests.length,deletedAttempts,deletedResults};
 }
 function cancel(testId,revision){const t=get(testId);if(revision<=t.revision)throw Error('stale revision');transitionTest(t,'cancelled');t.revision=revision;t.updatedAt=new Date().toISOString();event(testId,'test_cancelled');persist();return t;}
 function examProjection(testId){const t=get(testId);if(t.status!=='active')return null;const c=t.configurationSnapshot||t.configuration;return {testId:t.testId,grade:c.grade||'',tables:Array.isArray(c.tables)?clone(c.tables):[],op:c.op||'mult',ops:Array.isArray(c.ops)?clone(c.ops):[],opsConfig:c.opsConfig?clone(c.opsConfig):null,timeLimit:Number(c.timeLimit)||0,total:Number(c.total)||20,allowedAttempts:[1,2,3].includes(Number(c.allowedAttempts))?Number(c.allowedAttempts):1,answerMode:['options','write','voice'].includes(c.answerMode)?c.answerMode:'options',startedAt:Date.parse(t.scheduledAt||t.updatedAt)};}
 function isAssigned(testId,accountPlayerId,groupId){return root.assignments.some(a=>a.testId===testId&&((a.targetType==='student'&&a.accountPlayerId===accountPlayerId)||(a.targetType==='group'&&((typeof studentGradeResolver!=='function'&&a.groupId===groupId)||(typeof groupResolver==='function'&&Array.isArray(groupResolver(a.groupId))&&groupResolver(a.groupId).includes(accountPlayerId))))));}
 function listAttempts(testId,filters={}){get(testId);return root.attempts.filter(a=>a.testId===testId&&(!filters.accountPlayerId||a.accountPlayerId===filters.accountPlayerId)&&(!filters.status||a.status===filters.status)).map(a=>clone(a));}
 function freezeProgress(a,at=Date.now()){const p=a.progress||{},saved=Date.parse(p.timeSavedAt||at),elapsed=Math.max(0,at-(Number.isFinite(saved)?saved:at));if(p.timeSavedAt){p.timeLeft=Math.max(0,(Number(p.timeLeft)||0)-elapsed/1000);p.questionElapsedMs=Math.max(0,(Number(p.questionElapsedMs)||0)+elapsed);p.globalRemainingMs=Math.max(0,(Number(p.globalRemainingMs)||0)-elapsed);}p.timeSavedAt=new Date(at).toISOString();a.progress=p;}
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
  if(prior.length>=maximum)throw Error('se agotaron los intentos permitidos');
  const questions=generateConfiguredQuestions(snapshot);const attempt=createAttempt({testId,accountPlayerId,parentAttemptId:prior.at(-1)?.attemptId||null,configurationSnapshot:snapshot,progress:{studentSnapshot:clone(studentSnapshot||{}),questions,answers:[],currentIndex:0,correct:0,incorrect:0,score:0,totalQuestions:questions.length}});root.attempts.push(attempt);event(testId,'attempt_created',attempt.attemptId);persist();return attempt;
 }
 function startStudentAttempt(attemptId,accountPlayerId,groupId,expectedTestId){
  assertUuid(attemptId,'attemptId');assertUuid(accountPlayerId,'accountPlayerId');const a=root.attempts.find(x=>x.attemptId===attemptId&&x.accountPlayerId===accountPlayerId);if(!a||expectedTestId&&a.testId!==expectedTestId)throw Error('intento no encontrado');
  const test=get(a.testId);if(!isAssigned(a.testId,accountPlayerId,groupId))throw Error('alumno no asignado');assertEligible(a.testId,accountPlayerId);
  if(participantSettlement(a.testId,accountPlayerId))throw Error('participacion cerrada por aprobacion de recompensas');
  if(a.status==='paused')throw Error('intento pausado por el docente');
  if(test.status==='closed'&&!['started','in_progress','disconnected','reconnected'].includes(a.status))throw Error('el intento pendiente no se puede iniciar después del cierre');
  if(!['active','closed'].includes(test.status))throw Error('prueba no disponible');
  if(a.status==='pending'){transitionAttempt(a,'started');transitionAttempt(a,'in_progress');a.startedAt=a.updatedAt;event(a.testId,'attempt_started',a.attemptId);persist();}
  else if(a.status==='disconnected'){transitionAttempt(a,'reconnected');transitionAttempt(a,'in_progress');a.progress={...(a.progress||{}),timeSavedAt:isoInstant()};event(a.testId,'attempt_reconnected',a.attemptId);persist();}
  else if(a.status==='started'){transitionAttempt(a,'in_progress');persist();}
  return a;
 }
 function answerStudentQuestion({testId,attemptId,accountPlayerId,questionId,answer,eventId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId),test=get(testId);if(!['active','closed'].includes(test.status))throw Error('prueba no activa');assertEligible(testId,accountPlayerId);if(!['in_progress','reconnected'].includes(a.status))throw Error('intento no activo');if(eventId){const prior=root.events.find(item=>item.eventId===eventId);if(prior){if(prior.attemptId!==attemptId||prior.action!=='answer_submitted'||prior.metadata.questionId!==questionId||String(prior.metadata.answer)!==String(answer))throw Error('eventId contradictorio');return {attempt:a,duplicate:true,correct:prior.metadata.correct};}assertUuid(eventId,'eventId');}const p=a.progress||{};const questions=Array.isArray(p.questions)?p.questions:[];const index=Number.isInteger(p.currentIndex)?p.currentIndex:0;const question=questions.find(item=>item.questionId===questionId);if(!question)throw Error('pregunta no encontrada');if(!Array.isArray(p.answers))p.answers=[];if(p.answers.some(item=>item.questionId===questionId))throw Error('pregunta ya respondida');const correct=answerQuestion(question,answer);p.answers.push({questionId,answer,corrected:correct});p.correct=Number(p.correct||0)+(correct?1:0);p.incorrect=Number(p.incorrect||0)+(correct?0:1);p.score=scoreFor(p.correct,a.configurationSnapshot?.multiplier);p.currentIndex=Math.min(index+1,questions.length);a.progress=p;a.revision++;a.updatedAt=isoInstant();event(a.testId,'answer_submitted',a.attemptId,{eventId,questionId,answer,correct},eventId);persist();return {attempt:a,duplicate:false,correct};}
 function disconnectStudentAttempt({testId,attemptId,accountPlayerId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId);assertEligible(testId,accountPlayerId);if(a.status==='in_progress'){freezeProgress(a);transitionAttempt(a,'disconnected');persist();}return a;}
 function reconnectStudentAttempt({testId,attemptId,accountPlayerId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId);assertEligible(testId,accountPlayerId);if(a.status==='disconnected'){transitionAttempt(a,'reconnected');transitionAttempt(a,'in_progress');}persist();return a;}
 function finishStudentAttempt({testId,attemptId,accountPlayerId,eventId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId);assertEligible(testId,accountPlayerId);const existing=root.results.find(item=>item.attemptId===attemptId);if(existing)return {attempt:a,result:existing,duplicate:true};if(!['in_progress','reconnected'].includes(a.status))throw Error('intento no finalizable');if(eventId){const prior=root.events.find(item=>item.eventId===eventId);if(prior){if(prior.attemptId!==attemptId||prior.action!=='attempt_finished')throw Error('eventId contradictorio');return {attempt:a,result:root.results.find(item=>item.attemptId===attemptId),duplicate:true};}assertUuid(eventId,'eventId');}transitionAttempt(a,'finished');a.finishedAt=a.updatedAt;const p=a.progress||{};const result=createResult({testId,attemptId,accountPlayerId,score:p.score,correct:p.correct,incorrect:p.incorrect,total:p.totalQuestions,complete:true,breakdown:{multiplier:a.configurationSnapshot?.multiplier||1}});root.results.push(result);event(testId,'attempt_finished',attemptId,{eventId,resultId:result.resultId},eventId);persist();return {attempt:a,result,duplicate:false};}
 function recordLiveExamProgress({testId,accountPlayerId,studentSnapshot,message}={}){
  const test=get(testId);assertUuid(accountPlayerId,'accountPlayerId');
  if(!['active','closed'].includes(test.status)||!isEligible(testId,accountPlayerId))return {attempt:null,duplicate:true,ignored:true};
  const examStartedAt=message?.examStartedAt;if(!examStartedAt)return {attempt:null,duplicate:false};
  const now=new Date().toISOString();let attempt=root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&a.progress?.examStartedAt===examStartedAt);
  if(!attempt)attempt=root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['finished','incomplete','deleted','restarted'].includes(a.status));
  if(test.status==='closed'&&(!attempt||!['started','in_progress','disconnected','reconnected'].includes(attempt.status)))return {attempt:null,duplicate:true,ignored:true};
  if(attempt&&['paused','disconnected','finished','incomplete','deleted','restarted'].includes(attempt.status))return {attempt,duplicate:true,ignored:true};
  const snapshot=attempt?.configurationSnapshot||test.configurationSnapshot||test.configuration||{};
  const questions=attempt?.progress?.questions||generateConfiguredQuestions(snapshot);
  const previous=Array.isArray(attempt?.progress?.answers)?attempt.progress.answers:[];const answers=new Map(previous.map(row=>[row.questionId,row]));
  const incoming=Array.isArray(message?.examQuestions)?message.examQuestions:[];
  for(const row of incoming){
   if(!row||typeof row.questionId!=='string'||answers.has(row.questionId)||row.status==='pending')continue;
   const index=questions.findIndex(question=>question.questionId===row.questionId);if(index<0)continue;
   if(row.status==='timeout'){answers.set(row.questionId,{questionId:row.questionId,answer:null,corrected:false,timeout:true,status:'timeout'});continue;}
   if(row.answer===null||row.answer===undefined)continue;
   let corrected;try{corrected=answerQuestion(questions[index],row.answer);}catch(_){continue;}
   answers.set(row.questionId,{questionId:row.questionId,answer:row.answer,corrected,timeout:false,status:corrected?'correct':'wrong'});
  }
  const answerRows=[...answers.values()],correct=answerRows.filter(row=>row.corrected===true).length,incorrect=answerRows.filter(row=>row.corrected===false&&!row.timeout).length,timeout=answerRows.filter(row=>row.timeout===true).length;
  const prior=attempt?.progress||{},reportedIndex=Math.max(0,Number(message?.qIndex??message?.currentIndex)||0),answeredIndex=questions.reduce((max,q,index)=>answers.has(q.questionId)?Math.max(max,index+1):max,0);
  const priorTime=Number(prior.timeLeft),reportedTime=Math.max(0,Number(message?.timeLeft)||0),priorGlobal=Number(prior.globalRemainingMs),reportedGlobal=Math.max(0,Number(message?.globalRemainingMs)||0);
  const progress={...prior,studentSnapshot:clone(studentSnapshot||{}),examStartedAt,currentIndex:Math.min(questions.length,Math.max(Number(prior.currentIndex)||0,reportedIndex,answeredIndex)),totalQuestions:questions.length,correct,incorrect,timeout,score:Math.max(Number(prior.score)||0,Number(message?.score)||0),questions,answers:answerRows,timeLeft:prior.timeSavedAt&&priorTime>0?Math.min(priorTime,reportedTime):reportedTime,questionElapsedMs:Math.max(Number(prior.questionElapsedMs)||0,Number(message?.questionElapsedMs)||0),globalRemainingMs:prior.timeSavedAt&&priorGlobal>0?Math.min(priorGlobal,reportedGlobal):reportedGlobal,timeSavedAt:now};
  if(!attempt){attempt=createAttempt({testId,accountPlayerId,status:'in_progress',origin:'live_exam',configurationSnapshot:clone(snapshot),startedAt:new Date(Number(examStartedAt)).toISOString(),updatedAt:now,progress});root.attempts.push(attempt);event(testId,'attempt_created',attempt.attemptId,{origin:'live_exam',live:true});}
  else{attempt.progress=progress;attempt.updatedAt=now;attempt.revision++;}
  persist();return {attempt,duplicate:false};
 }
 function recordLiveExamResult({testId,accountPlayerId,studentSnapshot,message}={}){
  const test=get(testId);assertUuid(accountPlayerId,'accountPlayerId');if(!['active','closed'].includes(test.status)||!isEligible(testId,accountPlayerId))return {attempt:null,result:null,duplicate:true,ignored:true};
  const existing=root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&a.progress?.examStartedAt===message?.examStartedAt)||root.attempts.find(a=>a.testId===testId&&a.accountPlayerId===accountPlayerId&&!['finished','incomplete','deleted','restarted'].includes(a.status));
  if(test.status==='closed'&&(!existing||!['started','in_progress','disconnected','reconnected'].includes(existing.status)))return {attempt:null,result:null,duplicate:true,ignored:true};
  const completed=message?.finished!==false,now=isoInstant(),total=Number(message?.total)||0,correct=Number(message?.correct)||0,incorrect=Number(message?.wrong??message?.incorrect)||0,timeout=Number(message?.timeout)||Math.max(0,total-correct-incorrect);
  if(existing){
   if(['paused','disconnected','deleted','restarted'].includes(existing.status))return {attempt:existing,result:null,duplicate:true,ignored:true};
   const prior=root.results.find(item=>item.attemptId===existing.attemptId);if(prior)return {attempt:existing,result:prior,duplicate:true};
   const expectedTotal=Array.isArray(existing.progress?.questions)?existing.progress.questions.length:0;
   if(completed&&expectedTotal>0&&total!==expectedTotal)return {attempt:existing,result:null,duplicate:false,ignored:true,premature:true,expectedTotal,reportedTotal:total};
   existing.status=completed?'finished':'incomplete';existing.revision++;existing.finishedAt=now;existing.updatedAt=now;
   existing.progress={...(existing.progress||{}),studentSnapshot:clone(studentSnapshot||existing.progress?.studentSnapshot||{}),currentIndex:total,totalQuestions:total,correct,incorrect,timeout,score:Number(message?.score)||0};
   const result=createResult({testId,attemptId:existing.attemptId,accountPlayerId,score:existing.progress.score,correct,incorrect,timeout,total,complete:completed,duration:Number(message?.durationMs)||0,breakdown:{multiplier:existing.configurationSnapshot?.multiplier||1},stepErrors:Array.isArray(message?.stepErrors)?message.stepErrors:[]});result.progress=clone(existing.progress);root.results.push(result);event(testId,completed?'attempt_finished':'attempt_incomplete',existing.attemptId,{resultId:result.resultId,origin:'live_exam'});persist();return {attempt:existing,result,duplicate:false};
  }
  const attempt=createAttempt({testId,accountPlayerId,status:completed?'finished':'incomplete',origin:'live_exam',configurationSnapshot:clone(test.configurationSnapshot||test.configuration),startedAt:message?.examStartedAt?new Date(Number(message.examStartedAt)).toISOString():null,updatedAt:now,finishedAt:now,progress:{studentSnapshot:clone(studentSnapshot||{}),examStartedAt:message?.examStartedAt||null,currentIndex:total,totalQuestions:total,correct,incorrect,timeout,score:Number(message?.score)||0}});
  const result=createResult({testId,attemptId:attempt.attemptId,accountPlayerId,score:attempt.progress.score,correct,incorrect,timeout,total,complete:completed,duration:Number(message?.durationMs)||0,breakdown:{multiplier:attempt.configurationSnapshot?.multiplier||1},stepErrors:Array.isArray(message?.stepErrors)?message.stepErrors:[]});root.attempts.push(attempt);result.progress=clone(attempt.progress);root.results.push(result);event(testId,'attempt_created',attempt.attemptId,{origin:'live_exam'});event(testId,completed?'attempt_finished':'attempt_incomplete',attempt.attemptId,{resultId:result.resultId,origin:'live_exam'});persist();return {attempt,result,duplicate:false};
 }
 function finishActiveExamAttempts(testId,{reason='exam_stopped'}={}){const test=get(testId);const now=new Date().toISOString();const active=new Set(['pending','started','in_progress','paused','disconnected','reconnected']);const finished=[];for(const attempt of root.attempts.filter(item=>item.testId===testId&&item.origin==='live_exam'&&active.has(item.status)&&isEligible(testId,item.accountPlayerId))){const prior=root.results.find(item=>item.attemptId===attempt.attemptId);if(prior){attempt.status='finished';attempt.finishedAt=attempt.finishedAt||now;finished.push({attempt,result:prior,duplicate:true});continue;}const snapshot=attempt.configurationSnapshot||test.configurationSnapshot||test.configuration||{};const questions=Array.isArray(attempt.progress?.questions)&&attempt.progress.questions.length?attempt.progress.questions:generateConfiguredQuestions(snapshot);const progress=attempt.progress||{};const answers=Array.isArray(progress.answers)?progress.answers.slice():[];const correct=Math.max(0,Number(progress.correct)||answers.filter(answer=>answer.corrected===true).length);const incorrect=Math.max(0,Number(progress.incorrect)||answers.filter(answer=>answer.corrected===false&&!answer.timeout).length);const knownAnswered=Math.min(questions.length,Math.max(answers.length,Number(progress.currentIndex)||0));const answeredIds=new Set(answers.map(answer=>answer.questionId));let remainingCorrect=Math.max(0,correct-answers.filter(answer=>answer.corrected===true).length);let remainingIncorrect=Math.max(0,incorrect-answers.filter(answer=>answer.corrected===false&&!answer.timeout).length);for(let index=0;index<knownAnswered;index+=1){const question=questions[index];if(!question||answeredIds.has(question.questionId))continue;const synthetic=remainingCorrect>0?{questionId:question.questionId,corrected:true}:remainingIncorrect>0?{questionId:question.questionId,corrected:false}:{questionId:question.questionId,timeout:true,status:'timeout'};if(synthetic.corrected===true)remainingCorrect-=1;else if(synthetic.corrected===false)remainingIncorrect-=1;answers.push(synthetic);answeredIds.add(question.questionId);}for(const question of questions){if(!answeredIds.has(question.questionId))answers.push({questionId:question.questionId,timeout:true,status:'timeout'});}const timeout=Math.max(0,questions.length-correct-incorrect);const total=questions.length||Number(progress.totalQuestions)||correct+incorrect+timeout;const score=Number(progress.score)||scoreFor(correct,snapshot.multiplier);transitionAttempt(attempt,'finished');attempt.finishedAt=now;attempt.progress={...progress,questions,answers,currentIndex:total,totalQuestions:total,correct,incorrect,timeout,score};const result=createResult({testId,attemptId:attempt.attemptId,accountPlayerId:attempt.accountPlayerId,score,correct,incorrect,timeout,total,complete:true,duration:attempt.startedAt?Math.max(0,Date.parse(now)-Date.parse(attempt.startedAt)):0,breakdown:{multiplier:snapshot.multiplier||1,reason}});root.results.push(result);event(testId,'attempt_finished',attempt.attemptId,{resultId:result.resultId,origin:'live_exam',reason,timeout});finished.push({attempt,result,duplicate:false});}if(finished.length)persist();return finished;}
 function replaceAssignmentsWithGroups(testId,items){const test=get(testId);if(['cancelled','finished','closed'].includes(test.status))throw Error('prueba no asignable');const next=buildAssignmentRows(testId,items);assertAssignmentGradeCompatibility(testId,next,test.configurationSnapshot||test.configuration||{});root.assignments=root.assignments.filter(item=>item.testId!==testId);root.assignments.push(...next);event(testId,'assignments_replaced',null,{assignmentCount:next.length,groupExpansion:items.some(item=>item?.targetType==='group'&&item.expandGroup===true)});persist();return next;}
 function canApproveRewards({testId,attemptId,accountPlayerId}){const a=findStudentAttempt(testId,attemptId,accountPlayerId),latest=latestFinishedAttempt(testId,accountPlayerId);if(a.status!=='finished'||!latest||latest.attemptId!==attemptId)throw Error('solo se puede aprobar el ultimo intento terminado');if(openAttempts(testId,accountPlayerId).length)throw Error('el alumno tiene un intento abierto');if(participantSettlement(testId,accountPlayerId)?.status==='completed')throw Error('la participacion ya fue cerrada');return a;}
 function recoverAfterRestart({now=Date.now()}={}){const timestamp=new Date(now).toISOString();let count=0;for(const a of root.attempts.filter(item=>item.status==='in_progress')){a.progress={...(a.progress||{}),timeSavedAt:timestamp};transitionAttempt(a,'disconnected');count++;}if(count)persist();return count;}
 function prepareForShutdown({now=Date.now()}={}){let count=0;for(const a of root.attempts.filter(item=>item.status==='in_progress')){freezeProgress(a,now);transitionAttempt(a,'disconnected');count++;}if(count)persist();return count;}
 // Compatibilidad: los callers antiguos conservan la semántica del checkpoint de reinicio.
 function recoverDisconnectedAttempts(options){return recoverAfterRestart(options);}
 return {create,list,get,update,duplicate,replaceAssignments:replaceAssignmentsWithGroups,listAssignments,listAssignedAccountPlayerIds,listEligibleAccountPlayerIds,isEligible,verifyPending,studentCanAccess,evaluateAvailability,schedule,unschedule,start,pause,resume,close,finish,finishLegacy,archive,restore,deleteDraft,deleteFinishedTests,cancel,examProjection,isAssigned,listAttempts,createStudentAttempt,startStudentAttempt,getStudentAttempt,assertStudentEligible:assertEligible,answerStudentQuestion,disconnectStudentAttempt,reconnectStudentAttempt,finishStudentAttempt,recordLiveExamProgress,recordLiveExamResult,finishActiveExamAttempts,canApproveRewards,latestFinishedAttempt,openAttempts,recoverAfterRestart,prepareForShutdown,recoverDisconnectedAttempts};
}
module.exports={createTestService};
