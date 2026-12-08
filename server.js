/**
 * ╔══════════════════════════════════════════════════════════╗
 * ║          🎮 Math Attack — Servidor Multijugador          ║
 * ╠══════════════════════════════════════════════════════════╣
 * ║  1. npm install ws                                       ║
 * ║  2. node server.js                                       ║
 * ║                                                          ║
 * ║  Rutas disponibles:                                      ║
 * ║  /           → Juego                                     ║
 * ║  /maestro    → Panel del maestro en tiempo real          ║
 * ║  /ranking    → Tabla de líderes                          ║
 * ╚══════════════════════════════════════════════════════════╝
 */

const http = require('http');
const net = require('net');
const WebSocket = require('ws');
const crypto = require('crypto');
const os   = require('os');
const fs   = require('fs');
const path = require('path');
const { createJsonStore } = require('./src/data/jsonStore');
const { createPinChangeNotifications } = require('./src/server/pinChangeNotifications');
const { createMonthlyRankingBackup } = require('./src/data/monthlyRankingBackup');
const { createTestStore } = require('./src/server/exams/testStore');
const { createTestService } = require('./src/server/exams/testService');
const { publicQuestion } = require('./src/server/exams/studentTestFlowService');
const { createStudentAttemptView } = require('./src/server/exams/studentAttemptProjection');
const { createStudentHttpSessionStore } = require('./src/server/exams/studentHttpSession');
const { createLoginRateLimiter } = require('./src/server/loginRateLimiter');
const { THEMES, getThemeState, selectTheme, purchaseTheme } = require('./src/game/themeService');
const { STUDENT_SESSION_TTL_MS } = require('./src/server/exams/studentAuthContract');
const { createAttemptCheckpointService } = require('./src/server/exams/attemptCheckpointService');
const { createAttemptActionService } = require('./src/server/exams/attemptActionService');
const { createOfficialAttemptService } = require('./src/server/exams/officialAttemptService');
const { createOfficialRewardService } = require('./src/server/exams/officialRewardService');
const { examGradeMatches: _examGradeMatches } = require('./src/server/exams/gradeMatch');
const { createTestSupervisionService } = require('./src/server/exams/testSupervisionService');
const { createTestLibraryService } = require('./src/server/exams/testLibraryService');
const { createStudentTestStatsService } = require('./src/server/exams/studentTestStatsService');
const { createGroupStore } = require('./src/server/groups/groupStore');
const { createGroupService } = require('./src/server/groups/groupService');
const { buildLegacyIdentityMap,resolveAccountPlayerId } = require('./src/server/exams/legacyIdentityAdapter');
const { createHtmlPages } = require('./src/server/htmlPages');
const { createHttpAdminRoutes } = require('./src/server/http/adminRoutes');
const { createProblemBankService } = require('./src/server/exams/problemBankService');
const {
  getPlayerExperience,
  ensurePlayerExperience,
  getPlayerLevel,
} = require('./src/game/playerLevels');
const {
  REGISTRATION_REQUIRED_ERROR,
  INVALID_PLAYER_NAME_ERROR,
  findPlayerById,
  findPlayerIndexById,
  findPlayerByName,
  sanitizePlayerName,
  preparePlayerRegistration,
  authenticatePlayerAsync,
  consumePasswordMigrationFlag,
  verifyPlayerPasswordAsync,
  normalizePlayerPassword,
  buildPlayerProfile,
  normalizeAdminPin,
  updatePlayerPinAsync,
  updatePlayerGrade,
  updatePlayerAvatar,
  addPlayerInventoryItem,
  setPlayerInventoryQuantity,
  consumePlayerInventoryItem,
  ensurePlayerCosmetics,
  unlockPlayerCosmetic,
} = require('./src/game/players');
const { ACHIEVEMENTS_DEF, checkNewAchievements } = require('./src/game/achievements');
const { calculateDailyStreak } = require('./src/game/dailyStreak');
const { calculateDirectGameReward, calculateGameRewards } = require('./src/game/gameRewards');
const {
  buildCompletedResultRecord,
  buildRankingCsv,
  importRankingRows,
  removePlayerResults,
  removeRankingResult,
  removeRankingResults,
  upsertCompletedResult,
} = require('./src/game/ranking');
const { upsertCheckpoint } = require('./src/game/checkpoints');
const {
  getAccountPlayerId,
  resolveAccountPlayer,
  getSessionId,
  getExternalPlayerId,
  findActiveSession,
  getConnectionId,
} = require('./src/identity');
const { createSessionStore } = require('./src/server/sessionStore');
const { buildPanelState, createPanelBroadcaster } = require('./src/server/panelState');
const { createWsContext } = require('./src/server/ws/wsContext');
const { createConnectionLifecycle } = require('./src/server/ws/connectionLifecycle');
const { createPlayerIdentityMessages } = require('./src/server/ws/playerIdentityMessages');
const { handleGameCheckpoint } = require('./src/server/ws/gameCheckpointMessages');
const { createSaveResultMessages } = require('./src/server/ws/saveResultMessages');
const { createResultIdempotency } = require('./src/server/ws/resultIdempotency');
const { createEconomyContext } = require('./src/server/ws/economyContext');
const { createPotDeductMessages } = require('./src/server/ws/potDeductMessages');
const { createPotAwardMessages } = require('./src/server/ws/potAwardMessages');
const { createPotDrawMessages } = require('./src/server/ws/potDrawMessages');
const { createMpWinnerBonusMessages } = require('./src/server/ws/mpWinnerBonusMessages');
const { calculateMultiplayerPotSettlement } = require('./src/server/ws/multiplayerPotSettlement');
const { createEconomicIdempotency } = require('./src/server/ws/economicIdempotency');
const { createStealPower } = require('./src/server/ws/stealPower');
const { createCoinRobMessages } = require('./src/server/ws/coinRobMessages');
const { settleStealPenalty } = require('./src/server/ws/stealSettlement');
const { createMaestroAnnouncementMessages } = require('./src/server/ws/maestroAnnouncementMessages');
const { createKickPlayerMessages } = require('./src/server/ws/kickPlayerMessages');
const {
  buildStudentHistory,
  calculatePlayerAverages,
  createOperationStatsCache,
} = require('./src/game/statistics');
const PORT = Number(process.env.PORT) || 8080;
const LOCAL_SHUTDOWN_TOKEN = String(process.env.MATH_ATTACK_SHUTDOWN_TOKEN || '');
let shutdownStarted = false;
// Poderes que SOLO deben afectar a un rival (no a toda la sala) — si el cliente
// olvida mandar targetIdx, el servidor descarta el mensaje en vez de reenviarlo
// a todos (eso fue exactamente el bug original de robo/drenar/inversión en 3-4p).
const SINGLE_TARGET_POWERS = new Set(['steal','drainlife','inversion','mirrorchallenge']);
// Modos LAN cuya lógica depende de que la sala tenga exactamente 2 jugadores
// (usan aritmética binaria 1-idx). El cliente ya restringe esto en el selector,
// esta es la verificación de respaldo del lado del servidor.
const TWO_PLAYER_ONLY_MODES = new Set(['bomb','survival']);
const MP_ROOM_MODES = new Set(['race','rounds','bomb','steal','survival','apuestas']);

function resolveAuthenticatedWalletPlayer(players, accountPlayerId){
  if(!accountPlayerId)return null;
  const direct=resolveAccountPlayer(players,{accountPlayerId});
  if(direct)return direct;
  try{
    const identityMap=buildLegacyIdentityMap(players);
    return (Array.isArray(players)?players:[]).find(player=>resolveAccountPlayerId(player,identityMap)===accountPlayerId)||null;
  }catch(_){return null;}
}
function broadcastWalletUpdate(player){
  if(!player)return;
  let accountPlayerId=getAccountPlayerId(player)||player.id||null;
  try{accountPlayerId=resolveAccountPlayerId(player,buildLegacyIdentityMap(loadPlayers()))||accountPlayerId;}catch(_){}
  const payload={type:'wallet_update',aureos:Number(player.aureos)||0,inventory:player.inventory||{},cosmetics:player.cosmetics||{}};
  for(const client of wss?.clients||[]){
    if(client.readyState===WebSocket.OPEN&&accountPlayerId&&client._studentAccountPlayerId===accountPlayerId)
      send(client,payload);
  }
  for(const client of maestroClients||[]){
    if(client.readyState===WebSocket.OPEN)send(client,{type:'students_updated'});
  }
}
function compactLobbyRoomSlots(room){
  if(!room||room.status!=='lobby')return;
  room.players.forEach((player,idx)=>{player.idx=idx;if(player.ws)player.ws.playerIdx=idx;});
  const playerList=room.players.map(({name,idx})=>({name,idx}));
  const colorList=room.players.filter(player=>player.color).map(player=>({playerId:String(player.idx),color:player.color,name:player.name}));
  room.players.forEach(player=>send(player.ws,{type:'room_roster',playerList,colorList,playerCount:room.players.length,maxPlayers:room.maxPlayers,playerIdx:player.idx}));
}

// ── Estado del modo examen ────────────────────────────────────
let examMode=null; // Compatibilidad: apunta a la última prueba activa.
const examModes=new Map(); // testId/startedAt -> prueba activa; permite varias pruebas simultáneas.
// Alumnos que terminaron durante el examen (visible en panel hasta que se detenga el examen)
const examFinished=new Map();
let _lastExamStartAt=0; // evita que un doble-submit accidental borre examFinished

// ── File logger ──────────────────────────────────────────────
const LOG_FILE = process.env.MATH_ATTACK_LOG_PATH||path.join(__dirname, 'server.log');
const LOG_MAX_BYTES = 1_000_000; // rota al llegar a 1 MB
const _ansiRe = /\x1b\[[0-9;]*m/g;
function logToFile(icon, args){
  try{
    const text=args.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' ');
    const line=new Date().toLocaleString('es-MX')+' '+icon.replace(_ansiRe,'')+' '+text+'\n';
    try{ if(fs.statSync(LOG_FILE).size>LOG_MAX_BYTES) fs.renameSync(LOG_FILE,LOG_FILE+'.old'); }catch(_){}
    fs.appendFileSync(LOG_FILE,line,'utf8');
  }catch(_){}
}

// ── Terminal logger ──────────────────────────────────────────
const C={
  reset:'\x1b[0m',dim:'\x1b[2m',
  green:'\x1b[32m',blue:'\x1b[34m',
  cyan:'\x1b[36m',red:'\x1b[31m',
  gray:'\x1b[90m',
};
function ts(){ return C.gray+new Date().toLocaleTimeString('es-MX')+C.reset; } // Retorna la hora actual formateada
function isBrokenPipeError(err){
  return !!err && (err.code==='EPIPE' || String(err.message||err).includes('EPIPE'));
}
function log(color,icon,...a){
  logToFile(icon,a);
  const consoleMessage=a.map(value=>typeof value==='string'?value:String(value??'')).join(' ');
  const routineConnectionLog=icon.includes('CONN')&&(
    consoleMessage.startsWith('Cliente #')||
    consoleMessage.startsWith('[MATH_ATTACK_DEVICE_CONNECTED]')||
    consoleMessage.startsWith('[STUDENT_WS] event=authenticated ')
  );
  const routineDisconnectLog=icon.includes('DISC')&&(
    consoleMessage.startsWith('[STUDENT_WS] event=closed ')||/desconectado(?: \([^)]*\))? - activos:/.test(consoleMessage)
  );
  if(routineConnectionLog||routineDisconnectLog) return;
  if(!process.stdout || process.stdout.destroyed || process.stdout.writableEnded) return;
  try{
    console.log(`${ts()} ${color}${icon}${C.reset}`,...a);
  }catch(err){
    if(!isBrokenPipeError(err)) throw err;
  }
} // Imprime mensaje con color e ícono en consola y en archivo
const L={
  conn: (...a)=>log(C.cyan,  '\u{1F50C} CONN  ',...a),
  disc: (...a)=>log(C.gray,  '\u{1F50B} DISC  ',...a),
  room: (...a)=>log(C.green, '\u{1F3E0} ROOM  ',...a),
  game: (...a)=>log(C.blue,  '\u{1F3AE} GAME  ',...a),
  panel:(...a)=>log(C.cyan,  '\u{1F4CB} PANEL ',...a),
  rank: (...a)=>log(C.green, '\u{1F3C5} RANK  ',...a),
  err:  (...a)=>log(C.red,   '\u274C ERROR ',...a),
};
// El modelo de pruebas se prepara en modo solo lectura. Aún no participa en rutas,
// WebSockets ni en examMode; MATH_ATTACK_TESTS_PATH permite aislarlo en pruebas.
const TESTS_STORE_PATH=process.env.MATH_ATTACK_TESTS_PATH||path.join(__dirname,'pruebas.json');
const testStore=createTestStore({baseDir:path.dirname(TESTS_STORE_PATH),fileName:path.basename(TESTS_STORE_PATH),logger:{error:(...args)=>L.err(...args)}});
const testStoreStartup=testStore.initialize();
if(testStoreStartup.status==='loaded') L.game('Almacén de pruebas cargado');
else if(testStoreStartup.status==='migrated') L.game('Almacén de pruebas migrado en memoria; pendiente de guardar');
else if(testStoreStartup.status==='invalid') L.err('Almacén de pruebas inválido; se usa memoria vacía');
else L.game('Almacén de pruebas nuevo/no persistido');
const testService=createTestService({store:testStore,groupResolver:groupId=>{
   try{return groupService.members(groupId);}catch(error){if(/grupo no encontrado|groupId invalido|groupId.*UUID/i.test(error.message))return undefined;throw error;}
},studentGradeResolver:accountPlayerId=>{
  const players=loadPlayers();let player=findPlayerById(players,accountPlayerId);
  if(!player){try{const identity=buildLegacyIdentityMap(players).byAccountId.get(accountPlayerId);if(identity)player=players.find(item=>item.id===identity.publicPlayerId)||null;}catch(_){return '';}}
  return player?.grade||'';
}});
const recoveredExamConnections=testService.recoverAfterRestart();
if(recoveredExamConnections)L.game(`Intentos de prueba congelados al recuperar servidor: ${recoveredExamConnections}`);
function buildExamModeFromTest(test){
  const c=test.configurationSnapshot||test.configuration||{};
  return {grade:c.grade||'',tables:c.tables||[],op:c.op||'mixed',ops:c.ops||Object.keys(c.opsConfig||{}),opsConfig:c.opsConfig||{},modes:Array.isArray(c.modes)?c.modes:['individual'],operationsModeConfig:c.operationsModeConfig||{},problemConfig:c.problemConfig||null,timeLimit:Number(c.timeLimit)||0,timePerQuestion:Number(c.timePerQuestion)||0,modeTiming:c.modeTiming||null,total:Number(c.total)||20,answerMode:c.answerMode||'options',testId:test.testId,audienceAccountPlayerIds:testService.listEligibleAccountPlayerIds(test.testId),startedAt:Date.parse(test.updatedAt)||Date.now(),paused:test.status==='paused'};
}
function resolveStudentTestIdentifier(identifier){
  const value=String(identifier||'').trim();
  try{return testService.get(value).testId;}catch(_){
    const test=testService.list().find(item=>String(item.folio||item.title||'').trim()===value);
    if(!test)throw Error('prueba no encontrada');
    return test.testId;
  }
}
const attemptCheckpointService=createAttemptCheckpointService({store:testStore});
const attemptActionRoot=testStore.load();
// officialRewardService se crea más abajo; se resuelve al llamarse (M19: liquidaciones pendientes de cuentas borradas).
const attemptActionService=createAttemptActionService({root:attemptActionRoot,store:testStore,persist:data=>testStore.save(data),cancelOrphanSettlements:args=>officialRewardService.cancelOrphanSettlements(args)});
const testSupervisionService=createTestSupervisionService({store:testStore});
const testLibraryService=createTestLibraryService({loadRoot:()=>testStore.load()});
const studentTestStatsService=createStudentTestStatsService({loadRoot:()=>testStore.load()});
const GROUPS_STORE_PATH=process.env.MATH_ATTACK_GROUPS_PATH||path.join(__dirname,'groups.json');
const groupStore=createGroupStore({baseDir:path.dirname(GROUPS_STORE_PATH),fileName:path.basename(GROUPS_STORE_PATH),logger:{error:(...args)=>L.err(...args)}});
const groupService=createGroupService({store:groupStore,resolveAccountPlayer:accountPlayerId=>{
  const players=loadPlayers();
  try{return buildLegacyIdentityMap(players).byAccountId.has(accountPlayerId);}catch(_){return false;}
}});
const DATA_STORE_PATH=process.env.MATH_ATTACK_DATA_PATH||__dirname;
const NUMBER_SENSE_ATTEMPT_TTL_MS=Math.max(1000,Number(process.env.MATH_ATTACK_NUMBER_SENSE_ATTEMPT_TTL_MS)||30*60*1000);
const numberSenseAttempts=new Map();
const ARCADE_GAMES=Object.freeze({
  'zona-asteroide':{file:'Zona Asteroide.html',name:'Zona Asteroide',playerNameKey:'zaName'},
  'laser-numerico':{file:'Láser Numérico.html',name:'Láser Numérico'},
  'abduccion-total':{file:'Abducción Total.html',name:'Abducción Total'},
  'granja-topos':{file:'Granja Topos.html',name:'Granja Topos'}
});
const arcadeLaunchTokens=new Map();
const arcadeLaunchTokensByRequest=new Map();
const dataStore = createJsonStore({ baseDir: DATA_STORE_PATH, logger: L });
const pendingGames = require('./src/server/pendingGames').createPendingGames({ file: path.join(DATA_STORE_PATH, 'pendingGames.json'), logger: L });
const RUNTIME_STATE_PATH=path.join(DATA_STORE_PATH,'.runtime');
const studentHttpSessions=createStudentHttpSessionStore({file:path.join(RUNTIME_STATE_PATH,'studentSessions.json'),logger:L});
const loginRateLimiter=createLoginRateLimiter();
const pinChangeNotifications = createPinChangeNotifications(path.join(DATA_STORE_PATH, 'pinChangeNotifications.json'));
const htmlPages = createHtmlPages({ baseDir: __dirname, logger: L });
const {
  loadRanking,
  saveRanking:saveRankingData,
  loadPlayers,
  savePlayers,
  loadAureosLog,
  saveAureosLog,
  flushSync,
  logAureosTx,
} = dataStore;
const monthlyRankingBackup=createMonthlyRankingBackup({dataDir:DATA_STORE_PATH,loadRanking,logger:L});
function ensureMonthlyRankingBackup(){
  try{return monthlyRankingBackup.ensureCurrentMonthBackup();}
  catch(error){L.err(`No se pudo crear el respaldo mensual del ranking: ${error.message||error}`);return null;}
}
const monthlyRankingBackupAtStartup=ensureMonthlyRankingBackup();
if(monthlyRankingBackupAtStartup?.reason==='already-exists'){
  L.game('Respaldo mensual del ranking ya existe: '+path.relative(DATA_STORE_PATH,monthlyRankingBackupAtStartup.file));
}
const rankingBackupInterval=setInterval(ensureMonthlyRankingBackup,60*60*1000);
rankingBackupInterval.unref?.();
for(const test of testService.list().filter(item=>item.status==='active'||item.status==='paused'||item.status==='closed')){
  const resumable=test.status==='closed'&&testService.listAttempts(test.testId).some(attempt=>['started','in_progress','disconnected','reconnected','paused'].includes(attempt.status));
  if(test.status==='closed'&&!resumable)continue;
  const mode=buildExamModeFromTest(test);
  mode.closedForNewAttempts=test.status==='closed';
  mode.paused=test.status==='paused'||(test.status==='closed'&&testService.listAttempts(test.testId).some(attempt=>attempt.status==='paused'));
  examModes.set(test.testId,mode);examMode=mode;
}
function syncTestExamMode(test,{notifyStudents=false}={}){
  const id=test.testId;
  if(test.status==='active'||test.status==='paused'){
    const mode=buildExamModeFromTest(test);mode.paused=test.status==='paused';mode.closedForNewAttempts=false;
    examModes.set(id,mode);
    if(notifyStudents&&test.status==='active'){
      const payload=JSON.stringify({type:'exam_start',config:mode});
      gameSessions.listSessions().forEach(session=>{
        const accountPlayerId=session.accountPlayerId||session.playerId,ws=session.ws;
        if(!accountPlayerId||!ws||ws.readyState!==WebSocket.OPEN||!testService.isEligible(id,accountPlayerId)||!testService.studentCanAccess(id,accountPlayerId))return;
        if(!ws._examNotifiedTests)ws._examNotifiedTests=new Set();
        if(!ws._examNotifiedTests.has(id)){try{ws.send(payload);ws._examNotifiedTests.add(id);}catch(_){}}
      });
    }
  }else if(test.status==='closed'){
    const attempts=testService.listAttempts(id),continuable=attempts.some(attempt=>['started','in_progress','disconnected','reconnected','paused'].includes(attempt.status));
    if(continuable){const mode=examModes.get(id)||buildExamModeFromTest(test);mode.audienceAccountPlayerIds=testService.listEligibleAccountPlayerIds(id);mode.closedForNewAttempts=true;mode.paused=attempts.some(attempt=>attempt.status==='paused');examModes.set(id,mode);}
    else examModes.delete(id);
  }else examModes.delete(id);
  examMode=[...examModes.values()].at(-1)||null;
  const state={type:'exam_state',examMode,examModes:[...examModes.values()]};maestroClients.forEach(client=>{if(client.readyState===WebSocket.OPEN)client.send(JSON.stringify(state));});
  panelBroadcaster.scheduleBroadcast();
}
function evaluateAndSyncTestAvailability(now){
  const result=testService.evaluateAvailability(now);
  for(const row of result.changed){
    const test=testService.get(row.testId);
    syncTestExamMode(test,{notifyStudents:test.status==='active'});
  }
  return result;
}
const operationStatsCache=createOperationStatsCache(loadRanking);
const saveRanking=operationStatsCache.wrapSave(saveRankingData);
const officialAttemptService=createOfficialAttemptService({root:testStore.load(),loadRanking,saveRanking,loadPlayers,persist:()=>testStore.save(testStore.load())});
const officialRewardService=createOfficialRewardService({
  root:testStore.load(),
  loadPlayers,
  savePlayers,
  loadRanking,
  persist:()=>testStore.save(testStore.load()),
  logAureosTx,
  calculateGameRewards,
  calculateDailyStreak,
  checkNewAchievements,
  achievementsDef:ACHIEVEMENTS_DEF,
  validateApproval:input=>testService.canApproveRewards(input),
});
// M17: si el servidor cayó entre guardar pruebas.json y ranking.json, completa el ranking al arrancar (idempotente).
try{officialAttemptService.reconcileAll();}catch(error){console.error('No se pudo reconciliar el ranking oficial:',error&&error.message);}
const _config = dataStore.loadConfig();
let ADMIN_USERNAME = _config.adminUsername || 'admin';
let ADMIN_PASSWORD = _config.adminPassword || 'admin';

function saveConfig(){
  dataStore.saveConfig({ adminUsername: ADMIN_USERNAME, adminPassword: ADMIN_PASSWORD });
}
function sendJson(res,status,obj){
  res.writeHead(status,{'Content-Type':'application/json'});
  res.end(JSON.stringify(obj));
}
function readNumberSenseProgressStore(){
  const file=path.join(DATA_STORE_PATH,'numberSenseProgress.json');
  try{const parsed=JSON.parse(fs.readFileSync(file,'utf8'));return parsed&&typeof parsed==='object'?parsed:{players:{}};}
  catch(error){if(error.code==='ENOENT')return {players:{}};throw error;}
}
function normalizeNumberSenseProgress(value){
  const progress={unlockedDigits:Math.max(1,Math.min(6,Number(value?.unlockedDigits)||1)),bestByLevel:{}};
  for(let level=1;level<=6;level++){const best=Number(value?.bestByLevel?.[level]);if(Number.isFinite(best)&&best>=0)progress.bestByLevel[level]=Math.min(100,best);}
  return progress;
}
function saveNumberSenseProgressStore(root){
  const file=path.join(DATA_STORE_PATH,'numberSenseProgress.json');
  const tempPath=`${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath,JSON.stringify(root,null,2),'utf8');
  fs.renameSync(tempPath,file);
}
function numberSenseNumberToSpanish(value){
  const number=Math.max(0,Math.floor(Number(value)||0));
  const units=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'];
  const tens={30:'treinta',40:'cuarenta',50:'cincuenta',60:'sesenta',70:'setenta',80:'ochenta',90:'noventa'};
  const hundreds={1:'ciento',2:'doscientos',3:'trescientos',4:'cuatrocientos',5:'quinientos',6:'seiscientos',7:'setecientos',8:'ochocientos',9:'novecientos'};
  if(number<30)return units[number];
  if(number<100){const ten=Math.floor(number/10)*10,rest=number%10;return tens[ten]+(rest?` y ${units[rest]}`:'');}
  if(number===100)return 'cien';
  if(number<1000){const hundred=Math.floor(number/100),rest=number%100;return hundreds[hundred]+(rest?` ${numberSenseNumberToSpanish(rest)}`:'');}
  const thousands=Math.floor(number/1000),rest=number%1000;
  const thousandsWords=numberSenseNumberToSpanish(thousands).replace(/veintiuno$/,'veintiún').replace(/uno$/,'un');
  return (thousands===1?'mil':`${thousandsWords} mil`)+(rest?` ${numberSenseNumberToSpanish(rest)}`:'');
}
function normalizeNumberSenseWords(value){
  return String(value??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z\s]/g,' ').replace(/\s+/g,' ').trim();
}
function checkNumberSenseAnswer(attempt,questionIndex,answer){
  if(attempt.mode==='number-writing'){
    const normalized=String(answer??'').replace(/[\s,]/g,'');
    return /^(0|[1-9]\d*)$/.test(normalized)&&normalized===String(attempt.questions[questionIndex].value);
  }
  return normalizeNumberSenseWords(answer)===normalizeNumberSenseWords(numberSenseNumberToSpanish(attempt.questions[questionIndex].value));
}
function studentAttemptView(attempt,test){
  return createStudentAttemptView(attempt,test);
}
function enrichSupervisionAttempt(attempt,players,identityMap,root){
  if(!attempt)return attempt;
  let profile=null;
  const player=findPlayerById(players,attempt.accountPlayerId)||players.find(item=>{try{return resolveAccountPlayerId(item,identityMap)===attempt.accountPlayerId;}catch(_){return false;}});
  if(player)profile={avatar:player.avatar&&typeof player.avatar==='object'?player.avatar:{},themeColor:String(player.themeColor||'')};
  const stored=root.attempts?.find(item=>item.attemptId===attempt.attemptId&&item.testId===attempt.testId);
  const progress=stored?.progress||{},questions=Array.isArray(progress.questions)?progress.questions:[],index=Math.max(0,Number(progress.currentIndex)||0),question=questions[index]||null;
  const active=stored&&['started','in_progress','reconnected','disconnected','paused'].includes(stored.status);
  const visibleQuestion=active&&question?publicQuestion(question):null;
  const savedAt=Date.parse(progress.timeSavedAt||'');
  const elapsed=Number.isFinite(savedAt)&&['in_progress','reconnected'].includes(stored?.status)?Math.max(0,Date.now()-savedAt):0;
  const finite=(value)=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))?null:Number(value);
  const config=stored?.configurationSnapshot||{},mode=question?.activityMode||question?.questionMode||progress.currentActivityMode||progress.currentQuestionMode||null;
  const timing=mode?config.modeTiming?.[mode]:null,type=timing?.type||(timing?.enabled===false?'none':'question');
  const configuredQuestionSeconds=timing?(type==='question'?Number(timing.questionSeconds??timing.seconds)||0:0):Number(config.enableTimePerQuestion===true?(config.questionTimeSeconds||config.timePerQuestion):config.timePerQuestion)||0;
  const questionElapsed=finite(progress.questionElapsedMs)===null?null:Math.max(0,finite(progress.questionElapsedMs)+elapsed);
  let questionTimeLeft=finite(progress.timeLeft);
  let questionTimeIncludesElapsed=false;
  if(type==='none')questionTimeLeft=null;
  if(questionTimeLeft===null&&active&&configuredQuestionSeconds>0&&type!=='none'){questionTimeLeft=Math.max(0,configuredQuestionSeconds-(questionElapsed||0)/1000);questionTimeIncludesElapsed=true;}
  const timers={
    questionElapsedMs:questionElapsed,
    timeLeft:questionTimeLeft===null?null:Math.max(0,questionTimeLeft-(questionTimeIncludesElapsed?0:elapsed/1000)),
    globalRemainingMs:finite(progress.globalRemainingMs)===null?null:Math.max(0,finite(progress.globalRemainingMs)-elapsed),
    modeRemainingMs:{...(progress.modeRemainingMs||{})}
  };
  const activeMode=mode,activeModeTiming=config.modeTiming?.[activeMode];
  if(activeModeTiming?.type==='mode'&&Number.isFinite(Number(timers.modeRemainingMs[activeMode]))&&elapsed)timers.modeRemainingMs[activeMode]=Math.max(0,Number(timers.modeRemainingMs[activeMode])-elapsed);
  return {...attempt,...(profile||{}),currentQuestion:visibleQuestion?.text||null,currentQuestionIndex:visibleQuestion?index:null,currentQuestionMode:mode,timers};
}
function getStudentSessionToken(req){
  const cookie=String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('math_attack_student_session='));
  return cookie?decodeURIComponent(cookie.slice('math_attack_student_session='.length)):'';
}
function studentSessionCookie(token,req,maxAge=Math.floor(STUDENT_SESSION_TTL_MS/1000)){
  const secure=req.socket.encrypted||String(req.headers['x-forwarded-proto']||'').toLowerCase()==='https';
  return `math_attack_student_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure?'; Secure':''}`;
}
function getAdminPasswordFromRequest(req, bodyData=null){
  if(bodyData&&typeof bodyData==='object'){
    const pwd=bodyData.password??bodyData.currentPassword??bodyData.pwd;
    if(pwd!==undefined) return String(pwd);
  }
  const headerPwd=req.headers['x-admin-password'];
  if(headerPwd!==undefined) return String(headerPwd);
  try{
    const qs=new URL('http://x'+req.url).searchParams;
    return qs.get('password')??qs.get('pwd')??'';
  }catch(e){
    return '';
  }
}
function isAdminAuthorized(req, bodyData=null){
  return getAdminPasswordFromRequest(req, bodyData)===ADMIN_PASSWORD;
}
function requireAdmin(req,res,bodyData=null){
  if(isAdminAuthorized(req,bodyData)) return true;
  sendJson(res,401,{ok:false,error:'No autorizado'});
  return false;
}
let _connCount=0;
function getActiveClientCount(excludeWs=null){
  let count=0;
  for(const client of wss.clients){
    if(client===excludeWs) continue;
    if(client.readyState===WebSocket.OPEN || client.readyState===WebSocket.CONNECTING) count++;
  }
  return count;
}

function finalizePlayerDisconnect(ws, opts={}){
  if(ws._disconnectHandled) return false;
  ws._disconnectHandled=true;
  const name=ws.playerName||'anonimo';
  const suffix=opts.reason ? ` (${opts.reason})` : '';
  pushConnLog('disconnect',`${name} desconectado${suffix}`);
  L.disc(`${name} desconectado${suffix} - activos: ${getActiveClientCount(ws)}`);
  const binding=ws._examAttemptBinding;
  if(binding){try{testService.disconnectStudentAttempt(binding);}catch(error){L.err(`No se pudo congelar el intento desconectado: ${error.message}`);}}
  onDisconnect(ws);
  return true;
}


for(const stream of [process.stdout, process.stderr]){
  if(!stream || typeof stream.on!=='function') continue;
  stream.on('error',(err)=>{
    if(isBrokenPipeError(err)){
      try{ stream.destroy(); }catch(_){}
      return;
    }
    logToFile('STREAM', [err?.message||err]);
  });
}

// ── Stores ──────────────────────────────────────────────────
// gameSessions usa una identidad efimera: sessionId/connection player ID.
// El playerId externo se conserva por compatibilidad y no es el ID persistente
// de la cuenta en players.json (accountPlayerId).
const rooms       = new Map();
const MP_ROOM_COLORS = ['#a78bfa','#60a5fa','#22d3ee','#34d399','#a3e635','#fbbf24','#fb923c','#f87171','#f472b6','#f1f5f9','#16a34a','#1e1e2e','#6366f1','#14b8a6','#fb7185','#a16207','#94a3b8','#d946ef'];
const gameSessions = createSessionStore({ onExpire: () => schedulePanelBroadcast() });
const pendingPotMsgs = new Map(); // nombre (lowercase) → mensaje pot_result pendiente de entregar
const _awardedPotGames = new Set(); // roomId_gameId ya liquidados — evita doble crédito por condición de carrera
  const _mpEarnedByGame = new Map(); // roomId_gameId_nombre → recompensa base acreditada antes del ajuste final
const _awardedBonusGames = new Set(); // roomId_gameId ya con bono de ganador repartido
function recordMultiplayerReward(roomId,gameId,playerName,details={}){
  const room=rooms.get(String(roomId||''));
  if(!room||!room.gameStarted||String(room.gameId)!==String(gameId||''))return;
  const player=room.players.find(candidate=>candidate.name?.toLowerCase()===String(playerName||'').toLowerCase());
  if(!player)return;
  const previous=room.rewardsByPlayer?.get(player.idx)||{type:'peer_reward',gameId:room.gameId,player:player.idx,known:true};
  const reward={...previous,...details,type:'peer_reward',gameId:room.gameId,player:player.idx,known:true};
  room.rewardsByPlayer??=new Map();
  room.rewardsByPlayer.set(player.idx,reward);
  sendRoomGame(room,reward);
}
function settleApuestasRoom(room, { abandonedPlayerIdx = null, abandonedHost = false } = {}){
  if(!room||room.mpGameMode!=='apuestas'||!room.gameId)return false;
  const roomId=[...rooms.entries()].find(([,candidate])=>candidate===room)?.[0];
  const gameKey=`${roomId||'?'}_${room.gameId}`;
  if(_awardedPotGames.has(gameKey))return true;
  const calculated=calculateMultiplayerPotSettlement({
    players:room.players,
    scores:room.scoreByPlayer||room.finishedByPlayer,
    betAmount:room.betAmount,
    paidPlayerIdxs:room.stakesPaid,
    abandonedPlayerIdx,
    abandonedHost,
  });
  if(!calculated)return false;
  const allPlayers=loadPlayers();
  const walletRows=room.players.map(slot=>({slot,player:slot.walletPlayerId
    ?findPlayerById(allPlayers,slot.walletPlayerId)
    :slot.accountPlayerId?resolveAuthenticatedWalletPlayer(allPlayers,slot.accountPlayerId)
    :findPlayerByName(allPlayers,slot.name)}));
  if(walletRows.some(row=>!row.player))return false;
  const snapshots=walletRows.map(({player})=>({player,value:{...player}}));
  const hostRow=abandonedHost?walletRows.find(row=>row.slot.idx===Number(abandonedPlayerIdx)):null;
  const hostPenalty=hostRow?calculated.hostPenalty:0;
  if(hostRow)hostRow.player.aureos=(Number(hostRow.player.aureos)||0)-hostPenalty;
  calculated.payouts.forEach((amount,idx)=>{
    const row=walletRows.find(candidate=>candidate.slot.idx===idx);
    if(row)row.player.aureos=(Number(row.player.aureos)||0)+amount;
  });
  try{savePlayers(allPlayers);}catch(error){
    snapshots.forEach(({player,value})=>{Object.keys(player).forEach(key=>delete player[key]);Object.assign(player,value);});
    throw error;
  }
  walletRows.forEach(({slot,player})=>{
    const amount=calculated.payouts.get(slot.idx)||0;
    const result=amount>0?'win':'lose';
    const reportedAmount=amount||room.betAmount;
    const penalty=slot.idx===Number(abandonedPlayerIdx)&&abandonedHost?hostPenalty:0;
    const tieWinner=calculated.tie&&calculated.winners.includes(slot.idx);
    const betResult={result,tie:calculated.tie,tiedWinner:tieWinner,amount,payout:amount,netAmount:amount-room.betAmount-penalty,penalty};
    if(amount>0)logAureosTx(player,amount,'apuesta_ganada');
    if(slot.idx===Number(abandonedPlayerIdx)&&hostPenalty>0)logAureosTx(player,-hostPenalty,'abandono_apuesta_anfitrion');
    _sendOrQueueMsg(slot.name,{type:'pot_result',...betResult,result,amount:reportedAmount,reportedAmount,payout:amount,total:player.aureos,gameId:room.gameId,abandonedHost:slot.idx===Number(abandonedPlayerIdx)&&abandonedHost},slot.accountPlayerId);
    broadcastWalletUpdate(player);
    recordMultiplayerReward(roomId,room.gameId,slot.name,{betResult,abandonedHost:slot.idx===Number(abandonedPlayerIdx)&&abandonedHost});
  });
  _awardedPotGames.add(gameKey);
  L.game(`Bote de Apuestas liquidado en sala [${roomId||'?'}]: ${calculated.pot} Áureos; ganadores ${calculated.winners.join(', ')||'ninguno'}${hostPenalty?`; penalización anfitrión ${hostPenalty}`:''}`);
  return true;
}
function settleNormalAbandonment(room){
  if(!room||room.mpGameMode==='apuestas'||!room.gameStarted||!room.gameId)return false;
  const roomId=[...rooms.entries()].find(([,candidate])=>candidate===room)?.[0];
  const gameKey=`${roomId||'?'}_${room.gameId}_bonus`;
  if(_awardedBonusGames.has(gameKey))return false;
  const scoreRows=room.players.map(slot=>({slot,score:Math.max(0,Number(room.scoreByPlayer?.get(slot.idx)?.score??room.finishedByPlayer?.get(slot.idx)?.finalScore)||0)}));
  if(!scoreRows.length)return false;
  const highest=Math.max(...scoreRows.map(row=>row.score));
  const winners=scoreRows.filter(row=>row.score===highest);
  const draw=winners.length>1;
  const players=loadPlayers();
  const settlements=scoreRows.map(({slot,score})=>{
    const player=findPlayerByName(players,slot.name);
    if(!player)return null;
    const earnedKey=`${roomId||'?'}_${room.gameId}_${String(slot.name||'').toLowerCase()}`;
    const storedBase=_mpEarnedByGame.get(earnedKey);
    const calculated=calculateGameRewards({score,gameType:room.config?.gameType||'free',difficulty:room.config?.difficulty||'',gameMode:'online',mpGameMode:room.mpGameMode,isWinner:false},{hasPlayer:true,tableHistory:player.tableHistory});
    const base=Number.isFinite(storedBase)?storedBase:calculated.baseEarnedAureos;
    const target=draw?base:(slot.idx===winners[0].slot.idx?base*3:Math.round(base*1.5));
    const currentReward=room.rewardsByPlayer?.get(slot.idx)?.baseAmount;
    const already=Number.isFinite(Number(currentReward))?Number(currentReward):(_mpEarnedByGame.has(earnedKey)?Math.round(base*1.5):0);
    return {slot,player,earnedKey,base,target,delta:target-already};
  });
  if(settlements.some(item=>!item))return false;
  const before=settlements.map(({player})=>({player,value:{...player}}));
  settlements.forEach(({player,delta})=>{player.aureos=(Number(player.aureos)||0)+delta;});
  try{savePlayers(players);}catch(error){
    before.forEach(({player,value})=>{Object.keys(player).forEach(key=>delete player[key]);Object.assign(player,value);});
    throw error;
  }
  settlements.forEach(({slot,player,earnedKey,base,target,delta})=>{
    if(delta)logAureosTx(player,delta,'cierre_multijugador_abandono');
    _mpEarnedByGame.delete(earnedKey);
    _sendOrQueueMsg(slot.name,{type:'mp_abandon_reward',amount:delta,total:player.aureos,target,base,gameId:room.gameId,draw,winner:!draw&&slot.idx===winners[0].slot.idx});
    recordMultiplayerReward(roomId,room.gameId,slot.name,{baseAmount:target,winnerBonus:0,draw,known:true});
    broadcastWalletUpdate(player);
  });
  _awardedBonusGames.add(gameKey);
  L.game(`Partida [${roomId||'?'}] liquidada por abandono del anfitrión; ${draw?'empate':`ganador ${winners[0].slot.name}`}`);
  return true;
}
const economicIdempotency = createEconomicIdempotency();
const maestroClients     = new Set(); // WebSocket connections of /maestro panel
const rankingLiveClients = new Set(); // WebSocket connections of /ranking-live (datos mínimos)

// ── Registro de eventos de conexión para pestaña Conexión ────
const connLog = [];
function pushConnLog(evType, msg) {
  connLog.unshift({ ts: Date.now(), evType, msg });
  if (connLog.length > 200) connLog.length = 200;
  const payload = JSON.stringify({ type: 'conn_event', ts: Date.now(), evType, msg });
  maestroClients.forEach(mc => { if (mc.readyState === WebSocket.OPEN) try { mc.send(payload); } catch(e) {} });
}

// ── Ranking persistence ──────────────────────────────────────
function persistCheckpoint(msg,canonicalName){
  const result=upsertCheckpoint(loadRanking(),msg,canonicalName);
  if(result.saved) saveRanking(result.ranking);
  return result;
}
// ── Utilities ────────────────────────────────────────────────
function genId(){ return Math.random().toString(36).substr(2,6).toUpperCase(); } // Genera un ID aleatorio de 6 caracteres en mayúsculas
function send(ws,obj){ // Envía un objeto JSON a un cliente WebSocket si está abierto
  if(ws&&ws.readyState===WebSocket.OPEN)
    try{ ws.send(JSON.stringify(obj)); if(ws._msgOut!==undefined) ws._msgOut++; }catch(e){}
}
// Lee el cuerpo de una petición HTTP con límite de 50 KB — rechaza con 413 si se excede
function readBody(req,res,cb){
  let body='',size=0;
  req.on('data',d=>{
    size+=d.length;
    if(size>2_000_000){
      if(!res.headersSent){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Solicitud demasiado grande'}));}
      req.destroy(); return;
    }
    body+=d;
  });
  req.on('end',()=>{
    if(res.writableEnded) return;
    try{
      const pending=cb(body);
      if(pending&&typeof pending.catch==='function')pending.catch(e=>{
        console.error('readBody async callback error:',e&&e.message);
        if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Error interno'}));}
        else if(!res.writableEnded){try{res.end();}catch(_){}}
      });
    }
    catch(e){
      console.error('readBody callback error:',e&&e.message);
      if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Error interno'}));}
      else if(!res.writableEnded){try{res.end();}catch(_){}}
    }
  });
}
// Parsea JSON y exige objeto plano (no null/array/primitivo). Lanza si no lo es.
function parseJsonObject(body){
  const v=JSON.parse(body);
  if(!v||typeof v!=='object'||Array.isArray(v)) throw new Error('El cuerpo debe ser un objeto JSON');
  return v;
}
// ── Stats generales por operación (caché invalidada al guardar partida) ──
// ── Broadcast panel state to all maestro clients ─────────────
const panelBroadcaster=createPanelBroadcaster({
  getClients:()=>maestroClients,
  getState:()=>buildPanelState({
    sessions:gameSessions.listSessions(),
    players:loadPlayers(),
    findRoom:roomId=>rooms.get(roomId),
    isOpen:ws=>ws?.readyState===WebSocket.OPEN,
    examMode,
    examModes:[...examModes.values()],
    opStats:operationStatsCache.get(),
    examFinished:[...examFinished.values()],
  }),
  isOpen:ws=>ws.readyState===WebSocket.OPEN,
  send:(ws,state)=>ws.send(JSON.stringify({type:'panel_state',...state})),
  onBroadcast:()=>broadcastRankingLive(),
  hasSessions:()=>gameSessions.listSessions().length>0,
});
function broadcastPanelState(){ return panelBroadcaster.broadcast(); }
// Emite solo {name, score, grade} a los clientes de /ranking-live (sin datos sensibles)
function broadcastRankingLive(){
  if(rankingLiveClients.size===0) return;
  const live=gameSessions.listSessions()
    .filter(s=>s.status!=='finished'&&s.ws?.readyState===WebSocket.OPEN)
    .map(s=>({name:s.name, score:s.score||0, grade:s.grade||''}));
  const msg=JSON.stringify({type:'live_scores', sessions:live});
  rankingLiveClients.forEach(ws=>{
    if(ws.readyState!==WebSocket.OPEN) rankingLiveClients.delete(ws);
    else try{ ws.send(msg); }catch(e){}
  });
}
// El broadcaster conserva el throttle de 100 ms y el heartbeat dinámico.
function schedulePanelHeartbeat(){ panelBroadcaster.scheduleHeartbeat(); }
function schedulePanelBroadcast(){ return panelBroadcaster.scheduleBroadcast(); }
schedulePanelHeartbeat();

const MAESTRO_FRONTEND_ASSET_ROUTE = '/src/client/maestro/';
const MAESTRO_FRONTEND_ASSET_DIR = path.resolve(__dirname, 'src', 'client', 'maestro');
const MAESTRO_FRONTEND_ASSET_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const SHARED_FRONTEND_ASSET_ROUTE = '/src/client/shared/';
const SHARED_FRONTEND_ASSET_DIR = path.resolve(__dirname, 'src', 'client', 'shared');
const SHARED_FRONTEND_ASSET_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const RANKING_ASSET_ROUTE = '/ranking-assets/';
const RANKING_ASSET_DIR = path.resolve(__dirname, 'ranking-ui-build');
const RANKING_ASSET_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

function sendRankingFrontendAsset(res, requestPath) {
  let decodedPath;
  try { decodedPath = decodeURIComponent(requestPath); }
  catch (_) { res.writeHead(403); res.end(''); return; }
  if (!decodedPath.startsWith(RANKING_ASSET_ROUTE)) { res.writeHead(403); res.end(''); return; }
  const relativePath = decodedPath.slice(RANKING_ASSET_ROUTE.length);
  const filePath = path.resolve(RANKING_ASSET_DIR, relativePath);
  const allowedPrefix = RANKING_ASSET_DIR + path.sep;
  const contentType = RANKING_ASSET_TYPES[path.extname(filePath)];
  if (!relativePath || relativePath.includes('\0') || path.isAbsolute(relativePath) ||
      !filePath.startsWith(allowedPrefix) || !contentType) {
    res.writeHead(403); res.end(''); return;
  }
  try {
    const realBaseDir = fs.realpathSync(RANKING_ASSET_DIR);
    const realFilePath = fs.realpathSync(filePath);
    if (!realFilePath.startsWith(realBaseDir + path.sep)) { res.writeHead(403); res.end(''); return; }
    const asset = fs.readFileSync(realFilePath);
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400' });
    res.end(asset);
  } catch (_) { res.writeHead(404); res.end(''); }
}

function sendMaestroFrontendAsset(res, requestPath) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(requestPath);
  } catch (e) {
    res.writeHead(403);
    res.end('');
    return;
  }

  if (!decodedPath.startsWith(MAESTRO_FRONTEND_ASSET_ROUTE)) {
    res.writeHead(403);
    res.end('');
    return;
  }

  const relativePath = decodedPath.slice(MAESTRO_FRONTEND_ASSET_ROUTE.length);
  const filePath = path.resolve(MAESTRO_FRONTEND_ASSET_DIR, relativePath);
  const allowedPrefix = MAESTRO_FRONTEND_ASSET_DIR + path.sep;
  const contentType = MAESTRO_FRONTEND_ASSET_TYPES[path.extname(filePath)];
  if (
    !relativePath ||
    relativePath.includes('\0') ||
    path.isAbsolute(relativePath) ||
    !filePath.startsWith(allowedPrefix) ||
    !contentType
  ) {
    res.writeHead(403);
    res.end('');
    return;
  }

  try {
    const realBaseDir = fs.realpathSync(MAESTRO_FRONTEND_ASSET_DIR);
    const realFilePath = fs.realpathSync(filePath);
    if (!realFilePath.startsWith(realBaseDir + path.sep)) {
      res.writeHead(403);
      res.end('');
      return;
    }
    const asset = fs.readFileSync(realFilePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(asset);
  } catch (e) {
    res.writeHead(404);
    res.end('');
  }
}

function sendSharedFrontendAsset(res, requestPath) {
  let decodedPath;
  try { decodedPath = decodeURIComponent(requestPath); }
  catch (_) { res.writeHead(403); res.end(''); return; }
  if (!decodedPath.startsWith(SHARED_FRONTEND_ASSET_ROUTE)) { res.writeHead(403); res.end(''); return; }
  const relativePath = decodedPath.slice(SHARED_FRONTEND_ASSET_ROUTE.length);
  const filePath = path.resolve(SHARED_FRONTEND_ASSET_DIR, relativePath);
  const allowedPrefix = SHARED_FRONTEND_ASSET_DIR + path.sep;
  const contentType = SHARED_FRONTEND_ASSET_TYPES[path.extname(filePath)];
  if (!relativePath || relativePath.includes('\0') || path.isAbsolute(relativePath) ||
      !filePath.startsWith(allowedPrefix) || !contentType) {
    res.writeHead(403); res.end(''); return;
  }
  try {
    const realBaseDir = fs.realpathSync(SHARED_FRONTEND_ASSET_DIR);
    const realFilePath = fs.realpathSync(filePath);
    if (!realFilePath.startsWith(realBaseDir + path.sep)) { res.writeHead(403); res.end(''); return; }
    const asset = fs.readFileSync(realFilePath);
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
    res.end(asset);
  } catch (_) { res.writeHead(404); res.end(''); }
}


// ── HTTP Server ──────────────────────────────────────────────
const server=http.createServer((req,res)=>{
  const url=req.url.split('?')[0];
  if(url.startsWith('/api/')){
    try{evaluateAndSyncTestAvailability();}
    catch(error){L.err(`No se pudo sincronizar la disponibilidad de pruebas: ${error.message||error}`);}
  }

  if(req.method==='GET'&&url.startsWith(RANKING_ASSET_ROUTE)){
    sendRankingFrontendAsset(res,url);
    return;
  }

  // Cierre solicitado únicamente por el panel local. El token se genera al
  // arrancar el proceso y la comprobación de loopback evita exponer esta ruta
  // a los equipos de los alumnos.
  if(req.method==='POST'&&url==='/api/local/shutdown'){
    const remote=req.socket.remoteAddress||'';
    const loopback=remote==='127.0.0.1'||remote==='::1'||remote==='::ffff:127.0.0.1';
    const token=String(req.headers['x-math-attack-shutdown']||'');
    if(!LOCAL_SHUTDOWN_TOKEN||!loopback||token!==LOCAL_SHUTDOWN_TOKEN){
      res.writeHead(404);
      res.end('');
      return;
    }
    res.writeHead(202,{'Content-Type':'application/json'});
    res.end(JSON.stringify({ok:true}));
    setImmediate(shutdown);
    return;
  }

  // ── Servir Chart.js local ──
  if(req.method==='GET'&&url==='/chart.umd.min.js'){
    htmlPages.sendChart(req,res);
    return;
  }

  // Música ambiental creada para la pantalla de acceso y el escritorio del alumno.
  // Se sirven solo estos archivos (lista cerrada): un tema por sección del escritorio.
  // Con Content-Length y rangos (206) el navegador conoce la duración y no descarga el archivo varias veces.
  const MENU_MUSIC_FILES={
    '/assets/math-attack-menu-theme.wav':'math-attack-menu-theme.wav',
    '/assets/math-attack-challenge-theme.wav':'math-attack-challenge-theme.wav',
    '/assets/math-attack-battle-theme.wav':'math-attack-battle-theme.wav',
    '/assets/math-attack-duel-theme.wav':'math-attack-duel-theme.wav',
  };
  if((req.method==='GET'||req.method==='HEAD')&&Object.prototype.hasOwnProperty.call(MENU_MUSIC_FILES,url)){
    try{
      const file=path.join(__dirname,'assets',MENU_MUSIC_FILES[url]);
      const size=fs.statSync(file).size;
      const headers={'Content-Type':'audio/wav','Cache-Control':'public, max-age=86400','Accept-Ranges':'bytes'};
      const range=/^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range||''));
      let start=0,end=size-1,status=200;
      if(range&&(range[1]!==''||range[2]!=='')){
        if(range[1]===''){start=Math.max(0,size-Number(range[2]));}
        else{start=Number(range[1]);if(range[2]!=='')end=Math.min(Number(range[2]),size-1);}
        if(start>end||start>=size){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return;}
        status=206;headers['Content-Range']=`bytes ${start}-${end}/${size}`;
      }
      headers['Content-Length']=end-start+1;
      res.writeHead(status,headers);
      if(req.method==='HEAD'){res.end();return;}
      const stream=fs.createReadStream(file,{start,end});
      stream.on('error',()=>res.destroy());
      stream.pipe(res);
    }catch(_){res.writeHead(404);res.end('');}
    return;
  }

  // ── Assets frontend del maestro (directorio y extensiones restringidos) ──
  // Banco externo de problemas matemáticos para mantener liviano el HTML del juego.
  if(req.method==='GET'&&url==='/data/problemas.json'){
    try{
      let problems=problemBankService.readRaw();
      // Con una prueba de palabras clave en curso el banco público viaja sin las respuestas.
      const keywordExamRunning=testService.list().some(test=>['active','paused'].includes(test.status)&&test.configuration?.modes?.includes('problems')&&test.configuration.problemConfig?.kind==='keywords');
      if(keywordExamRunning)problems=JSON.stringify(JSON.parse(problems).map(({keywords,choices,...problem})=>problem));
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-cache'});
      res.end(problems);
    }catch(_){res.writeHead(404,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({ok:false,error:'Banco de problemas no disponible'}));}
    return;
  }

  if(req.method==='GET'&&url.startsWith(MAESTRO_FRONTEND_ASSET_ROUTE)){
    sendMaestroFrontendAsset(res,url);
    return;
  }

  if(req.method==='GET'&&url.startsWith(SHARED_FRONTEND_ASSET_ROUTE)){
    sendSharedFrontendAsset(res,url);
    return;
  }

  // ── Serve game HTML ──
  if(req.method==='GET'&&(url==='/'||url==='/math-attack.html'||url==='/juego')){
    htmlPages.sendGame(req,res);
    return;
  }

  const arcadeRouteMatch=url.match(/^\/arcade\/([a-z0-9-]+)$/);
  if(req.method==='GET'&&arcadeRouteMatch&&ARCADE_GAMES[arcadeRouteMatch[1]]){
    try{
      const gameId=arcadeRouteMatch[1],gameConfig=ARCADE_GAMES[gameId];
      const ticket=new URL(req.url,'http://localhost').searchParams.get('ticket')||'';
      const grant=arcadeLaunchTokens.get(ticket);
      const launch=grant&&arcadeLaunchTokensByRequest.get(grant.requestKey);
      if(!grant||grant.gameId!==gameId||grant.expiresAt<=Date.now()||!launch||launch.used||launch.gameToken!==ticket){
        arcadeLaunchTokens.delete(ticket);
        // Ticket usado, vencido (2 min) o inválido: casi siempre es una recarga (F5) de la ventana del juego.
        res.writeHead(403,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        res.end('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pase de juego usado</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#080b1a;color:#e2e8f0;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box"><main style="max-width:420px"><h1 style="font-size:22px;color:#c4b5fd;margin:0 0 12px">Este pase de juego ya se usó</h1><p>Cada pago abre una sola partida. Si recargaste la ventana, o el pase venció (dura 2 minutos), no se puede volver a abrir.</p><p>Cierra esta ventana y vuelve a <strong>Misiones</strong> para empezar una partida nueva.</p><button type="button" onclick="if(window.parent!==window)window.parent.postMessage({type:\'mathattack-arcade-finished\'},location.origin);window.close()" style="margin-top:8px;padding:10px 18px;border-radius:10px;border:1px solid #6d5bd0;background:#2a2260;color:#fff;font:700 15px system-ui,sans-serif;cursor:pointer">Volver al panel</button></main></body></html>');
        return;
      }
      // Se lee primero: si falla, el pase sigue vigente y el alumno puede reintentar sin volver a pagar.
      const game=fs.readFileSync(path.join(__dirname,'recursos',gameConfig.file),'utf8');
      arcadeLaunchTokens.delete(ticket);
      launch.used=true;
      launch.gameToken='';
      const player=resolveAuthenticatedWalletPlayer(loadPlayers(),grant.accountPlayerId);
      const arcadeName=String(player?.name||'JUGADOR').replace(/[^\wÁÉÍÓÚÑáéíóúñ ]/g,'').trim().slice(0,8).toUpperCase()||'JUGADOR';
      const safeArcadeName=JSON.stringify(arcadeName).replace(/</g,'\\u003c');
      const nameBootstrap=gameConfig.playerNameKey?`<script>try{localStorage.setItem(${JSON.stringify(gameConfig.playerNameKey)},${safeArcadeName})}catch(e){}</script>`:'';
      const openingBody=game.toLowerCase().indexOf('<body');
      const bodyEnd=openingBody>=0?game.indexOf('>',openingBody):-1;
      const namedGame=bodyEnd>=0?`${game.slice(0,bodyEnd+1)}${nameBootstrap}${game.slice(bodyEnd+1)}`:`${nameBootstrap}${game}`;
      const finishNotice='<script>(()=>{let sent=false;const notify=()=>{if(sent)return;sent=true;const target=window.parent!==window?window.parent:window.opener;target?.postMessage({type:"mathattack-arcade-finished"},location.origin)};const check=()=>{if(sent)return;const overlay=document.getElementById("ov")||document.getElementById("over")||document.getElementById("overOv"),title=overlay?.querySelector("h1,h2"),label=title?.textContent?.trim().toUpperCase();if(overlay&&!overlay.hidden&&(label==="FIN DE LA PARTIDA"||label==="FIN DEL JUEGO"||label==="¡GRACIAS POR JUGAR!"||label==="¡GANASTE!"||label==="¡NUEVO RÉCORD!"||label==="OVNI DERRIBADO"))notify()};document.addEventListener("click",event=>{if(event.target?.closest?.("#bQuit,[data-a=exit]"))notify()},true);new MutationObserver(check).observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});setInterval(check,400)})();</script>';
      const closingBody=namedGame.toLowerCase().lastIndexOf('</body>');
      const playableGame=closingBody>=0?`${namedGame.slice(0,closingBody)}${finishNotice}${namedGame.slice(closingBody)}`:`${namedGame}${finishNotice}`;
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(playableGame);
    }catch(_){sendJson(res,404,{ok:false,error:'El juego arcade no está disponible'});}
    return;
  }

  // ── Panel del maestro ──

  if(req.method==='GET'&&url==='/maestro'){
    L.panel(`Panel consultado desde ${req.socket.remoteAddress}`);
    htmlPages.sendMaestro(req,res);
    return;
  }

  if(req.method==='GET'&&url.startsWith('/maestro-clasico')){
    htmlPages.sendMaestroLegacy(req,res);
    return;
  }

  // ── Ranking ──
  if(req.method==='GET'&&url==='/ranking'){
    htmlPages.sendRanking(req,res);
    return;
  }

  // ── Sesion HTTP temporal de alumno; no participa aun en WebSocket ──
  if(req.method==='POST'&&url==='/api/student/auth'){
    return readBody(req,res,async body=>{
      let data;try{data=parseJsonObject(body);}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud invalida'});}
      const submittedPassword=data?.password??data?.pin;
      if(!data||typeof data.name!=='string'||(typeof submittedPassword!=='string'&&typeof submittedPassword!=='number'))return sendJson(res,400,{ok:false,error:'Solicitud inválida'});
      const password=String(submittedPassword);
      if([...password].length>64)return sendJson(res,401,{ok:false,error:'Credenciales invalidas'});
      const loginAttempt={account:data.name,ip:req.socket?.remoteAddress||'unknown'};
      const loginLimit=loginRateLimiter.check(loginAttempt);
      if(!loginLimit.allowed){
        const retryAfter=Math.max(1,Math.ceil(loginLimit.retryAfterMs/1000));
        res.writeHead(429,{'Content-Type':'application/json','Retry-After':String(retryAfter)});
        return res.end(JSON.stringify({ok:false,code:'LOGIN_RATE_LIMITED',error:`Demasiados intentos. Espera ${retryAfter} segundos y vuelve a intentar.`}));
      }
      const players=loadPlayers(),player=await authenticatePlayerAsync(players,data.name,password);
      if(!player){loginRateLimiter.recordFailure(loginAttempt);return sendJson(res,401,{ok:false,error:'Credenciales invalidas'});}
      loginRateLimiter.recordSuccess(loginAttempt);
      if(consumePasswordMigrationFlag(player))savePlayers(players);
      let accountPlayerId;try{accountPlayerId=resolveAccountPlayerId(player,buildLegacyIdentityMap(loadPlayers()));}catch(_){return sendJson(res,401,{ok:false,error:'Credenciales invalidas'});}
      const playerNameKey=String(player.name||'').trim().toLocaleLowerCase();
      const activeGame=gameSessions.listSessions().find(session=>{
        const sameAccount=session.accountPlayerId===accountPlayerId;
        const sameName=String(session.name||'').trim().toLocaleLowerCase()===playerNameKey;
        return (sameAccount||sameName)&&session.status==='playing'&&session.ws?.readyState===WebSocket.OPEN;
      });
      if(activeGame)return sendJson(res,409,{ok:false,code:'STUDENT_GAME_ACTIVE',error:'Ya hay una partida activa para esta cuenta. Termínala antes de iniciar sesión en otro dispositivo.'});
      const issued=studentHttpSessions.createStudentSession(accountPlayerId);
      L.conn(`[STUDENT_SESSION] event=created account=${accountPlayerId} session=${issued.session.sessionId} expiresAt=${new Date(issued.session.expiresAt).toISOString()} replaced=${issued.revokedSessionIds.length}`);
      for(const client of wss.clients){if(issued.revokedSessionIds?.includes(client._studentAuthSessionId)){try{client.close(4004,'student session replaced');}catch(_){}}}
      res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':studentSessionCookie(issued.token,req)});
      res.end(JSON.stringify({ok:true,student:{name:player.name},player:buildPlayerProfile(player),expiresAt:issued.session.expiresAt}));
    });
  }
  if(req.method==='POST'&&url==='/api/student/change-pin'){
    const studentToken=getStudentSessionToken(req),auth=studentHttpSessions.validateStudentSession(studentToken);
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Inicia sesión nuevamente para cambiar tu PIN.'});
    return readBody(req,res,async body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud inválida.'});}
      const currentPassword=String(data?.currentPassword??data?.currentPin??''),newPassword=String(data?.newPassword??data?.newPin??''),confirmPassword=String(data?.confirmPassword??data?.confirmPin??'');
      const passwordValidation=normalizePlayerPassword(newPassword);
      if(!passwordValidation.ok)return sendJson(res,400,{ok:false,error:passwordValidation.error});
      if(confirmPassword!==newPassword)return sendJson(res,422,{ok:false,error:'Las contraseñas nuevas no coinciden.'});
      if([...currentPassword].length>64)return sendJson(res,401,{ok:false,error:'La contrase\u00f1a actual es incorrecta.'});
      const players=loadPlayers();
      let player=findPlayerById(players,auth.session.accountPlayerId);
      if(!player){try{const identity=buildLegacyIdentityMap(players).byAccountId.get(auth.session.accountPlayerId);if(identity)player=players.find(item=>item.id===identity.publicPlayerId)||null;}catch(_){}}
      if(!player)return sendJson(res,404,{ok:false,error:'No se encontró la cuenta del alumno.'});
      if(!await verifyPlayerPasswordAsync(player,currentPassword))return sendJson(res,401,{ok:false,error:'La contraseña actual es incorrecta.'});
      if(newPassword===currentPassword)return sendJson(res,422,{ok:false,error:'La contraseña nueva debe ser diferente a la actual.'});
      const previousHash=player.passwordHash,previousPin=player.pin;
      const hadHash=Object.prototype.hasOwnProperty.call(player,'passwordHash'),hadPin=Object.prototype.hasOwnProperty.call(player,'pin');
      let notification;
      try{
        notification=pinChangeNotifications.record({studentId:player.id,studentName:player.name,source:'student'});
        await updatePlayerPinAsync(player,newPassword);
        await savePlayers(players);
      }catch(error){
        if(hadHash)player.passwordHash=previousHash;else delete player.passwordHash;
        if(hadPin)player.pin=previousPin;else delete player.pin;
        try{if(notification)pinChangeNotifications.remove(notification.id);}catch(rollbackError){L.err('[STUDENT_PASSWORD] No se pudo retirar el aviso tras fallo de guardado:',rollbackError?.message||rollbackError);}
        try{await savePlayers(players);}catch(rollbackError){L.err('[STUDENT_PASSWORD] No se pudo persistir la restauracion:',rollbackError?.message||rollbackError);}
        L.err('[STUDENT_PASSWORD] No se confirmo el cambio:',error?.message||error);
        return sendJson(res,500,{ok:false,error:'No se pudo guardar la nueva contrase\u00f1a. Intenta de nuevo.'});
      }
      const sessionId=auth.session.sessionId;
      studentHttpSessions.revokeStudentSession(studentToken);
      if(sessionId)for(const client of wss.clients){if(client._studentAuthSessionId===sessionId){try{client.close(4005,'student pin changed');}catch(_){}}}
      res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':studentSessionCookie('',req,0)});
      return res.end(JSON.stringify({ok:true,requiresLogin:true,message:'Contraseña actualizada. Inicia sesión con la nueva contraseña.'}));
    });
  }
  const studentThemeMatch=url.match(/^\/api\/student\/themes(?:\/(purchase|select))?$/);
  if(studentThemeMatch){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Inicia sesión para administrar tus temas.'});
    const players=loadPlayers(),player=resolveAuthenticatedWalletPlayer(players,auth.session.accountPlayerId);
    if(!player)return sendJson(res,404,{ok:false,error:'No se encontró la cuenta del jugador.'});
    if(req.method==='GET'){
      const state=getThemeState(player);
      return sendJson(res,200,{ok:true,catalog:THEMES,themeId:state.active,ownedThemes:state.owned,aureos:Number(player.aureos)||0});
    }
    if(req.method!=='POST')return sendJson(res,405,{ok:false,error:'Método no permitido.'});
    const action=studentThemeMatch[1];
    if(!action)return sendJson(res,404,{ok:false,error:'Acción de tema no válida.'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud inválida.'});}
      const result=action==='purchase'?purchaseTheme(player,data.themeId):selectTheme(player,data.themeId);
      if(!result.ok)return sendJson(res,result.error==='Áureos insuficientes'?409:422,{ok:false,...result});
      if(action==='purchase')logAureosTx(player,-result.price,`compra_tema:${result.themeId}`);
      try{savePlayers(players);}catch(error){return sendJson(res,500,{ok:false,error:'No se pudo guardar el cambio. Inténtalo de nuevo.'});}
      if(action==='purchase')broadcastWalletUpdate(player);
      const state=getThemeState(player);
      return sendJson(res,200,{ok:true,themeId:state.active,ownedThemes:state.owned,aureos:Number(player.aureos)||0});
    });
  }
  const numberSenseProgressUrl='/api/student/number-sense-progress';
  if(req.method==='POST'&&url.split('?')[0]===numberSenseProgressUrl){
    return sendJson(res,410,{ok:false,error:'El envío directo de conteos fue deshabilitado; completa una evaluación Subir nivel'});
  }
  if(url.split('?')[0]==='/api/student/pending-game'&&['GET','PUT','DELETE'].includes(req.method)){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    const account=auth.session.accountPlayerId;
    if(req.method==='GET')return sendJson(res,200,{ok:true,pending:pendingGames.get(account)});
    if(req.method==='DELETE'){pendingGames.remove(account);return sendJson(res,200,{ok:true});}
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      try{return pendingGames.save(account,data)?sendJson(res,200,{ok:true}):sendJson(res,400,{ok:false,error:'Partida no valida'});}
      catch(error){L.err(`No se pudo guardar la partida pendiente: ${error.message}`);return sendJson(res,500,{ok:false,error:'No se pudo guardar'});}
    });
  }
  if(req.method==='POST'&&url.split('?')[0]==='/api/student/number-sense-attempts'){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      const {mode,level}=data||{};
      if(!['number-writing','number-reading'].includes(mode)||!Number.isInteger(level)||level<1||level>6)return sendJson(res,400,{ok:false,error:'Modo o nivel de evaluación invalido'});
      const now=Date.now();
      for(const [id,attempt] of numberSenseAttempts)if(attempt.expiresAt<=now)numberSenseAttempts.delete(id);
      try{
        const root=readNumberSenseProgressStore(),progress=normalizeNumberSenseProgress(root.players?.[auth.session.accountPlayerId]?.[mode]);
        if(level!==progress.unlockedDigits)return sendJson(res,409,{ok:false,error:`Debes completar el nivel ${progress.unlockedDigits} actualmente desbloqueado`});
        const activeCount=[...numberSenseAttempts.values()].filter(attempt=>attempt.accountPlayerId===auth.session.accountPlayerId&&attempt.status==='in_progress'&&attempt.expiresAt>now).length;
        if(activeCount>=3)return sendJson(res,429,{ok:false,error:'Ya tienes demasiadas evaluaciones en curso'});
        const min=level===1?0:Math.pow(10,level-1),max=Math.pow(10,level)-1;
        let values;
        if(level===1){
          const domain=Array.from({length:10},(_,index)=>index);values=[];
          while(values.length<20){
            const cycle=domain.slice();
            for(let index=cycle.length-1;index>0;index--){const swap=crypto.randomInt(index+1);[cycle[index],cycle[swap]]=[cycle[swap],cycle[index]];}
            values.push(...cycle.slice(0,20-values.length));
          }
        }else values=Array.from({length:20},()=>crypto.randomInt(min,max+1));
        const questions=values.map(value=>{
          return {value,prompt:mode==='number-writing'?numberSenseNumberToSpanish(value):value.toLocaleString('es-MX')};
        });
        const attemptId=crypto.randomBytes(24).toString('base64url');
        numberSenseAttempts.set(attemptId,{attemptId,accountPlayerId:auth.session.accountPlayerId,mode,level,questions,answers:[],createdAt:now,expiresAt:now+NUMBER_SENSE_ATTEMPT_TTL_MS,status:'in_progress'});
        return sendJson(res,201,{ok:true,attemptId,mode,level,total:20,expiresAt:now+NUMBER_SENSE_ATTEMPT_TTL_MS,questions:questions.map((question,index)=>({index,prompt:question.prompt}))});
      }catch(error){L.err(`No se pudo iniciar evaluación de sentido numerico: ${error.message}`);return sendJson(res,500,{ok:false,error:'No se pudo iniciar la evaluación'});}
    });
  }
  const numberSenseAttemptMatch=url.match(/^\/api\/student\/number-sense-attempts\/([A-Za-z0-9_-]+)\/(answer|finish)$/);
  if(req.method==='POST'&&numberSenseAttemptMatch){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    const [,attemptId,action]=numberSenseAttemptMatch;
    const attempt=numberSenseAttempts.get(attemptId);
    if(!attempt)return sendJson(res,404,{ok:false,error:'Evaluación no encontrada'});
    if(attempt.accountPlayerId!==auth.session.accountPlayerId)return sendJson(res,404,{ok:false,error:'Evaluación no encontrada'});
    if(attempt.expiresAt<=Date.now()){numberSenseAttempts.delete(attemptId);return sendJson(res,410,{ok:false,error:'La evaluación expiró; inicia una nueva'});}
    if(attempt.status!=='in_progress')return sendJson(res,409,{ok:false,error:'La evaluación ya fue cerrada'});
    if(action==='answer'){
      return readBody(req,res,body=>{
        if(attempt.expiresAt<=Date.now()){numberSenseAttempts.delete(attemptId);return sendJson(res,410,{ok:false,error:'La evaluación expiró; inicia una nueva'});}
        if(attempt.status!=='in_progress')return sendJson(res,409,{ok:false,error:'La evaluación ya fue cerrada'});
        let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
        if(!Number.isInteger(data?.index)||(typeof data?.answer!=='string'&&typeof data?.answer!=='number')||String(data.answer).length>100)return sendJson(res,400,{ok:false,error:'Respuesta invalida'});
        if(data.index!==attempt.answers.length)return sendJson(res,409,{ok:false,error:`Se esperaba la pregunta ${attempt.answers.length}`,expected:attempt.answers.length});
        try{
          const progress=normalizeNumberSenseProgress(readNumberSenseProgressStore().players?.[auth.session.accountPlayerId]?.[attempt.mode]);
          if(progress.unlockedDigits!==attempt.level)return sendJson(res,409,{ok:false,error:'El nivel desbloqueado cambió; inicia otra evaluación'});
        }catch(error){L.err(`No se pudo validar nivel de evaluación: ${error.message}`);return sendJson(res,500,{ok:false,error:'No se pudo validar la evaluación'});}
        const correct=checkNumberSenseAnswer(attempt,data.index,data.answer);
        attempt.answers.push(correct);
        return sendJson(res,200,{ok:true,index:data.index,correct,answered:attempt.answers.length,total:20});
      });
    }
    return readBody(req,res,body=>{
      if(attempt.expiresAt<=Date.now()){numberSenseAttempts.delete(attemptId);return sendJson(res,410,{ok:false,error:'La evaluación expiró; inicia una nueva'});}
      if(attempt.status!=='in_progress')return sendJson(res,409,{ok:false,error:'La evaluación ya fue cerrada'});
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(data&&typeof data==='object'&&Object.keys(data).length)return sendJson(res,400,{ok:false,error:'El cierre no acepta conteos enviados por el cliente'});
      if(attempt.answers.length!==20)return sendJson(res,409,{ok:false,error:`La evaluación requiere 20 respuestas; llevas ${attempt.answers.length}`});
      try{
        const root=readNumberSenseProgressStore();if(!root.players||typeof root.players!=='object')root.players={};
        const modes=root.players[auth.session.accountPlayerId]||{};const progress=normalizeNumberSenseProgress(modes[attempt.mode]);
        if(progress.unlockedDigits!==attempt.level)return sendJson(res,409,{ok:false,error:'El nivel desbloqueado cambió; esta evaluación no puede avanzar'});
        const correct=attempt.answers.filter(Boolean).length,total=20,accuracyExact=correct/total*100,accuracy=Math.floor(accuracyExact*10)/10,passed=accuracyExact>=95;
        progress.bestByLevel[attempt.level]=Math.max(Number(progress.bestByLevel[attempt.level])||0,accuracy);
        const unlockedNext=passed&&attempt.level===progress.unlockedDigits&&attempt.level<6;
        if(unlockedNext)progress.unlockedDigits=attempt.level+1;
        modes[attempt.mode]=progress;root.players[auth.session.accountPlayerId]=modes;
        saveNumberSenseProgressStore(root);
        attempt.status='finished';attempt.finishedAt=Date.now();
        const result={correct,total,accuracy,passed,unlockedNext,completedAll:attempt.level===6&&passed,progress};attempt.result=result;
        return sendJson(res,200,{ok:true,attemptId,mode:attempt.mode,level:attempt.level,...result});
      }catch(error){L.err(`No se pudo guardar progreso de sentido numerico: ${error.message}`);return sendJson(res,500,{ok:false,error:'No se pudo guardar el progreso'});}
    });
  }
  if(req.method==='GET'&&url.split('?')[0]===numberSenseProgressUrl){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    try{
      const root=readNumberSenseProgressStore(),modes=root.players?.[auth.session.accountPlayerId]||{};
      return sendJson(res,200,{ok:true,progress:{'number-writing':normalizeNumberSenseProgress(modes['number-writing']),'number-reading':normalizeNumberSenseProgress(modes['number-reading'])}});
    }catch(error){L.err(`No se pudo leer progreso de sentido numerico: ${error.message}`);return sendJson(res,500,{ok:false,error:'No se pudo leer el progreso'});}
  }  // Historial personal terminado: la identidad viene solo de la sesión autenticada.
  if(req.method==='GET'&&url.split('?')[0]==='/api/student/tests/recent-results'){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    try{return sendJson(res,200,{ok:true,...studentTestStatsService.listRecentFinished(auth.session.accountPlayerId,5)});}
    catch(error){return sendJson(res,422,{ok:false,error:'No se pudo consultar el historial personal'});}
  }
  // Lista privada de pruebas: se deriva la identidad exclusivamente de la cookie.
  if(req.method==='GET'&&url.split('?')[0]==='/api/student/tests'){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    testService.evaluateAvailability();
    const players=loadPlayers();
    const player=findPlayerById(players,auth.session.accountPlayerId)||players.find(p=>{try{return resolveAccountPlayerId(p,buildLegacyIdentityMap(players))===auth.session.accountPlayerId;}catch(_){return false;}});
    if(!player)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    const rows=testService.list().filter(test=>(test.status==='active'||test.status==='paused'||test.status==='closed')&&testService.isEligible(test.testId,auth.session.accountPlayerId)&&(test.status!=='closed'||testService.studentCanAccess(test.testId,auth.session.accountPlayerId))).map(test=>{
      const attempts=testService.listAttempts(test.testId,{accountPlayerId:auth.session.accountPlayerId}).filter(item=>!['deleted','restarted'].includes(item.status));
      const open=attempts.find(item=>['started','in_progress','disconnected','reconnected','paused'].includes(item.status))||null;
      const participationClosed=(testStore.load().rewardSettlements||[]).some(item=>item.testId===test.testId&&item.accountPlayerId===auth.session.accountPlayerId&&['pending','completed'].includes(item.status));
      const cfg=test.configurationSnapshot||test.configuration||{};
      const maximum=[1,2,3].includes(Number(cfg.allowedAttempts))?Number(cfg.allowedAttempts):1;
      const used=attempts.filter(item=>['finished','incomplete'].includes(item.status)).length;
      const view=open?studentAttemptView(open,test):null;
      return {test:{testId:test.testId,title:test.title,folio:test.folio,description:test.description,status:test.status,startsAt:test.startsAt||null,closesAt:test.closesAt||null},availability:participationClosed?'closed':test.status==='closed'?open?.status==='paused'?'paused':'in_progress':test.status==='paused'||open?.status==='paused'?'paused':open?'in_progress':used>=maximum?'exhausted':'available',attemptsUsed:used,attemptsAllowed:maximum,attempt:view};
    });
    return sendJson(res,200,{ok:true,tests:rows});
  }
  // ── Intentos de alumno: identidad exclusivamente derivada de la cookie de sesion ──
  const studentAttemptMatch=url.match(/^\/api\/student\/tests\/([A-Za-z0-9-]+)\/attempts(?:\/([0-9a-f-]+)(?:\/start)?)?$/i);
  if(studentAttemptMatch){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    const player=findPlayerById(loadPlayers(),auth.session.accountPlayerId)||loadPlayers().find(p=>{try{return resolveAccountPlayerId(p,buildLegacyIdentityMap(loadPlayers()))===auth.session.accountPlayerId;}catch(_){return false;}});
    if(!player)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    try{const testId=resolveStudentTestIdentifier(studentAttemptMatch[1]);if(req.method==='GET'&&studentAttemptMatch[2]){const attempt=testService.getStudentAttempt(testId,studentAttemptMatch[2],auth.session.accountPlayerId);return sendJson(res,200,{ok:true,attempt:studentAttemptView(attempt,testService.get(testId))});}if(req.method==='POST'&&!studentAttemptMatch[2]){const attempt=testService.createStudentAttempt({testId,accountPlayerId:auth.session.accountPlayerId,groupId:player.grade||'',studentSnapshot:{name:player.name,grade:player.grade||''}});return sendJson(res,201,{ok:true,attempt:studentAttemptView(attempt,testService.get(testId))});}if(req.method==='POST'&&studentAttemptMatch[2]){const attempt=testService.startStudentAttempt(studentAttemptMatch[2],auth.session.accountPlayerId,player.grade||'',testId);return sendJson(res,200,{ok:true,attempt:studentAttemptView(attempt,testService.get(testId))});}}catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrado/.test(msg)?404:/no asignado|no elegible/.test(msg)?403:/ya existe/.test(msg)?409:422,{ok:false,error:msg});}
    return sendJson(res,404,{ok:false,error:'Ruta no encontrada'});
  }
  const studentFlowMatch=url.match(/^\/api\/student\/tests\/([A-Za-z0-9-]+)\/attempts\/([0-9a-f-]+)\/(answer|disconnect|reconnect|finish)$/i);
  if(studentFlowMatch){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    let resolvedTestId;try{resolvedTestId=resolveStudentTestIdentifier(studentFlowMatch[1]);}catch(error){return sendJson(res,404,{ok:false,error:error.message});}const input={testId:resolvedTestId,attemptId:studentFlowMatch[2],accountPlayerId:auth.session.accountPlayerId};
    const action=studentFlowMatch[3].toLowerCase();
    const run=data=>{try{let result;if(action==='answer')result=testService.answerStudentQuestion({...data,...input});else if(action==='disconnect')result={attempt:testService.disconnectStudentAttempt(input),duplicate:false};else if(action==='reconnect')result={attempt:testService.reconnectStudentAttempt(input),duplicate:false};else result=testService.finishStudentAttempt({...data,...input});const test=testService.get(input.testId);return sendJson(res,200,{ok:true,duplicate:result.duplicate===true,correct:result.correct,attempt:studentAttemptView(result.attempt,test),result:result.result||null});}catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrado/.test(msg)?404:/no elegible/.test(msg)?403:/contradictorio|ya respondida/.test(msg)?409:/no activo|no finalizable|invalida/.test(msg)?422:422,{ok:false,error:msg});}};
    if(req.method!=='POST')return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
    if(action==='disconnect'||action==='reconnect')return run({});
    return readBody(req,res,body=>{let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud invalida'});}return run(data);});
  }
  const checkpointMatch=url.match(/^\/api\/student\/tests\/([A-Za-z0-9-]+)\/attempts\/([0-9a-f-]+)\/checkpoint(?:\/(\d+))?$/i);
  if(checkpointMatch){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    let resolvedTestId;try{resolvedTestId=resolveStudentTestIdentifier(checkpointMatch[1]);}catch(error){return sendJson(res,404,{ok:false,error:error.message});}const input={testId:resolvedTestId,attemptId:checkpointMatch[2],accountPlayerId:auth.session.accountPlayerId};
    try{
      if(req.method==='POST')return readBody(req,res,body=>{let data;try{data=parseJsonObject(body);}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud invalida'});}try{testService.assertStudentEligible(input.testId,input.accountPlayerId);const result=attemptCheckpointService.saveAttemptCheckpoint({...data,...input});return sendJson(res,result.duplicate?200:201,{ok:true,checkpoint:result.checkpoint,duplicate:result.duplicate});}catch(e){return sendJson(res,/no elegible/.test(e.message)?403:/antigua/.test(e.message)?409:/propietario/.test(e.message)?403:422,{ok:false,error:e.message});}});
      if(req.method==='GET'){testService.assertStudentEligible(input.testId,input.accountPlayerId);const checkpoint=checkpointMatch[3]?attemptCheckpointService.getAttemptCheckpointByRevision({...input,revision:Number(checkpointMatch[3])}):attemptCheckpointService.getLatestAttemptCheckpoint(input);return checkpoint?sendJson(res,200,{ok:true,checkpoint}):sendJson(res,404,{ok:false,error:'Checkpoint no encontrado'});}
    }catch(e){return sendJson(res,/no elegible|propietario/.test(e.message)?403:404,{ok:false,error:/no elegible/.test(e.message)?e.message:'Checkpoint no encontrado'});}
    return sendJson(res,404,{ok:false,error:'Ruta no encontrada'});
  }
  const supervisionMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/attempts(?:\/([0-9a-f-]+))?$/i);
  if(req.method==='GET'&&url.split('?')[0]==='/api/maestro/tests'){
    if(!requireAdmin(req,res))return;
    const query=new URL('http://x'+req.url).searchParams;
    const allowed=new Set(['status','groupId','from','to','sort','order','limit','offset','includeArchived','pwd','password']);
    for(const key of query.keys())if(!allowed.has(key))return sendJson(res,400,{ok:false,error:'Parametro invalido'});
    try{
      testService.evaluateAvailability();
      const tests=testLibraryService.list({status:query.get('status')||'',groupId:query.get('groupId')||'',from:query.get('from')||'',to:query.get('to')||'',sort:query.get('sort')||'updatedAt',direction:query.get('order')||'desc',limit:query.has('limit')?query.get('limit'):50,offset:query.has('offset')?query.get('offset'):0,includeArchived:query.get('includeArchived')==='1'});
      return sendJson(res,200,{ok:true,tests});
    }catch(e){return sendJson(res,422,{ok:false,error:e.message||'Solicitud invalida'});}
  }
  if(req.method==='DELETE'&&url==='/api/maestro/tests/purge-finished'){
    return readBody(req,res,body=>{
      let data={};try{data=body?parseJsonObject(body):{};}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!requireAdmin(req,res,data))return;
      if(data.confirmation!=='DELETE_FINISHED_TESTS')return sendJson(res,400,{ok:false,error:'Confirmacion requerida'});
      try{return sendJson(res,200,{ok:true,...testService.deleteFinishedTests(),rankingPublicationsPreserved:true});}
      catch(e){return sendJson(res,422,{ok:false,error:e.message||'No se pudieron eliminar las pruebas finalizadas'});}
    });
  }
  if(supervisionMatch&&req.method==='GET'){
    if(!requireAdmin(req,res))return;
    const raw=new URL('http://x'+req.url).searchParams,allowed=['status','groupId','accountPlayerId','connectionState','sort','order','limit','offset','pwd','password'];for(const key of raw.keys())if(!allowed.includes(key))return sendJson(res,400,{ok:false,error:'Parametro invalido'});const filters={};for(const key of ['status','groupId','accountPlayerId','connectionState','sort','limit','offset'])if(raw.has(key))filters[key]=raw.get(key);if(raw.has('order'))filters.direction=raw.get('order');
    try{const players=loadPlayers(),identityMap=buildLegacyIdentityMap(players),root=testStore.load(),value=supervisionMatch[2]?testSupervisionService.getTestAttempt(supervisionMatch[1],supervisionMatch[2]):testSupervisionService.listTestAttempts(supervisionMatch[1],filters);const enrich=supervisionMatch[2]?enrichSupervisionAttempt(value,players,identityMap,root):value.map(item=>enrichSupervisionAttempt(item,players,identityMap,root));return sendJson(res,200,supervisionMatch[2]?{ok:true,attempt:enrich}:{ok:true,attempts:enrich});}catch(e){return sendJson(res,/no encontrada|no encontrado/.test(e.message)?404:422,{ok:false,error:e.message});}
  }
  const participationDeleteMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/participants\/([0-9a-f-]+)\/participation$/i);
  if(participationDeleteMatch){
    if(req.method!=='DELETE')return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!data||typeof data!=='object'||Array.isArray(data))return sendJson(res,400,{ok:false,error:'Solicitud invalida'});
      if(!requireAdmin(req,res,data))return;
      const [testId,accountPlayerId]=participationDeleteMatch.slice(1);
      if(typeof data.eventId!=='string'||data.eventId.length>100)return sendJson(res,400,{ok:false,error:'eventId invalido'});
      if(typeof data.reason!=='string'||!data.reason.trim()||data.reason.length>500)return sendJson(res,400,{ok:false,error:'motivo obligatorio'});
      if(!attemptActionRoot.tests.some(test=>test.testId===testId))return sendJson(res,404,{ok:false,error:'Prueba no encontrada'});
      try{
        const result=attemptActionService.deleteParticipation({testId,accountPlayerId,actor:'admin',eventId:data.eventId,reason:data.reason.trim()});
        return sendJson(res,200,{ok:true,duplicate:!!result.duplicate,deletedCount:result.duplicate?0:result.attempts.length});
      }catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrada|no encontrado/.test(msg)?404:/autorizado/.test(msg)?403:422,{ok:false,error:msg});}
    });
  }
  const attemptActionMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/attempts\/([0-9a-f-]+)\/actions$/i);
  if(attemptActionMatch){
    if(req.method!=='POST')return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!data||typeof data!=='object'||Array.isArray(data))return sendJson(res,400,{ok:false,error:'Solicitud invalida'});
      if(!requireAdmin(req,res,data))return;
      const [testId,attemptId]=attemptActionMatch.slice(1);
      const actions={pause:'pauseAttempt',resume:'resumeAttempt',close:'closeAttempt',allowReentry:'allowReentry',reopen:'reopenAttempt',restart:'restartAttempt',markIncomplete:'markAttemptIncomplete',delete:'deleteAttemptLogically'};
      const action=data.action;
      if(typeof action!=='string'||!Object.prototype.hasOwnProperty.call(actions,action))return sendJson(res,400,{ok:false,error:'Accion invalida'});
      if(data.testId!==undefined&&data.testId!==testId||data.attemptId!==undefined&&data.attemptId!==attemptId)return sendJson(res,400,{ok:false,error:'Identificador inconsistente'});
      if(!Number.isInteger(data.revision)||data.revision<1)return sendJson(res,400,{ok:false,error:'revision invalida'});
      if(typeof data.eventId!=='string'||data.eventId.length>100)return sendJson(res,400,{ok:false,error:'eventId invalido'});
      if(typeof data.reason!=='string'||!data.reason.trim()||data.reason.length>500)return sendJson(res,400,{ok:false,error:'motivo obligatorio'});
      if(!attemptActionRoot.tests.some(t=>t.testId===testId))return sendJson(res,404,{ok:false,error:'Prueba no encontrada'});
      const input={testId,attemptId,actor:'admin',revision:data.revision,eventId:data.eventId,reason:data.reason.trim()};
      try{
        const result=attemptActionService[actions[action]](input);
        if(action==='pause'||action==='resume'){
          const player=findPlayerById(loadPlayers(),result.attempt.accountPlayerId);
          const type=action==='pause'?'exam_paused':'exam_resumed',payload=JSON.stringify({type,testId,attemptId});
          gameSessions.listSessions().forEach(session=>{const sameId=session.accountPlayerId===result.attempt.accountPlayerId||session.playerId===result.attempt.accountPlayerId;const sameName=player&&String(session.name||'').toLowerCase()===String(player.name||'').toLowerCase();if((sameId||sameName)&&session.ws?.readyState===WebSocket.OPEN)session.ws.send(payload);});
        }
        const safe=a=>a?{attemptId:a.attemptId,testId:a.testId,accountPlayerId:a.accountPlayerId,parentAttemptId:a.parentAttemptId,status:a.status,revision:a.revision,origin:a.origin,official:a.official,startedAt:a.startedAt,updatedAt:a.updatedAt,finishedAt:a.finishedAt,deletedAt:a.deletedAt}:null;
        return sendJson(res,200,{ok:true,action,duplicate:!!result.duplicate,attempt:safe(result.attempt),newAttempt:safe(result.newAttempt)});
      }catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrado|no disponible/.test(msg)?404:/inconsistente/.test(msg)?409:/Transici/.test(msg)?409:/revision antigua/.test(msg)?409:/autorizado/.test(msg)?403:422,{ok:false,error:msg});}
    });
  }
  const officialListMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/official-attempts$/i);
  const officialAttemptMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/attempts\/([0-9a-f-]+)\/official$/i);
  const publicationMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/attempts\/([0-9a-f-]+)\/ranking-publication$/i);
  if(officialListMatch||officialAttemptMatch||publicationMatch){
    if(req.method==='GET'){
      if(!requireAdmin(req,res))return;
      try{if(officialListMatch)return sendJson(res,200,{ok:true,officialAttempts:officialAttemptService.listOfficialAttempts(officialListMatch[1])});if(officialAttemptMatch)return sendJson(res,200,{ok:true,officialAttempt:officialAttemptService.getOfficialAttempt({testId:officialAttemptMatch[1],attemptId:officialAttemptMatch[2]})});return sendJson(res,200,{ok:true,publication:officialAttemptService.getPublication({testId:publicationMatch[1],attemptId:publicationMatch[2]})});}
      catch(e){return sendJson(res,/no encontrada|no encontrado/.test(e.message)?404:422,{ok:false,error:e.message});}
    }
    if(req.method!=='POST')return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!data||typeof data!=='object'||Array.isArray(data))return sendJson(res,400,{ok:false,error:'Solicitud invalida'});
      if(!requireAdmin(req,res,data))return;
      const testId=(officialAttemptMatch||publicationMatch)[1],attemptId=(officialAttemptMatch||publicationMatch)[2];
      if(data.testId!==undefined&&data.testId!==testId||data.attemptId!==undefined&&data.attemptId!==attemptId)return sendJson(res,400,{ok:false,error:'Identificador inconsistente'});
      const expectedAction=officialAttemptMatch?'officialize':'publish';if(data.action!==undefined&&data.action!==expectedAction)return sendJson(res,400,{ok:false,error:'Operacion invalida'});
      const input={testId,attemptId,accountPlayerId:data.accountPlayerId,actor:'admin',eventId:data.eventId,reason:data.reason};
      try{
        if(officialAttemptMatch){const result=officialAttemptService.officialize({...input});return sendJson(res,200,{ok:true,officialAttempt:result.officialAttempt,duplicate:!!result.duplicate});}
        const result=officialAttemptService.publish({...input});return sendJson(res,200,{ok:true,publication:result.publication?{rankingPublicationId:result.publication.rankingPublicationId,testId:result.publication.testId,attemptId:result.publication.attemptId,officialAttemptId:result.publication.officialAttemptId,publishedAt:result.publication.publishedAt,actor:result.publication.actor}:null,duplicate:!!result.duplicate});
      }catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrada|no encontrado/.test(msg)?404:/autorizado/.test(msg)?403:/prueba debe detenerse|ya existe|contradictorio|inconsistente/.test(msg)?409:/no oficializable|no publicable|resultado invalido|motivo obligatorio/.test(msg)?422:400,{ok:false,error:msg});}
    });
  }
  const rewardPreviewMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/attempts\/([0-9a-f-]+)\/rewards\/preview$/i);
  if(req.method==='GET'&&rewardPreviewMatch){if(!requireAdmin(req,res))return;try{return sendJson(res,200,{ok:true,preview:officialRewardService.preview({testId:rewardPreviewMatch[1],attemptId:rewardPreviewMatch[2]})});}catch(e){return sendJson(res,/no encontrado/.test(e.message)?404:/prueba debe detenerse/.test(e.message)?409:422,{ok:false,error:e.message});}}
  const rewardSettlementMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/attempts\/([0-9a-f-]+)\/rewards$/i);
  if(rewardSettlementMatch){
    if(!requireAdmin(req,res))return;
    const [testId,attemptId]=rewardSettlementMatch.slice(1);
    if(req.method==='GET'){
      try{
        const query=new URL('http://x'+req.url).searchParams;
        const settlement=officialRewardService.getSettlement({
          testId,attemptId,officialAttemptId:query.get('officialAttemptId'),rankingPublicationId:query.get('rankingPublicationId'),
        });
        return settlement?sendJson(res,200,{ok:true,settlement}):sendJson(res,404,{ok:false,error:'Liquidacion no encontrada'});
      }catch(e){return sendJson(res,422,{ok:false,error:e.message});}
    }
    if(req.method!=='POST')return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!data||typeof data!=='object'||Array.isArray(data))return sendJson(res,400,{ok:false,error:'Solicitud invalida'});
      if(!requireAdmin(req,res,data))return;
      if(data.testId!==undefined&&data.testId!==testId||data.attemptId!==undefined&&data.attemptId!==attemptId)return sendJson(res,400,{ok:false,error:'Identificador inconsistente'});
      if(data.action!==undefined&&data.action!=='settle')return sendJson(res,400,{ok:false,error:'Operacion invalida'});
      const input={
        testId,attemptId,officialAttemptId:data.officialAttemptId,
        rankingPublicationId:data.rankingPublicationId,accountPlayerId:data.accountPlayerId,
        actor:'admin',eventId:data.eventId,reason:data.reason,
      };
      try{
        const result=officialRewardService.settle(input);
        return sendJson(res,result.duplicate?200:201,{ok:true,settlement:result.settlement,duplicate:!!result.duplicate});
      }catch(e){
        const msg=e.message||'Solicitud invalida';
        return sendJson(res,/no encontrado|no liquidable/.test(msg)?404:/autorizado/.test(msg)?403:/prueba debe detenerse|ya existe|contradictorio|inconsistente|pertenece/.test(msg)?409:/motivo|invalido/.test(msg)?422:400,{ok:false,error:msg});
      }
    });
  }
  if(req.method==='POST'&&url==='/api/student/logout'){
    const token=getStudentSessionToken(req),session=studentHttpSessions.getStudentSession(token);
    studentHttpSessions.revokeStudentSession(token);
    if(session)L.conn(`[STUDENT_SESSION] event=logout account=${session.accountPlayerId} session=${session.sessionId}`);
    if(session?.sessionId)for(const client of wss.clients){if(client._studentAuthSessionId===session.sessionId){try{client.close(1000,'student logout');}catch(_){}}}
    res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':studentSessionCookie('',req,0)});res.end(JSON.stringify({ok:true}));return;
  }
  if(req.method==='POST'&&url==='/api/players/sync'){
    const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
    if(!auth.ok)return sendJson(res,401,{ok:false,error:'Sesion no valida'});
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud invalida'});}
      if(!data||typeof data!=='object'||Array.isArray(data))return sendJson(res,400,{ok:false,error:'Solicitud invalida'});
      const players=loadPlayers();
      const player=findPlayerById(players,auth.session.accountPlayerId)||players.find(item=>{
        try{return resolveAccountPlayerId(item,buildLegacyIdentityMap(players))===auth.session.accountPlayerId;}catch(_){return false;}
      });
      if(!player)return sendJson(res,404,{ok:false,error:'Cuenta no encontrada'});
      if(data.id!=null&&String(data.id)!==String(player.id))return sendJson(res,403,{ok:false,error:'La cuenta no coincide con la sesion'});
      return sendJson(res,200,{ok:true,aureos:Math.max(0,Number(player.aureos)||0)});
    });
  }
  if(req.method==='POST'&&url==='/api/student/session/refresh'){
    const token=getStudentSessionToken(req),previous=studentHttpSessions.validateStudentSession(token);
    const rotated=studentHttpSessions.rotateStudentSession(token);
    if(!rotated.ok){L.disc(`[STUDENT_SESSION] event=refresh_failed code=${rotated.code||'UNKNOWN'} session=${previous.session?.sessionId||'unknown'}`);return sendJson(res,401,{ok:false,error:'Sesion no valida'});}
    if(previous.ok)for(const client of wss.clients){if(client._studentAuthSessionId===previous.session.sessionId)client._studentAuthSessionId=rotated.session.sessionId;}
    L.conn(`[STUDENT_SESSION] event=refreshed account=${rotated.session.accountPlayerId} session=${rotated.session.sessionId} expiresAt=${new Date(rotated.session.expiresAt).toISOString()} wsUpdated=${previous.ok}`);
    res.writeHead(200,{'Content-Type':'application/json','Set-Cookie':studentSessionCookie(rotated.token,req)});
    res.end(JSON.stringify({ok:true,expiresAt:rotated.session.expiresAt}));return;
  }

  if(adminRoutes.matches(req)){
    adminRoutes.handle(req,res);
    return;
  }

  const verifyPendingMatch=url.match(/^\/api\/maestro\/tests\/([0-9a-f-]+)\/verify-pending$/i);
  if(verifyPendingMatch&&req.method==='POST'){
    return readBody(req,res,body=>{
      let data={};try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud invalida'});}
      if(!requireAdmin(req,res,data))return;
      try{
        const report=testService.verifyPending(verifyPendingMatch[1]);
        const previous=examModes.get(verifyPendingMatch[1]);
        const mode=buildExamModeFromTest(testService.get(verifyPendingMatch[1]));
        const priorAudience=new Set(Array.isArray(previous?.audienceAccountPlayerIds)?previous.audienceAccountPlayerIds:[]);
        const currentAudience=new Set(mode.audienceAccountPlayerIds);
        examModes.set(mode.testId,mode);examMode=[...examModes.values()].at(-1)||null;
        const liveByAccount=new Map();
        gameSessions.listSessions().forEach(session=>{
          const id=session.accountPlayerId||session.playerId;
          if(id&&session.ws?.readyState===WebSocket.OPEN){
            const list=liveByAccount.get(id)||[];list.push(session.ws);liveByAccount.set(id,list);
          }
        });
        let restored=0,offline=0,alreadyAvailable=0,notified=0;
        const players=loadPlayers(),students=report.students.map(item=>{
          const sockets=liveByAccount.get(item.accountPlayerId)||[],wasAvailable=priorAudience.has(item.accountPlayerId),connected=sockets.length>0;
          const restoredNow=!wasAvailable&&currentAudience.has(item.accountPlayerId);
          const player=findPlayerById(players,item.accountPlayerId);
          if(item.eligible===false)return {displayName:String(player?.name||'Alumno asignado'),status:'ineligible',detail:'El grado registrado no coincide con el grado de la prueba. Se conserva la asignación, pero no recibirá el aviso ni podrá acceder.'};
          if(item.availabilityBlocked)return {displayName:String(player?.name||'Alumno asignado'),status:'unrecovered',detail:'No tiene intentos disponibles. Revisa sus intentos antes de ofrecerle acceso.'};
          if(report.testStatus==='paused'||item.attemptStatus==='paused')return {displayName:String(player?.name||'Alumno asignado'),status:'paused',detail:'El intento se mantiene pausado por el maestro.'};
          if(restoredNow)restored++;
          if(!connected)offline++;
          if(wasAvailable)alreadyAvailable++;
          let status,detail;
          if(!connected){status='offline';detail='Quedará disponible la próxima vez que el alumno entre.';}
          else if(restoredNow){status='restored';detail='Disponibilidad restablecida; se intentó enviar el aviso.';}
          else{status='already_available';detail='La prueba ya estaba disponible.';}
          if(report.testStatus==='active')for(const ws of sockets){
            const key=mode.testId||String(mode.startedAt);
            if(!ws._examNotifiedTests)ws._examNotifiedTests=new Set();
            if(!ws._examNotifiedTests.has(key)){
              try{ws.send(JSON.stringify({type:'exam_start',config:mode}));ws._examNotifiedTests.add(key);notified++;}catch(_){ }
            }
          }
          return {displayName:String(player?.name||item.attemptName||'Alumno asignado'),status,detail};
        });
        for(const group of report.unresolvedGroupAssignments||[]){
          let displayName='Asignación grupal';try{displayName=String(groupService.get(group.groupId)?.name||displayName);}catch(_){ }
          students.push({displayName,status:'unrecovered',detail:'No se pudo comprobar este grupo. Revisa su asignación.'});
        }
        const summary={assigned:report.assigned,finished:report.finished,pending:report.pending,ineligible:report.ineligible||0,alreadyAvailable,restored,offline,paused:students.filter(item=>item.status==='paused').length,unrecovered:report.unrecovered,open:report.open,notStarted:report.notStarted,closed:report.closed,notificationAttempts:notified};
        return sendJson(res,200,{ok:true,summary,students});
      }catch(e){const message=e.message||'No se pudo verificar la disponibilidad';return sendJson(res,/no encontrada/.test(message)?404:/no activa/.test(message)?409:422,{ok:false,error:message});}
    });
  }

  const testValidationMatch=url.match(/^\/api\/exams\/([0-9a-f-]+)\/validate-configuration$/i);
  if(testValidationMatch&&req.method==='POST'){
    return readBody(req,res,body=>{
      let data={};try{data=parseJsonObject(body||'{}');}catch(_){if(!requireAdmin(req,res,null))return;return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!requireAdmin(req,res,data))return;
      try{
        const test=testService.get(testValidationMatch[1]);
        const configuration=test.configuration||{};
        const {generateConfiguredQuestions}=require('./src/server/exams/studentTestFlowService');
        const questions=generateConfiguredQuestions(configuration);
        return sendJson(res,200,{ok:true,total:questions.length});
      }catch(e){return sendJson(res,422,{ok:false,error:e.message||'Configuracion matematica invalida'});}
    });
  }

  // ── API administrativa de pruebas versionadas ──
  const testStateApiMatch=url.match(/^\/api\/exams\/([0-9a-f-]+)\/(schedule|state)$/i);
  if(testStateApiMatch&&req.method==='POST'){
    return readBody(req,res,body=>{
      let data;try{data=parseJsonObject(body);}catch(_){if(!requireAdmin(req,res,null))return;return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      if(!requireAdmin(req,res,data))return;
      const testId=testStateApiMatch[1],kind=testStateApiMatch[2].toLowerCase();
      try{
        if(!Number.isInteger(data.revision)||data.revision<1)return sendJson(res,400,{ok:false,error:'revision invalida'});
        let test;
        if(kind==='schedule') test=testService.schedule(testId,data.revision,{startsAt:data.startsAt,closesAt:data.closesAt,entryToleranceMinutes:data.entryToleranceMinutes||0});
        else { const actions={start:'start',pause:'pause',resume:'resume',close:'close',finish:'finish',cancel:'cancel',unschedule:'unschedule'}; const method=(typeof data.action==='string'&&Object.prototype.hasOwnProperty.call(actions,data.action))?actions[data.action]:undefined; if(data.action==='finish_legacy') test=testService.finishLegacy(testId,data.revision,data.reason); else { if(!method)return sendJson(res,400,{ok:false,error:'accion de estado invalida'}); test=method==='start'?testService.start(testId,data.revision,{now:data.now||new Date().toISOString(),force:data.force===true}):testService[method](testId,data.revision); } }
        if(kind==='schedule'&&test.status==='active')syncTestExamMode(test,{notifyStudents:true});
        if(kind==='state'&&['start','close','finish','cancel','unschedule'].includes(data.action))syncTestExamMode(test,{notifyStudents:data.action==='start'});
        if(kind==='state'&&(data.action==='pause'||data.action==='resume')){
          const mode=examModes.get(testId);if(mode)mode.paused=data.action==='pause';
          if(mode?.closedForNewAttempts&&data.action==='resume')mode.paused=false;
          const payload=JSON.stringify({type:data.action==='pause'?'exam_paused':'exam_resumed',testId});
          const audience=new Set(testService.listEligibleAccountPlayerIds(testId));
          gameSessions.listSessions().forEach(session=>{if(audience.has(session.accountPlayerId||session.playerId)&&session.ws?.readyState===WebSocket.OPEN)session.ws.send(payload);});
        }
        return sendJson(res,200,{ok:true,test});
      }catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrada/.test(msg)?404:/stale|antigua|duplicada|no editable|Transici/i.test(msg)?409:422,{ok:false,error:msg});}
    });
  }
  const restoreArchivedMatch=url.match(/^\/api\/exams\/([0-9a-f-]+)\/restore$/i);
  if(restoreArchivedMatch&&req.method==='POST'){
    return readBody(req,res,body=>{let data={};try{data=parseJsonObject(body||'{}');}catch(_){if(!requireAdmin(req,res,null))return;return sendJson(res,400,{ok:false,error:'JSON invalido'});}if(!requireAdmin(req,res,data))return;if(!Number.isInteger(data.revision))return sendJson(res,400,{ok:false,error:'revision obligatoria'});try{return sendJson(res,200,{ok:true,test:testService.restore(restoreArchivedMatch[1],data.revision)});}catch(e){return sendJson(res,/no encontrada/.test(e.message)?404:/stale|antigua|duplicada|no editable/i.test(e.message)?409:422,{ok:false,error:e.message||'No se pudo restaurar la prueba'});}});
  }
  const deleteDraftMatch=url.match(/^\/api\/exams\/([0-9a-f-]+)\/draft$/i);
  if(deleteDraftMatch&&req.method==='DELETE'){
    return readBody(req,res,body=>{let data={};try{data=parseJsonObject(body||'{}');}catch(_){if(!requireAdmin(req,res,null))return;return sendJson(res,400,{ok:false,error:'JSON invalido'});}if(!requireAdmin(req,res,data))return;if(!Number.isInteger(data.revision))return sendJson(res,400,{ok:false,error:'revision obligatoria'});try{return sendJson(res,200,{ok:true,...testService.deleteDraft(deleteDraftMatch[1],data.revision)});}catch(e){return sendJson(res,/no encontrada/.test(e.message)?404:/stale|antigua|duplicada|no editable/i.test(e.message)?409:422,{ok:false,error:e.message||'No se pudo eliminar el borrador'});}});
  }
  if(/^\/api\/exams(?:\/|$)/i.test(url)&&!/^\/api\/exams(?:\/[^/?#]+(?:\/assignments)?)?$/i.test(url)) return sendJson(res,404,{ok:false,error:'Ruta de pruebas no encontrada'});
  const examApiMatch=url.match(/^\/api\/exams(?:\/([^/?#]+)(?:\/assignments)?)?$/i);
  if(examApiMatch){
    const testId=examApiMatch[1]||null;
    const assignments=url.endsWith('/assignments');
    const respondError=(status,error)=>sendJson(res,status,{ok:false,error});
    const run=(body,action)=>{
      try{ if(!requireAdmin(req,res,body)) return; action(body||{}); }
      catch(e){ const msg=e.message||'Solicitud inválida'; respondError(/no encontrada/.test(msg)?404:/stale|revisión antigua|antigua|duplicada|no editable/i.test(msg)?409:422,msg); }
    };
    if(req.method==='GET'&&!testId){
      if(!requireAdmin(req,res)) return;
      try{ return sendJson(res,200,{ok:true,tests:testService.list({status:new URL('http://x'+req.url).searchParams.get('status')||''})}); }catch(e){ return respondError(422,e.message); }
    }
    if(req.method==='GET'&&testId&&assignments){
      if(!requireAdmin(req,res))return;
      try{return sendJson(res,200,{ok:true,assignments:testService.listAssignments(testId).map(item=>({assignmentId:item.assignmentId,testId:item.testId,targetType:item.targetType,groupId:item.groupId||null,sourceGroupId:item.sourceGroupId||null,accountPlayerId:item.accountPlayerId||null,startsAt:item.startsAt||null,closesAt:item.closesAt||null,createdAt:item.createdAt,revision:item.revision}))});}catch(e){return respondError(/no encontrada|UUID válido/.test(e.message)?404:422,e.message);}
    }
    if(req.method==='GET'&&testId&&!assignments){
      if(!requireAdmin(req,res)) return;
      try{return sendJson(res,200,{ok:true,test:testService.get(testId)});}catch(e){return respondError(/no encontrada|UUID válido/.test(e.message)?404:422,e.message);}
    }
    const withBody=(allowEmpty,cb)=>readBody(req,res,body=>{
      let data,parseError=null;
      try{ data=(allowEmpty&&!String(body||'').trim())?{}:parseJsonObject(body); }catch(e){ parseError=e; }
      if(!requireAdmin(req,res,parseError?null:data)) return;
      if(parseError) return respondError(400,/objeto/.test(parseError.message)?parseError.message:'JSON inválido');
      try{ cb(data); }catch(e){ const msg=e.message||'Solicitud inválida'; respondError(/no encontrada/.test(msg)?404:/stale|antigua|duplicada|no editable/i.test(msg)?409:422,msg); }
    });
    if(req.method==='POST'&&!testId){return withBody(false,data=>{const {testId: _ignoredTestId, ...createData}=data;run(createData,d=>sendJson(res,201,{ok:true,test:testService.create(d)}));});}
    if(req.method==='PATCH'&&testId&&!assignments){return withBody(false,data=>{if(data.revision==null)return respondError(400,'revision obligatoria');run(data,d=>sendJson(res,200,{ok:true,test:testService.update(testId,d.revision,d)}));});}
    if(req.method==='DELETE'&&testId&&!assignments){return withBody(true,data=>{if(data.revision==null)return respondError(400,'revision obligatoria');run(data,d=>sendJson(res,200,{ok:true,test:testService.archive(testId,d.revision)}));});}
    if(req.method==='PUT'&&testId&&assignments){return withBody(false,data=>{if(!Array.isArray(data.assignments))return respondError(400,'assignments obligatorias');run(data,d=>sendJson(res,200,{ok:true,assignments:testService.replaceAssignments(testId,d.assignments,{revision:d.revision})}));});}
    return respondError(404,'Ruta de pruebas no encontrada');
  }

  // ── Modo Examen: activar ──
  if(req.method==='POST'&&url==='/api/exam/start'){
    readBody(req, res, body=>{
      try{
        const d=parseJsonObject(body);
        if(!requireAdmin(req,res,d)) return;
        const _now=Date.now();
        if(_now-_lastExamStartAt<2000&&examMode?.testId===d.testId){
          // Doble-submit accidental (doble click) — ignorar y devolver el estado ya vigente
          res.writeHead(200,{'Content-Type':'application/json'});
          res.end(JSON.stringify({ok:true,examMode}));
          return;
        }
        _lastExamStartAt=_now;
        let {grade,tables,timeLimit,timePerQuestion}=d;
        let answerMode=['options','write','voice'].includes(d.answerMode)?d.answerMode:'options';
        const op=d.op||d.operation||'mult';
        const ops=Array.isArray(d.ops)&&d.ops.length?d.ops:[];
        // opsConfig: configuración independiente por operación, ej. {mult:{tables:[1,2],qty:4},add:{qty:10,digits:2}}
        // Es la fuente de verdad para generar preguntas cuando está presente; tables/total siguen
        // viajando por compatibilidad con UI/lógica que aún lee esos campos planos (banners, etc.)
        let opsConfig=null;
        if(d.opsConfig&&typeof d.opsConfig==='object'&&!Array.isArray(d.opsConfig)){
          opsConfig={};
          for(const [opKey,cfg] of Object.entries(d.opsConfig)){
            if(!cfg||typeof cfg!=='object') continue;
            const entry={...cfg,qty:Math.max(1,Number(cfg.qty)||1)};
            if(Array.isArray(cfg.tables)) entry.tables=cfg.tables.map(Number).filter(n=>!isNaN(n));
            if(Array.isArray(cfg.ranges)) entry.ranges=cfg.ranges.filter(range=>range&&Number.isInteger(Number(range.table))&&Number.isInteger(Number(range.from))&&Number.isInteger(Number(range.to))).map(range=>({table:Number(range.table),from:Number(range.from),to:Number(range.to)}));
            if(cfg.repeat===true) entry.repeat=true;
            if(cfg.detailMode===true) entry.detailMode=true;
            if(Array.isArray(cfg.matrix)) entry.matrix=cfg.matrix.filter(value=>typeof value==='string'&&/^([0-9]|1[0-2])x([0-9]|1[0-2])$/.test(value));
            if(cfg.digits!=null) entry.digits=Math.max(1,Number(cfg.digits)||1);
            if(cfg.manner==='ordered'||cfg.manner==='random') entry.manner=cfg.manner;
            if(cfg.carryMode==='direct'||cfg.carryMode==='carry'||cfg.carryMode==='both') entry.carryMode=cfg.carryMode;
            if(cfg.borrowMode==='direct'||cfg.borrowMode==='borrow'||cfg.borrowMode==='both') entry.borrowMode=cfg.borrowMode;
            opsConfig[opKey]=entry;
          }
        }
        // total agregado: suma de qty*tables.length (mult/div) y qty (add/sub) por operación,
        // usado solo para mostrar en banners/UI existentes que leen config.total — si no hay
        // opsConfig (config simple antigua) se respeta el total enviado por el cliente.
        let total=Number(d.total)||20;
        if(opsConfig&&Array.isArray(d.enabledOperations))total=d.enabledOperations.reduce((sum,key)=>sum+(opsConfig[key]?.qty||0),0)||total;
        const startedTestId=typeof d.testId==='string'?d.testId:'';
        let configuredAudience=null;
        if(startedTestId){
          const authoritativeTest=testService.get(startedTestId);
          if(authoritativeTest.status!=='active')throw Error('La prueba no esta activa');
          const authoritativeConfig=authoritativeTest.configurationSnapshot||authoritativeTest.configuration||{};
          const assigned=testService.listAssignedAccountPlayerIds(startedTestId);
          configuredAudience=testService.listEligibleAccountPlayerIds(startedTestId);
          if(assigned.length!==configuredAudience.length)throw Error('Hay asignaciones incompatibles con el grado configurado');
          if(!configuredAudience.length)throw Error('La prueba no tiene alumnos elegibles asignados');
          grade=authoritativeConfig.grade||'';
          tables=authoritativeConfig.tables||tables;
          timeLimit=authoritativeConfig.timeLimit??timeLimit;
          timePerQuestion=authoritativeConfig.timePerQuestion??timePerQuestion;
          d.modeTiming=authoritativeConfig.modeTiming||null;
          if(authoritativeConfig.opsConfig&&typeof authoritativeConfig.opsConfig==='object')opsConfig=authoritativeConfig.opsConfig;
          d.modes=Array.isArray(authoritativeConfig.modes)?authoritativeConfig.modes:['individual'];
          d.operationsModeConfig=authoritativeConfig.operationsModeConfig||{};
          d.problemConfig=authoritativeConfig.problemConfig||null;
          // En una prueba administrada, el snapshot guardado gobierna tambien
          // la forma de respuesta; el body no puede contradecir la configuracion
          // que recibieron los avisos de disponibilidad y los intentos.
          answerMode=['options','write','voice'].includes(authoritativeConfig.answerMode)?authoritativeConfig.answerMode:'options';
        }
        examMode={grade:grade||'',tables:tables||[],op,ops,enabledOperations:Array.isArray(d.enabledOperations)?d.enabledOperations:ops,operationOrder:Array.isArray(d.operationOrder)?d.operationOrder:ops,order:d.order==='ordered'?'ordered':'random',repeat:d.repeat===true,opsConfig,modes:Array.isArray(d.modes)?d.modes:['individual'],operationsModeConfig:d.operationsModeConfig||{},problemConfig:d.problemConfig||null,timeLimit:Number(timeLimit)||0,timePerQuestion:Number(timePerQuestion)||0,modeTiming:d.modeTiming||null,total,answerMode,testId:startedTestId,audienceAccountPlayerIds:configuredAudience,startedAt:Date.now()};
        examModes.set(startedTestId||String(examMode.startedAt),examMode);
        const payload=JSON.stringify({type:'exam_start',config:examMode});
        gameSessions.listSessions().forEach(s=>{
          const audienceMatch=startedTestId?(!!s.accountPlayerId&&testService.isEligible(startedTestId,s.accountPlayerId)&&configuredAudience.includes(s.accountPlayerId)):_examAudienceMatchesFor(examMode,s.name,s.grade);
          if(audienceMatch){
            if(s.ws?.readyState===WebSocket.OPEN){
              s.ws.send(payload);
              if(!s.ws._examNotifiedTests) s.ws._examNotifiedTests=new Set();
              s.ws._examNotifiedTests.add(examMode.testId||String(examMode.startedAt));
            }
          }
        });
        const examState={type:'exam_state',examMode,examModes:[...examModes.values()]};
        maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify(examState)); });
        panelBroadcaster.scheduleBroadcast();
        L.panel(`Modo Examen activado${grade?' grado:'+grade:' todos'}`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,examMode}));
      }catch(e){ res.writeHead(422,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:e.message||'No se pudo iniciar la prueba'})); }
    }); return;
  }

  // ── Modo Examen: desactivar ──
  if(req.method==='POST'&&url==='/api/exam/stop'){
    readBody(req, res, body=>{
      let parsed={}; try{ parsed=parseJsonObject(body||'{}'); }catch(e){}
      if(!requireAdmin(req,res,parsed)) return;
      const stoppedTestId=typeof parsed.testId==='string'?parsed.testId:'';
      const stopped=stoppedTestId?examModes.get(stoppedTestId):null;
      if(stoppedTestId) examModes.delete(stoppedTestId); else examModes.clear();
      examMode=[...examModes.values()].at(-1)||null;
      if(stoppedTestId){
        try{ testService.finishActiveExamAttempts(stoppedTestId,{reason:'exam_stopped'}); }
        catch(e){ L.err(`No se pudieron finalizar los intentos de ${stoppedTestId}: ${e.message||e}`); return sendJson(res,422,{ok:false,error:e.message||'No se pudieron finalizar los intentos'}); }
        try{
          const persistedTest=testService.get(stoppedTestId);
          if(persistedTest.status==='active') testService.finish(stoppedTestId,Number(persistedTest.revision)+1);
        }catch(e){
          L.err(`No se pudo cerrar la prueba ${stoppedTestId}: ${e.message||e}`);
          return sendJson(res,422,{ok:false,error:e.message||'No se pudo cerrar la prueba'});
        }
        try{
          const stoppedTest=testService.get(stoppedTestId),configuration=stoppedTest.configurationSnapshot||stoppedTest.configuration||{};
          if(configuration.publicationPolicy==='automatic'){
            const latestByStudent=new Map();
            for(const attempt of testService.listAttempts(stoppedTestId,{status:'finished'})){
              if(attempt.accountPlayerId&&testService.latestFinishedAttempt(stoppedTestId,attempt.accountPlayerId)?.attemptId===attempt.attemptId)latestByStudent.set(attempt.accountPlayerId,attempt);
            }
            for(const attempt of latestByStudent.values()){
              const reason='Publicación automática configurada al detener la prueba.';
              try{
                officialAttemptService.officialize({testId:stoppedTestId,attemptId:attempt.attemptId,actor:'admin',eventId:crypto.randomUUID(),reason});
                officialAttemptService.publish({testId:stoppedTestId,attemptId:attempt.attemptId,actor:'admin',eventId:crypto.randomUUID(),reason});
              }catch(error){L.err(`No se pudo publicar automáticamente el resultado ${attempt.attemptId} al detener ${stoppedTestId}: ${error.message||error}`);}
            }
          }
        }catch(error){L.err(`No se pudieron completar las publicaciones automáticas al detener ${stoppedTestId}: ${error.message||error}`);}
      }
      const payload=JSON.stringify({type:'exam_stop',testId:stoppedTestId||null});
      let stopAudience=stopped;
      if(stoppedTestId&&!stopAudience){
        try{
          const audience=testService.listAssignedAccountPlayerIds(stoppedTestId);
          stopAudience={grade:'',audienceAccountPlayerIds:audience};
        }catch(_){ stopAudience=null; }
      }
      const sessionsBySocket=new Map(gameSessions.listSessions().filter(session=>session.ws).map(session=>[session.ws,session]));
      wss.clients.forEach(ws=>{
        const session=sessionsBySocket.get(ws);
        const stopEligible=stoppedTestId&&stopAudience&&Array.isArray(stopAudience.audienceAccountPlayerIds)&&session?.accountPlayerId?stopAudience.audienceAccountPlayerIds.includes(session.accountPlayerId)&&testService.isEligible(stoppedTestId,session.accountPlayerId):!stoppedTestId||(stopAudience&&_examAudienceMatchesFor(stopAudience,session?.name||ws.playerName,session?.grade||ws.grade));
        const shouldNotifyStop=!stoppedTestId||stopEligible;
        if(!maestroClients.has(ws)&&ws.readyState===WebSocket.OPEN&&shouldNotifyStop){ws.send(payload);}
        if(!maestroClients.has(ws)&&ws._examNotifiedTests){if(stoppedTestId)ws._examNotifiedTests.delete(stoppedTestId);else ws._examNotifiedTests.clear();}
      });
      maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify({type:'exam_state',examMode,examModes:[...examModes.values()]})); });
      panelBroadcaster.scheduleBroadcast();
      L.panel('Modo Examen desactivado');
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({ok:true}));
    });
    return;
  }

  // ── Modo Examen: estado ──
  if(req.method==='GET'&&url==='/api/exam/status'){
    res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
    res.end(JSON.stringify({examMode:examMode||null,examModes:[...examModes.values()]}));
    return;
  }

  // ── Definición de logros (para el cliente) ──
  if(req.method==='GET'&&url==='/api/achievements'){
    res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
    res.end(JSON.stringify(ACHIEVEMENTS_DEF));
    return;
  }

  // ── Ranking en vivo ──
  if(req.method==='GET'&&url==='/ranking-live'){
    htmlPages.sendRankingLive(req,res);
    return;
  }

  res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
  res.end(JSON.stringify({status:'ok'}));
});

const wss=new WebSocket.Server({server});
const problemBankService=createProblemBankService();
const adminRoutes = createHttpAdminRoutes({
  readBody, sendJson, requireAdmin, send, WebSocket, wss, maestroClients, connLog,
  getSessionId, getExternalPlayerId, getConnectionId, findActiveSession, gameSessions,
  loadRanking, saveRanking, buildRankingCsv, importRankingRows, removePlayerResults,
  removeRankingResult, removeRankingResults, persistCheckpoint, L, loadPlayers, savePlayers,
  calculatePlayerAverages, buildPlayerProfile, findPlayerById, findPlayerIndexById,
   findPlayerByName, preparePlayerRegistration, REGISTRATION_REQUIRED_ERROR, INVALID_PLAYER_NAME_ERROR,
  getPlayerExperience, getPlayerLevel, ensurePlayerExperience, addPlayerInventoryItem,
  setPlayerInventoryQuantity, consumePlayerInventoryItem, normalizeAdminPin,
  updatePlayerGrade, updatePlayerAvatar,
  ensurePlayerCosmetics, unlockPlayerCosmetic, calculateDirectGameReward, logAureosTx,
  resolveAccountPlayer, loadAureosLog, saveAureosLog, flushSync, buildStudentHistory,
  testService, broadcastWalletUpdate, problemBankService,
  consumePasswordMigrationFlag, verifyPlayerPasswordAsync,
  authenticatePlayerAsync, updatePlayerPinAsync,
  loginRateLimiter,
  getStudentAccountIdForPlayer: player=>{
    try{return resolveAccountPlayerId(player,buildLegacyIdentityMap(loadPlayers()))||player?.id;}
    catch(_){return player?.id;}
  },
  revokeStudentSessionsForAccount: accountPlayerId=>studentHttpSessions.revokeStudentSessionsForAccount(accountPlayerId),
  getStudentAccountId: req=>{const auth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));return auth.ok?auth.session.accountPlayerId:null;},
  pinChangeNotifications,
  groupService,
  adminState: { get username(){ return ADMIN_USERNAME; }, set username(value){ ADMIN_USERNAME=value; },
    get password(){ return ADMIN_PASSWORD; }, set password(value){ ADMIN_PASSWORD=value; } },
  saveAdminConfig: saveConfig,
});
server.on('error',err=>{
  if(err?.code==='EADDRINUSE'){
    L.err(`Puerto ${PORT} ya está en uso. Cierra la otra instancia antes de volver a iniciar.`);
    process.exit(1);
    return;
  }
  L.err('Error del servidor HTTP:',err?.message||err);
});

// ── WebSocket connections ────────────────────────────────────
wss.on('connection',(ws,req)=>{
  const studentAuth=studentHttpSessions.validateStudentSession(getStudentSessionToken(req));
  if(studentAuth.ok){ws._studentAccountPlayerId=studentAuth.session.accountPlayerId;ws._studentAuthSessionId=studentAuth.session.sessionId;ws._studentAuthIssuedAt=studentAuth.session.createdAt||0;L.conn(`[STUDENT_WS] event=authenticated account=${ws._studentAccountPlayerId} session=${ws._studentAuthSessionId} remote=${req.socket.remoteAddress||'unknown'}`);}
  const url=connectionLifecycle.initialize(ws,req);

  // ── Ranking en vivo WebSocket (solo {name, score, grade} — sin datos sensibles) ──
  if(url==='/ws-ranking-live'){
    ws._type='ranking-live';
    connectionLifecycle.registerClient(rankingLiveClients,ws);
    broadcastRankingLive();
    connectionLifecycle.attachCloseAndError(ws,{
      onClose:()=>connectionLifecycle.unregisterClient(rankingLiveClients,ws),
      onError:()=>{ connectionLifecycle.unregisterClient(rankingLiveClients,ws); try{ ws.terminate(); }catch(_){} },
    });
    return;
  }

  // ── Maestro panel WebSocket ──
  if(url==='/ws-maestro'){
    ws._type='maestro';
    connectionLifecycle.registerClient(maestroClients,ws);
    L.panel(`Panel del maestro conectado`);
    pushConnLog('connect', `🖥 Panel Maestro desde ${ws._ip}`);
    broadcastPanelState();
    ws.on('message',raw=>{
      ws._msgIn++;
      try{
        const msg=JSON.parse(raw);
        maestroAnnouncementMessages.handleMaestroAnnouncement(ws,msg);
        kickPlayerMessages.handleKickPlayer(ws,msg);
      }catch(e){}
    });
    connectionLifecycle.attachCloseAndError(ws,{
      onClose:()=>{ connectionLifecycle.unregisterClient(maestroClients,ws); pushConnLog('disconnect','🖥 Panel Maestro desconectado'); L.panel('Panel del maestro desconectado'); },
      onError:()=>connectionLifecycle.unregisterClient(maestroClients,ws),
    });
    return;
  }

  ws._type='player';
  const deviceIp=(req.socket.remoteAddress||'').replace(/^::ffff:/,'');
  if(net.isIPv4(deviceIp)&&deviceIp!=='127.0.0.1') L.conn(`[MATH_ATTACK_DEVICE_CONNECTED] ${deviceIp}`);
  ws.roomId=null; ws.playerId=null; ws.playerName=''; ws.role=null;
  ws._examNotified=false; // Evita enviar exam_start duplicado al mismo cliente
  send(ws,{type:'rooms_list',rooms:getRoomsList()});
  ws.on('message',raw=>{
    ws._msgIn++;
    let msg; try{msg=JSON.parse(raw);}catch(e){return;}
    // Registrar eventos clave en el log de conexión
    if(msg.type==='session_update'&&ws._msgIn===1) pushConnLog('msg',`🎮 ${msg.name||'?'} → sesión iniciada`);
    if(msg.type==='save_result')  pushConnLog('msg',`🎮 ${ws.playerName||msg.name||'?'} → partida guardada`);
    if(msg.type==='join_room')    pushConnLog('msg',`🎮 ${ws.playerName||'?'} → unirse a sala`);
    if(msg.type==='create_room')  pushConnLog('msg',`🎮 ${ws.playerName||'?'} → crear sala`);
    handle(ws,msg);
  });
  connectionLifecycle.attachCloseAndError(ws,{
    onClose:(code,reason)=>{ if(ws._closed) return; ws._closed=true; const details=`code=${code??'unknown'} reason=${Buffer.isBuffer(reason)?reason.toString('utf8'):String(reason||'')} account=${ws._studentAccountPlayerId||'anonymous'} session=${ws._studentAuthSessionId||'none'} lastPong=${ws._lastPongAt?new Date(ws._lastPongAt).toISOString():'unknown'}`;L.disc(`[STUDENT_WS] event=closed ${details}`);finalizePlayerDisconnect(ws,{reason:`ws_close_${code??'unknown'}`}); },
    onError:e=>{ if(ws._closed) return; ws._closed=true; L.err('WebSocket error:',e.message); finalizePlayerDisconnect(ws,{reason:'error'}); try{ ws.terminate(); }catch(_){} },
  });
});

// ── Heartbeat — detect dead connections ─────────────────────
const HEARTBEAT_INTERVAL = 5000;
const HEARTBEAT_TIMEOUT = 15000;
const testScheduleInterval=setInterval(()=>{
  try{
    evaluateAndSyncTestAvailability();
  }catch(error){L.err(`No se pudo evaluar la programación de pruebas: ${error.message||error}`);}
},5000);
testScheduleInterval.unref?.();
const heartbeatInterval = setInterval(()=>{
  wss.clients.forEach(ws=>{
    if(Date.now()-Number(ws._lastPongAt||ws._connTime||Date.now())>=HEARTBEAT_TIMEOUT){
      if(maestroClients.has(ws)){
        maestroClients.delete(ws);
        pushConnLog('disconnect','🖥 Panel Maestro desconectado (timeout)');
        L.panel('Panel del maestro perdi\u00F3 conexi\u00F3n (heartbeat timeout)');
      } else {
        L.disc(`[STUDENT_WS] event=heartbeat_timeout conn=${ws._connId||'unknown'} account=${ws._studentAccountPlayerId||'anonymous'} session=${ws._studentAuthSessionId||'none'} lastPong=${ws._lastPongAt?new Date(ws._lastPongAt).toISOString():'unknown'} latencyMs=${ws._latency??'unknown'} timeoutMs=${HEARTBEAT_TIMEOUT}`);
        finalizePlayerDisconnect(ws,{reason:'timeout'});
      }
      return ws.terminate();
    }
    ws._pingTs=Date.now();
    try{ ws.ping(); }catch(e){}
  });
}, HEARTBEAT_INTERVAL);
wss.on('close',()=>clearInterval(heartbeatInterval));

const economyContext = createEconomyContext({
  rooms,
  gameSessions,
  _awardedPotGames,
  _awardedBonusGames,
  _mpEarnedByGame,
  pendingPotMsgs,
  sendOrQueueMsg: _sendOrQueueMsg,
  persistence: { loadPlayers, savePlayers, loadAureosLog, saveAureosLog, logAureosTx },
  identity: { getAccountPlayerId, getSessionId, getExternalPlayerId, getConnectionId, findActiveSession, resolveAccountPlayer },
  send,
  broadcasts: { panel: broadcastPanelState, rankingLive: broadcastRankingLive, rooms: broadcastRoomsList, connectionLog: pushConnLog },
  idempotency: economicIdempotency,
});

const wsContext = createWsContext({
  gameSessions,
  rooms,
  maestroClients,
  rankingLiveClients,
  examFinished,
  getExamMode: () => examMode,
  getExamModes: () => [...examModes.values()],
  setExamMode: value => { examMode = value; },
  timers: {
    heartbeatInterval,
    reconnectWindowMs: 15_000,
    getSessionTimer: session => session?._disconnectTimer,
    getRoomDisconnectTimer: slot => slot?._disconnectTimer,
    getRoomEmptyTimer: room => room?._emptyTimer,
  },
  persistence: {
    loadRanking,
    saveRanking,
    loadPlayers,
    savePlayers,
    persistCheckpoint,
  },
  broadcasts: {
    panel: broadcastPanelState,
    rankingLive: broadcastRankingLive,
    rooms: broadcastRoomsList,
    connectionLog: pushConnLog,
  },
  identity: {
    getAccountPlayerId,
    getSessionId,
    getExternalPlayerId,
    getConnectionId,
    findActiveSession,
  resolveAccountPlayer,
  groupService,
  },
  panelState: {
    build: buildPanelState,
    broadcaster: panelBroadcaster,
  },
  economy: economyContext,
});
const resultIdempotency = createResultIdempotency({ file: path.join(RUNTIME_STATE_PATH, 'processedResults.json'), logger: L });

const connectionLifecycle = createConnectionLifecycle({
  wsContext,
  WebSocket,
  nextConnectionId: () => ++_connCount,
  getClientCount: () => wss.clients.size,
  logConnection: message => L.conn(message),
});

const playerIdentityMessages = createPlayerIdentityMessages({
  wsContext,
  genId,
  checkExamNotify: _checkExamNotify,
  deliverPendingPotMsg: _deliverPendingPotMsg,
  schedulePanelBroadcast,
  testService,
  resolveAccountPlayerId,
  buildLegacyIdentityMap,
});

const saveResultMessages = createSaveResultMessages({
  wsContext,
  WebSocket,
  multiplayerRewards: { _mpEarnedByGame },
  buildCompletedResultRecord,
  upsertCompletedResult,
  calculateGameRewards,
  ensurePlayerExperience,
  logAureosTx,
  calculateDailyStreak,
  checkNewAchievements,
  ACHIEVEMENTS_DEF,
  send,
  L,
  resultIdempotency,
  testService,
  officialAttemptService,
  groupService,
  onMultiplayerReward:(ws,message,baseAmount,player)=>{
    if(Number.isFinite(baseAmount)&&message.gameMode==='online'&&message.mpGameMode!=='apuestas'&&message.gameId)
      recordMultiplayerReward(ws.roomId,message.gameId,ws.playerName||message.name,{baseAmount:Math.round((Number(baseAmount)||0)*(message.isWinner?3:1.5)),winnerBonus:0});
    if(player)broadcastWalletUpdate(player);
    else if(ws._studentAccountPlayerId)broadcastWalletUpdate(resolveAuthenticatedWalletPlayer(loadPlayers(),ws._studentAccountPlayerId));
  },
});

const potDeductMessages = createPotDeductMessages({
  wsContext,
  findPlayerByName,
  findPlayerById,
  findPlayerByAccountId:resolveAuthenticatedWalletPlayer,
  ensurePlayerExperience,
  logAureosTx,
  L,
  onDeduct:(ws,message,player)=>{
    const room=rooms.get(ws.roomId);
    const slot=room?.players.find(candidate=>candidate.ws===ws);
    if(room?.mpGameMode==='apuestas'&&room.gameStarted&&String(message.gameId||'')===String(room.gameId)&&slot)
      (room.stakesPaid??=new Set()).add(slot.idx);
    broadcastWalletUpdate(player);
  },
});

const potAwardMessages = createPotAwardMessages({
  wsContext,
  findPlayerByName,
  ensurePlayerExperience,
  logAureosTx,
  L,
  onReward:(ws,message,playerName,details)=>{
    recordMultiplayerReward(ws.roomId,message.gameId,playerName,details);
    broadcastWalletUpdate(resolveAccountPlayer(loadPlayers(),{name:playerName}));
  },
});
const potDrawMessages = createPotDrawMessages({
  wsContext,
  findPlayerByName,
  ensurePlayerExperience,
  logAureosTx,
  L,
  onReward:(ws,message,playerName,details)=>{
    recordMultiplayerReward(ws.roomId,message.gameId,playerName,details);
    broadcastWalletUpdate(resolveAccountPlayer(loadPlayers(),{name:playerName}));
  },
});
const mpWinnerBonusMessages = createMpWinnerBonusMessages({
  wsContext,
  findPlayerByName,
  ensurePlayerExperience,
  logAureosTx,
  L,
  onReward:(ws,message,playerName,details)=>{
    recordMultiplayerReward(ws.roomId,message.gameId,playerName,details);
    broadcastWalletUpdate(resolveAccountPlayer(loadPlayers(),{name:playerName}));
  },
});
const stealPower = createStealPower({ send, L });
const coinRobMessages = createCoinRobMessages({
  wsContext,
  findPlayerByName,
  consumePlayerInventoryItem,
  logAureosTx,
  onBalanceUpdate:(attacker,victim)=>{broadcastWalletUpdate(attacker);broadcastWalletUpdate(victim);},
  send,
  L,
});
const maestroAnnouncementMessages = createMaestroAnnouncementMessages({
  ADMIN_PASSWORD,
  gameSessions,
  send,
  L,
  WebSocket,
});
const kickPlayerMessages = createKickPlayerMessages({
  ADMIN_PASSWORD,
  gameSessions,
  findActiveSession,
  send,
  pushConnLog,
  L,
  WebSocket,
});

// ── Message handler ──────────────────────────────────────────
function handle(ws,msg){ // Procesa todos los mensajes entrantes de los clientes WebSocket
  switch(msg.type){

    case 'ping': break; // keepalive del cliente para mantener la conexión NAT activa

    case 'client_closing':
      // El navegador avisó que la página se está cerrando. La conexión seguirá
      // pasando por onDisconnect, pero ya no necesita la ventana de reconexión
      // de la sesión individual.
      ws._clientClosing=true;
      try{ ws.close(1000,'client closing'); }catch(_){ }
      break;

    case 'game_checkpoint': {
      handleGameCheckpoint({
        ws,
        message:msg,
        wsContext,
        sessionStore:wsContext.gameSessions,
        identity:{getAccountPlayerId,resolveAccountPlayer},
        persistence:{loadPlayers},
        ranking:{persistCheckpoint},
        broadcasts:{panel:broadcastPanelState,rankingLive:broadcastRankingLive},
      });
      break;
    }

    case 'player_identify':
      playerIdentityMessages.handlePlayerIdentify(ws,msg);
      if(ws._studentAccountPlayerId)
        broadcastWalletUpdate(resolveAuthenticatedWalletPlayer(loadPlayers(),ws._studentAccountPlayerId));
      break;

    case 'session_update':
      playerIdentityMessages.handleSessionUpdate(ws,msg);
      break;

    case 'save_result': {
      const multiplayerRoom=msg.gameMode==='online'&&ws.roomId?rooms.get(ws.roomId):null;
      if(multiplayerRoom?.gameId){
        const playerName=String(msg.name||ws.playerName||'').trim().toLocaleLowerCase();
        const opponents=multiplayerRoom.players.map(player=>String(player.name||'').trim())
          .filter(name=>name&&name.toLocaleLowerCase()!==playerName);
        saveResultMessages.handleSaveResult(ws,{
          ...msg,
          gameMode:'online',
          gameId:multiplayerRoom.gameId,
          mpGameMode:multiplayerRoom.mpGameMode||msg.mpGameMode||'',
          vs:opponents.join(', '),
        });
      }else saveResultMessages.handleSaveResult(ws,msg);
      break;
    }

    // ── Regular rooms ──
    case 'list_rooms': send(ws,{type:'rooms_list',rooms:getRoomsList()}); break;
    case 'create_room': {
      const rawConfig=msg.config&&typeof msg.config==='object'&&!Array.isArray(msg.config)?msg.config:null;
      const mpGameMode=String(rawConfig?.mpGameMode||'');
      if(!rawConfig||!MP_ROOM_MODES.has(mpGameMode)){
        send(ws,{type:'error',code:'room_config_required',message:'Configura el modo y los ajustes antes de publicar la sala'});
        return;
      }
      const validDifficulty=new Set(['easy','medium','hard','expert','free']);
      const validAnswerModes=new Set(['options','write','voice']);
      const validOperations=new Set(['+','\u2212','\u00d7','\u00f7']);
      const qpt=Number(rawConfig.qpt);
      const qptPerTable=Number(rawConfig.qptPerTable??3);
      const operations=Array.isArray(rawConfig.ops)?rawConfig.ops:[];
      const tables=Array.isArray(rawConfig.tables)?rawConfig.tables.map(Number):[];
      const tblSelMode=String(rawConfig.tblSelMode||'');
      const hasTableOperation=operations.some(op=>op==='×'||op==='÷');
      const tableValuesValid=tables.length>0&&new Set(tables).size===tables.length&&tables.every(table=>Number.isInteger(table)&&table>=1&&table<=12);
      const customTablesValid=tblSelMode!=='custom'||tableValuesValid;
      const divisionTablesValid=!operations.includes('÷')||operations.some(op=>op!=='÷')||tables.every(table=>table>=2&&table<=9);
      if(!validDifficulty.has(String(rawConfig.difficulty||''))||!validAnswerModes.has(String(rawConfig.ansMode||''))||!Number.isInteger(qpt)||qpt<1||qpt>20||!Number.isInteger(qptPerTable)||qptPerTable<1||qptPerTable>12||!operations.length||operations.some(op=>!validOperations.has(op))||new Set(operations).size!==operations.length||(hasTableOperation&&(!['all','custom'].includes(tblSelMode)||!tableValuesValid||!customTablesValid||!divisionTablesValid))){
        send(ws,{type:'error',code:'room_config_incomplete',message:'Falta completar la dificultad, las operaciones o la cantidad de preguntas'});
        return;
      }
      const maxP=Math.min(4,Math.max(2,Math.floor(Number(msg.maxPlayers)||2)));
      if(TWO_PLAYER_ONLY_MODES.has(mpGameMode)&&maxP!==2){
        send(ws,{type:'error',code:'room_player_limit',message:'Bomba y Supervivencia solo permiten salas de 2 jugadores'});
        return;
      }
      const betAmount=mpGameMode==='apuestas'?Math.max(10,Math.min(500,Math.round((Number(rawConfig.mpBetAmount)||50)/10)*10)):0;
      const walletPlayers=loadPlayers();
      const authenticatedHost=resolveAuthenticatedWalletPlayer(walletPlayers,ws._studentAccountPlayerId);
      if(mpGameMode==='apuestas'&&!authenticatedHost){
        send(ws,{type:'error',code:'student_auth_required',message:'Inicia sesión con tu cuenta para crear una sala de Apuestas'});
        return;
      }
      const hostName=sanitizePlayerName(authenticatedHost?.name||msg.playerName||ws.playerName||'Jugador 1','Jugador 1');
      if(mpGameMode==='apuestas'){
        const hostWallet=authenticatedHost;
        const balance=Math.max(0,Number(hostWallet?.aureos)||0);
        if(!hostWallet||balance<betAmount){
          send(ws,{type:'error',code:'insufficient_aureos',required:betAmount,balance,message:`El anfitrión necesita ${betAmount} Áureos para crear esta sala de Apuestas`});
          return;
        }
      }
      if(ws.roomId && rooms.has(ws.roomId)){
        const _oldRoom=rooms.get(ws.roomId);
        _oldRoom.players=_oldRoom.players.filter(p=>p.ws!==ws);
        _oldRoom.players.forEach(p=>send(p.ws,{type:'player_left',name:ws.playerName,idx:ws.playerIdx,remaining:_oldRoom.players.length}));
        compactLobbyRoomSlots(_oldRoom);
        if(_oldRoom.players.length===0) rooms.delete(ws.roomId);
      }
      let rid;
      do { rid=String(Math.floor(1000+Math.random()*9000)); } while(rooms.has(rid));
      ws.roomId=rid; ws.playerName=hostName; ws.role='host'; ws.playerIdx=0;
      const hostColor=MP_ROOM_COLORS.includes(String(msg.color||'').toLowerCase())?String(msg.color).toLowerCase():MP_ROOM_COLORS[0];
      const config={...rawConfig,qpt,qptPerTable,ops:operations,tables,mpGameMode,mpBetAmount:betAmount};
      const room={name:msg.roomName||`Sala de ${ws.playerName}`,hostName:ws.playerName,maxPlayers:maxP,
                  mpGameMode,betAmount,config,configLocked:true,
                  players:[{ws,name:ws.playerName,accountPlayerId:ws._studentAccountPlayerId||null,walletPlayerId:authenticatedHost?.id||null,idx:0,role:'host',color:hostColor}],status:'lobby',gameStarted:false,
                  stakesPaid:new Set(),scoreByPlayer:new Map(),
                  replayVotes:new Map(),replayTimer:null,finishedByPlayer:new Map(),rewardsByPlayer:new Map()};
      rooms.set(rid,room);
      L.room(`Sala creada: [${rid}] ${maxP}P por ${ws.playerName}`);
      send(ws,{type:'room_created',roomId:rid,roomName:room.name,maxPlayers:maxP,playerIdx:0,playerList:[{name:ws.playerName,idx:0}],colorList:[{playerId:'0',color:hostColor,name:ws.playerName}],config,mpGameMode,betAmount});
      broadcastRoomsList(); break;
    }
    case 'join_room': {
      const room=rooms.get(msg.roomId);
      if(!room||room.status!=='lobby'||room.players.length>=room.maxPlayers){send(ws,{type:'error',message:'Sala no disponible'});return;}
      if(room.players.find(p=>p.ws===ws)) return; // doble click — ya es miembro de esta sala, ignorar
      const walletPlayers=loadPlayers();
      const authenticatedGuest=resolveAuthenticatedWalletPlayer(walletPlayers,ws._studentAccountPlayerId);
      if(room.mpGameMode==='apuestas'&&!authenticatedGuest){
        send(ws,{type:'error',code:'student_auth_required',message:'Inicia sesión con tu cuenta para entrar a una sala de Apuestas'});
        return;
      }
      const joiningName=sanitizePlayerName(authenticatedGuest?.name||msg.playerName||ws.playerName||`Jugador ${room.players.length+1}`,`Jugador ${room.players.length+1}`);
      if(room.mpGameMode==='apuestas'){
        const guestWallet=authenticatedGuest;
        const balance=Math.max(0,Number(guestWallet?.aureos)||0);
        if(!guestWallet||balance<room.betAmount){
          send(ws,{type:'error',code:'insufficient_aureos',required:room.betAmount,balance,message:`Necesitas ${room.betAmount} Áureos para entrar a esta sala`});
          return;
        }
      }
      if(ws.roomId && ws.roomId!==msg.roomId && rooms.has(ws.roomId)){
        // Estaba en otra sala sin salir — limpiarla para no dejar un jugador fantasma
        const _oldRoom=rooms.get(ws.roomId);
        _oldRoom.players=_oldRoom.players.filter(p=>p.ws!==ws);
        _oldRoom.players.forEach(p=>send(p.ws,{type:'player_left',name:ws.playerName,idx:ws.playerIdx,remaining:_oldRoom.players.length}));
        if(_oldRoom.players.length===0) rooms.delete(ws.roomId);
      }
      ws.roomId=msg.roomId; ws.playerName=joiningName;
      ws.role='guest';
      const occupiedIdxs=new Set(room.players.map(player=>player.idx));
      ws.playerIdx=Array.from({length:room.maxPlayers},(_,idx)=>idx).find(idx=>!occupiedIdxs.has(idx));
      if(ws.playerIdx==null){send(ws,{type:'error',message:'Sala no disponible'});return;}
      room.players.push({ws,name:ws.playerName,accountPlayerId:ws._studentAccountPlayerId||null,walletPlayerId:authenticatedGuest?.id||null,idx:ws.playerIdx,role:'guest',color:null});
      L.room(`${ws.playerName} se unio [${msg.roomId}] (${room.players.length}/${room.maxPlayers})`);
      const playerList=room.players.map(p=>({name:p.name,idx:p.idx}));
      const colorList=room.players.filter(player=>player.color).map(player=>({playerId:String(player.idx),color:player.color,name:player.name}));
      send(ws,{type:'joined',roomId:msg.roomId,hostName:room.hostName,playerIdx:ws.playerIdx,playerList,maxPlayers:room.maxPlayers,colorList,config:room.config,mpGameMode:room.mpGameMode,betAmount:room.betAmount});
      room.players.filter(p=>p.ws!==ws).forEach(p=>send(p.ws,{type:'player_joined',name:ws.playerName,idx:ws.playerIdx,playerList,maxPlayers:room.maxPlayers}));
      broadcastRoomsList(); break;
    }
    case 'leave_room': {
      const room=rooms.get(ws.roomId);
      const player=room?.players.find(candidate=>candidate.ws===ws);
      if(!room||room.status!=='lobby'||!player||player.role==='host'){
        send(ws,{type:'room_left',ok:false});
        break;
      }
      room.players=room.players.filter(candidate=>candidate!==player);
      ws.roomId=null; ws.role=null; ws.playerIdx=null;
      room.players.forEach(candidate=>send(candidate.ws,{type:'player_left',name:player.name,idx:player.idx,remaining:room.players.length,maxPlayers:room.maxPlayers}));
      compactLobbyRoomSlots(room);
      send(ws,{type:'room_left',ok:true});
      broadcastRoomsList();
      break;
    }
    case 'cancel_room': {
      const room=rooms.get(ws.roomId);
      if(!room||room.status!=='lobby'||ws.role!=='host'){
        send(ws,{type:'room_cancelled',ok:false});
        break;
      }
      room.players.filter(candidate=>candidate.ws!==ws).forEach(candidate=>{
        send(candidate.ws,{type:'host_left'});
        candidate.ws.roomId=null; candidate.ws.role=null; candidate.ws.playerIdx=null;
      });
      const roomId=ws.roomId;
      ws.roomId=null; ws.role=null; ws.playerIdx=null;
      rooms.delete(roomId);
      send(ws,{type:'room_cancelled',ok:true});
      broadcastRoomsList();
      break;
    }
    case 'rejoin_room': {
      const room=rooms.get(msg.roomId);
      if(!room||room.status!=='playing'){ send(ws,{type:'error',message:'Sala no disponible'}); return; }
      const requestedName=sanitizePlayerName(msg.playerName,'');
      const slot=room.players.find(p=>p.accountPlayerId&&p.accountPlayerId===ws._studentAccountPlayerId)
        ||room.players.find(p=>!p.accountPlayerId&&requestedName&&p.name===requestedName);
      if(!slot){ send(ws,{type:'error',message:'No perteneces a esta sala'}); return; }
      if(room.mpGameMode==='apuestas'&&slot.accountPlayerId!==ws._studentAccountPlayerId){send(ws,{type:'error',code:'room_identity_mismatch',message:'Esta cuenta no pertenece a ese puesto'});return;}
      if(slot._disconnectTimer){ clearTimeout(slot._disconnectTimer); slot._disconnectTimer=null; }
      if(room._emptyTimer){ clearTimeout(room._emptyTimer); room._emptyTimer=null; }
      slot.ws=ws; slot.disconnected=false; ws.roomId=msg.roomId; ws.playerName=slot.name; ws.playerIdx=slot.idx; ws.role=slot.role||ws.role;
      const playerList=room.players.map(player=>({name:player.name,idx:player.idx}));
      const scoreProgress=Object.fromEntries([...(room.scoreByPlayer||new Map())].map(([idx,value])=>[idx,value]));
      send(ws,{type:'rejoined',roomId:msg.roomId,idx:slot.idx,playerList,maxPlayers:room.maxPlayers,scoreProgress,nextQuestionIndex:Math.max(0,Number(slot.lastQuestionIndex)||0)+1});
      // Rehidratar el marcador que el servidor haya recibido antes de la desconexión.
      // El cliente aplica estos mensajes con los mismos handlers que durante la partida.
      room.players.forEach(player=>{
        if(player.idx===slot.idx)return;
        const finished=room.finishedByPlayer?.get(player.idx);
        const reward=room.rewardsByPlayer?.get(player.idx);
        if(finished)send(ws,{type:'game_msg',data:finished});
        if(reward)send(ws,{type:'game_msg',data:reward});
      });
      const ownFinished=room.finishedByPlayer?.get(slot.idx);
      const ownReward=room.rewardsByPlayer?.get(slot.idx);
      if(ownFinished)room.players.filter(player=>player.idx!==slot.idx).forEach(player=>send(player.ws,{type:'game_msg',data:ownFinished}));
      if(ownReward)room.players.filter(player=>player.idx!==slot.idx).forEach(player=>send(player.ws,{type:'game_msg',data:ownReward}));
      room.players.forEach(p=>{ if(p.ws&&p.ws!==ws) send(p.ws,{type:'player_rejoined',name:msg.playerName,idx:slot.idx,playerList,scoreProgress}); });
      L.room(`${msg.playerName} se reconecto a sala ${msg.roomId}`);
      break;
    }
    case 'game_msg': {
      const room=rooms.get(ws.roomId); if(!room)return;
      const d=msg.data||{};
      if(room.configLocked&&['mode_selected','config_update','go_to_step3','s3_next','s3_back'].includes(d.type)){
        send(ws,{type:'error',code:'room_config_locked',message:'La configuración de la sala quedó bloqueada al publicarse'});
        break;
      }
      if(d.type==='color_update'){
        const player=room.players.find(candidate=>candidate.ws===ws);
        if(!player)break;
        const requested=String(d.color||'').toLowerCase();
        const taken=room.players.filter(candidate=>candidate!==player).map(candidate=>candidate.color).filter(Boolean);
        const color=MP_ROOM_COLORS.includes(requested)&&!taken.includes(requested)
          ?requested
          :MP_ROOM_COLORS.find(candidate=>!taken.includes(candidate));
        if(!color)break;
        player.color=color;
        const update={type:'color_update',color,name:player.name,playerId:String(player.idx),assigned:true};
        room.players.forEach(candidate=>send(candidate.ws,{type:'game_msg',data:update}));
        break;
      }
      if(d.type==='want_replay'){
        handleReplayVote(ws,room,true);
        break;
      }
      if(d.type==='leave_results'||d.type==='return_to_room'){
        handleResultsExit(ws,room);
        break;
      }
      if(d.type==='start'){
        if(ws.role!=='host'){
          send(ws,{type:'error',message:'Solo el anfitrión puede iniciar la partida'});
          return;
        }
        if(!room.configLocked||!room.config||!MP_ROOM_MODES.has(room.mpGameMode)){
          send(ws,{type:'error',code:'room_config_required',message:'La sala no tiene una configuración completa'});
          return;
        }
        if(String(d.cfg?.mpGameMode||'')!==room.mpGameMode){
          send(ws,{type:'error',code:'room_config_locked',message:'La configuración de esta sala quedó bloqueada al publicarse'});
          return;
        }
        if(room.players.length<2){send(ws,{type:'error',message:'Necesitas al menos 2 jugadores'});return;}
        if(TWO_PLAYER_ONLY_MODES.has(room.mpGameMode)&&room.players.length!==2){send(ws,{type:'error',message:'Este modo requiere exactamente 2 jugadores'});return;}
        const requestedSeed=String(d.cfg?.seed||'');
        d.cfg={...d.cfg,...room.config,seed:requestedSeed,mpGameMode:room.mpGameMode,mpBetAmount:room.betAmount||0,
          hostColor:d.cfg?.hostColor,guestColor:d.cfg?.guestColor,p2Name:d.cfg?.p2Name,
          mpPlayerCount:room.players.length,mpPlayers:room.players.map(({name,idx})=>({name,idx}))};
        const nextGameId=String(d.cfg?.seed||'');
        if(!room.gameStarted||room.gameId!==nextGameId){
          room.gameId=nextGameId||String(Date.now());
          room.coinRobUses=new Set();
          room.coinRobSettled=new Set();
          room.stealAnswers=new Set();
          room.finishedByPlayer=new Map();
          room.rewardsByPlayer=new Map();
          room.scoreByPlayer=new Map();
          room.stakesPaid=new Set();
        }
        room.gameStarted=true;room.status='playing';broadcastRoomsList();
        clearReplayState(room);
        const mpMode=d.cfg?.mpGameMode;
        L.game(`Partida [${ws.roomId}]: ${room.players.map(p=>p.name).join(' vs ')} modo:${mpMode||'?'}`);
        if(TWO_PLAYER_ONLY_MODES.has(mpMode)&&room.players.length!==2){
          // El selector del cliente ya evita esto, pero si llega igual (cliente
          // manipulado o desincronizado), bomba/supervivencia rompen su aritmética 1-idx
          // con 3-4 jugadores — se descarta en vez de iniciar una partida rota.
          L.game(`⚠️ Sala [${ws.roomId}] intentó iniciar "${mpMode}" con ${room.players.length} jugadores — bloqueado`);
          send(ws,{type:'error',message:'Este modo requiere exactamente 2 jugadores'});
          return;
        }
      }
      else if(d.type==='ans'&&room.gameStarted&&room.mpGameMode==='steal'){
        const slot=room.players.find(player=>player.ws===ws);
        if(!slot||Number(d.player)!==Number(slot.idx)||!['correct','wrong','timeout'].includes(d.res)||(d.gameId&&String(d.gameId)!==String(room.gameId)))break;
        room.scoreByPlayer??=new Map();
        const questionIndex=Math.max(0,Math.floor(Number(d.q)||0));
        room.stealAnswers??=new Set();
        const answerKey=`${slot.idx}:${questionIndex}`;
        if(room.stealAnswers.has(answerKey))break;
        room.stealAnswers.add(answerKey);
        const progress=room.scoreByPlayer.get(slot.idx)||{score:0};
        const answer={...d,player:slot.idx,q:questionIndex,gameId:room.gameId};
        if(d.res==='correct'){
          const score=Math.max(0,Math.floor(Number(d.score)||0));
          room.scoreByPlayer.set(slot.idx,{...progress,score,questionIndex,updatedAt:Date.now()});
          answer.score=score;
        }else{
          const reportedScore=Math.max(0,Math.floor(Number(d.score)||0));
          if(!room.scoreByPlayer.has(slot.idx))room.scoreByPlayer.set(slot.idx,{score:reportedScore,questionIndex,updatedAt:Date.now()});
          const settlement=settleStealPenalty(room.players,room.scoreByPlayer,slot.idx);
          answer.stealSettlement=settlement;
          Object.entries(settlement.scores).forEach(([idx,score])=>{
            const playerIdx=Number(idx),prior=room.scoreByPlayer.get(playerIdx)||{};
            room.scoreByPlayer.set(playerIdx,{...prior,score,questionIndex:playerIdx===slot.idx?questionIndex:prior.questionIndex||0,updatedAt:Date.now()});
          });
          answer.score=settlement.scores[slot.idx];
        }
        room.players.filter(player=>player.ws!==ws).forEach(player=>send(player.ws,{type:'game_msg',data:answer}));
        if(answer.stealSettlement){
          const result={type:'steal_settlement',gameId:room.gameId,player:slot.idx,...answer.stealSettlement};
          room.players.forEach(player=>send(player.ws,{type:'game_msg',data:result}));
        }
        break;
      }
      else if(d.type==='score_progress'&&room.gameStarted&&String(d.gameId||'')===String(room.gameId)&&Number(d.player)===Number(ws.playerIdx)){
        room.scoreByPlayer??=new Map();
        const questionIndex=Math.max(0,Math.floor(Number(d.questionIndex)||0));
        room.scoreByPlayer.set(ws.playerIdx,{score:Math.max(0,Number(d.score)||0),questionIndex,correct:Math.max(0,Number(d.correct)||0),wrong:Math.max(0,Number(d.wrong)||0),timeout:Math.max(0,Number(d.timeout)||0),updatedAt:Date.now()});
        const slot=room.players.find(candidate=>candidate.idx===ws.playerIdx);
        if(slot)slot.lastQuestionIndex=questionIndex;
        break;
      }
      else if(d.type==='peer_finished') {
        L.game(`${ws.playerName} termino`);
        if(room.gameStarted&&(!d.gameId||String(d.gameId)===String(room.gameId))){
          const reportedFinalScore=Number(d.finalScore)||0;
          const authoritativeScore=room.mpGameMode==='steal'?room.scoreByPlayer?.get(ws.playerIdx)?.score:undefined;
          const finished={type:'peer_finished',gameId:room.gameId,player:ws.playerIdx,finalScore:Number.isFinite(Number(authoritativeScore))?Math.max(0,Number(authoritativeScore)):reportedFinalScore,name:ws.playerName,
            correct:Math.max(0,Number(d.correct)||0),wrong:Math.max(0,Number(d.wrong)||0),timeout:Math.max(0,Number(d.timeout)||0)};
          room.finishedByPlayer??=new Map();
          room.finishedByPlayer.set(ws.playerIdx,finished);
          room.scoreByPlayer??=new Map();
          room.scoreByPlayer.set(ws.playerIdx,{score:finished.finalScore,questionIndex:Math.max(0,Number(d.q)||0),updatedAt:Date.now()});
          msg.data=finished;
        }
      }
      else if(d.type==='peer_reward'&&room.gameStarted&&String(d.gameId||'')===String(room.gameId)&&Number(d.player)===Number(ws.playerIdx)){
        const reward={...d,player:ws.playerIdx,gameId:room.gameId};
        room.rewardsByPlayer??=new Map();
        room.rewardsByPlayer.set(ws.playerIdx,reward);
        msg.data=reward;
      }
      if(coinRobMessages.handle(ws,room,msg)) break;
      if(stealPower.handleStealPower(ws, room, msg)) break;
      if(d.type==='power_use'&&SINGLE_TARGET_POWERS.has(d.powerId)&&d.targetIdx==null&&!d.area){
        // Salvaguarda: este poder debe traer targetIdx sí o sí — sin él, reenviarlo
        // a todos reproduciría el bug original (afectar a todos los rivales a la vez).
        // Excepción: d.area=true es un contraataque de Espejo, intencionalmente de área.
        L.game(`⚠️ Poder "${d.powerId}" sin targetIdx en sala [${ws.roomId}] — descartado`);
        return;
      }
      if(d.targetIdx!=null){
        // Poder de objetivo único (robar/drenar/etc.) — solo el destinatario calculado lo recibe,
        // en vez de afectar a todos los rivales de la sala (importante en salas de 3-4 jugadores)
        const target=room.players.find(p=>p.idx===d.targetIdx&&p.ws!==ws);
        if(target) send(target.ws,{type:'game_msg',data:msg.data});
      } else {
        room.players.filter(p=>p.ws!==ws).forEach(p=>send(p.ws,{type:'game_msg',data:msg.data}));
      }
      if(d.type==='peer_finished'&&room.mpGameMode==='apuestas'&&room.finishedByPlayer?.size===room.players.length)
        settleApuestasRoom(room);
      break;
    }

    case 'pot_deduct': {
      const room=rooms.get(ws.roomId);
      const slot=room?.players.find(candidate=>candidate.ws===ws);
      if(!room||room.mpGameMode!=='apuestas'||!room.gameStarted||String(msg.gameId||'')!==String(room.gameId)||!slot){
        send(ws,{type:'pot_deduct_result',ok:false,error:'La apuesta no pertenece a esta partida'});
        break;
      }
      potDeductMessages.handlePotDeduct(ws,{...msg,name:slot.name,accountPlayerId:slot.walletPlayerId||null,amount:room.betAmount,id:msg.id||`${ws.roomId}:${room.gameId}:${slot.idx}`});
      break;
    }

    case 'arcade_game_start': {
      const accountPlayerId=ws._studentAccountPlayerId;
      const requestId=String(msg.requestId||'').trim().slice(0,80);
      const gameId=String(msg.gameId||'zona-asteroide');
      if(!ARCADE_GAMES[gameId]){
        send(ws,{type:'arcade_game_start_result',requestId,ok:false,error:'Ese juego arcade no está disponible.'});
        break;
      }
      if(!accountPlayerId||!requestId){
        send(ws,{type:'arcade_game_start_result',requestId,ok:false,error:'Inicia sesión con tu cuenta de alumno para pagar con Áureos.'});
        break;
      }
      const arcadePlayer=resolveAuthenticatedWalletPlayer(loadPlayers(),accountPlayerId);
      if(!arcadePlayer){
        send(ws,{type:'arcade_game_start_result',requestId,ok:false,error:'No se pudo encontrar la cuenta del alumno. Vuelve a iniciar sesión.'});
        break;
      }
      // Si el archivo del juego no se puede leer, no se cobra: el alumno no perdería Áureos sin poder jugar.
      try{fs.accessSync(path.join(__dirname,'recursos',ARCADE_GAMES[gameId].file),fs.constants.R_OK);}
      catch(_){send(ws,{type:'arcade_game_start_result',requestId,ok:false,error:'Este juego no está disponible ahora mismo. No se descontaron Áureos.'});break;}
      const requestKey=`${accountPlayerId}:${gameId}:${requestId}`;
      let launch=arcadeLaunchTokensByRequest.get(requestKey);
      if(launch?.used||launch&&launch.expiresAt<=Date.now()){
        send(ws,{type:'arcade_game_start_result',requestId,ok:false,error:'Esta entrada ya expiró o fue utilizada. Solicita una nueva partida.'});
        break;
      }
      if(launch&&(!arcadeLaunchTokens.has(launch.gameToken)||arcadeLaunchTokens.get(launch.gameToken).expiresAt<=Date.now())){
        for(const [key,value] of arcadeLaunchTokens)if(value.expiresAt<=Date.now())arcadeLaunchTokens.delete(key);
        send(ws,{type:'arcade_game_start_result',requestId,ok:false,error:'El pase de esta partida venció. Inicia una compra nueva para volver a jugar.'});
        break;
      }
      const getResultExtra=()=>{
        if(!launch){
          const gameToken=crypto.randomBytes(24).toString('base64url');
          launch={gameToken,gameId,expiresAt:Date.now()+2*60*1000,used:false};
          arcadeLaunchTokensByRequest.set(requestKey,launch);
          arcadeLaunchTokens.set(gameToken,{accountPlayerId,gameId,requestKey,expiresAt:launch.expiresAt});
        }
        return {gameToken:launch.gameToken,gameId:launch.gameId};
      };
      potDeductMessages.handlePotDeduct(ws,{
        type:'pot_deduct',resultType:'arcade_game_start_result',reason:`juego_arcade_${gameId}`,
        requestId,getResultExtra,name:arcadePlayer.name,accountPlayerId,amount:50,
        id:`arcade:${accountPlayerId}:${gameId}:${requestId}`
      });
      break;
    }

    case 'pot_award': {
      const room=rooms.get(ws.roomId);
      if(!room||!room.players.some(player=>player.ws===ws)||room.mpGameMode!=='apuestas'||!room.gameStarted||String(msg.gameId||'')!==String(room.gameId)||room.finishedByPlayer?.size!==room.players.length){
        send(ws,{type:'pot_award_result',ok:false,error:'La partida todavía no está lista para liquidar'});
        break;
      }
      send(ws,{type:'pot_award_result',ok:settleApuestasRoom(room)});
      break;
    }

      // ── Apuesta multijugador: empate — reparte el bote entre los puntajes más altos ──
    case 'pot_draw': {
      const room=rooms.get(ws.roomId);
      if(!room||!room.players.some(player=>player.ws===ws)||room.mpGameMode!=='apuestas'||!room.gameStarted||String(msg.gameId||'')!==String(room.gameId)||room.finishedByPlayer?.size!==room.players.length){
        send(ws,{type:'pot_award_result',ok:false,error:'La partida todavía no está lista para liquidar'});
        break;
      }
      send(ws,{type:'pot_award_result',ok:settleApuestasRoom(room),draw:true});
      break;
    }

    // ── Multijugador (no apuestas): ajusta el premio final según ganador, empate o derrota ──
    // El cliente solo avisa que todos terminaron; el servidor deriva posiciones y puntajes
    // desde los resultados guardados y aplica la diferencia de forma idempotente.
    case 'mp_winner_bonus': {
      const room=rooms.get(ws.roomId);
      const allowedModes=new Set(['race','rounds','steal']);
      const allFinished=room&&room.players.every(player=>room.finishedByPlayer?.has(player.idx)||player.disconnected);
      if(!room||!room.players.some(player=>player.ws===ws)||!room.gameStarted||!allowedModes.has(room.mpGameMode)||String(msg.gameId||'')!==String(room.gameId)||!allFinished){
        send(ws,{type:'error',code:'mp_settlement_not_ready',message:'El resultado multijugador todavía no está listo'});
        break;
      }
      const scores=room.players.filter(player=>room.finishedByPlayer?.has(player.idx)).map(player=>({player,score:Number(room.finishedByPlayer.get(player.idx)?.finalScore)||0}));
      if(!scores.length){send(ws,{type:'error',code:'mp_result_missing',message:'No hay resultados terminados para liquidar'});break;}
      const top=Math.max(0,...scores.map(item=>item.score));
      const winners=scores.filter(item=>item.score===top).map(item=>item.player.name);
      if(winners.length>1)mpWinnerBonusMessages.handleMpDrawSettlement(ws,{...msg,gameId:room.gameId});
      else mpWinnerBonusMessages.handleMpWinnerBonus(ws,{...msg,winners,gameId:room.gameId});
      break;
    }

  }
}

// Avisa al cliente que hay un examen activo (se llama tanto al identificarse como al jugar,
// para que alumnos que aún están en la pantalla de inicio también reciban el aviso)
function _checkExamNotify(ws, grade){
  if(ws.readyState!==WebSocket.OPEN||!ws._studentAccountPlayerId) return;
  if(!ws._examNotifiedTests) ws._examNotifiedTests=new Set();
  [...examModes.values()].forEach(mode=>{
    if(mode.paused) return;
    const key=mode.testId||String(mode.startedAt);
    const eligible=mode.testId?testService.isEligible(mode.testId,ws._studentAccountPlayerId)&&testService.studentCanAccess(mode.testId,ws._studentAccountPlayerId):_examAudienceMatchesFor(mode,ws.playerName,grade);
    if(Array.isArray(mode.audienceAccountPlayerIds)&&mode.audienceAccountPlayerIds.includes(ws._studentAccountPlayerId)&&eligible&&!ws._examNotifiedTests.has(key)){
      ws.send(JSON.stringify({type:'exam_start',config:mode}));
      ws._examNotifiedTests.add(key);
    }
  });
}

// ── Resultado multijugador: revancha y salida ─────────────────
function sendRoomGame(room,data,players=room.players){
  players.forEach(player=>{ if(player.ws?.readyState===WebSocket.OPEN) send(player.ws,{type:'game_msg',data}); });
}

function clearReplayState(room){
  if(room?.replayTimer){ clearTimeout(room.replayTimer); room.replayTimer=null; }
  if(room) room.replayVotes=new Map();
}

function releaseRoomToLobby(room,reason='replay_cancelled'){
  clearReplayState(room);
  room.players.forEach(player=>{
    if(player.ws?.readyState===WebSocket.OPEN){
      send(player.ws,{type:'return_to_lobby',reason});
      player.ws.roomId=null; player.ws.role=null; player.ws.playerIdx=null;
    }
  });
  rooms.delete([...rooms.entries()].find(([,candidate])=>candidate===room)?.[0]);
  broadcastRoomsList();
}

function cancelReplay(room,reason='replay_cancelled'){
  if(!room||room.status!=='playing') return;
  L.room(`Revancha cancelada en sala [${[...rooms.entries()].find(([,candidate])=>candidate===room)?.[0]||'?'}]: ${reason}`);
  releaseRoomToLobby(room,reason);
}

function scheduleReplayDecision(room){
  if(room.replayTimer) return;
  room.replayTimer=setTimeout(()=>{
    room.replayTimer=null;
    if(room.status==='playing') cancelReplay(room,'replay_timeout');
  },10000);
}

function handleReplayVote(ws,room,wantsReplay){
  if(room.status!=='playing'||!room.gameStarted) return;
  const player=room.players.find(candidate=>candidate.ws===ws);
  if(!player) return;
  scheduleReplayDecision(room);
  room.replayVotes.set(player.idx,Boolean(wantsReplay));
  const yes=room.players.filter(candidate=>room.replayVotes.get(candidate.idx)===true);
  const host=room.players.find(candidate=>candidate.role==='host');
  sendRoomGame(room,{type:'replay_status',hostConfirmed:room.replayVotes.get(host?.idx)===true,
    confirmed:yes.length,playerCount:room.players.length});
  if(!room.replayVotes.get(host?.idx)) return;
  if(yes.length<2){
    if(room.players.length<=2&&room.replayVotes.get(player.idx)===false) cancelReplay(room,'not_enough_players');
    return;
  }
  const excluded=room.players.filter(candidate=>!yes.includes(candidate));
  room.players=room.players.filter(candidate=>yes.includes(candidate));
  room.replayVotes=new Map();
  if(room.replayTimer){clearTimeout(room.replayTimer);room.replayTimer=null;}
  excluded.forEach(candidate=>{
    if(candidate.ws?.readyState===WebSocket.OPEN) send(candidate.ws,{type:'replay_excluded',reason:'not_confirmed'});
    if(candidate.ws){candidate.ws.roomId=null;candidate.ws.role=null;candidate.ws.playerIdx=null;}
  });
  const playerList=room.players.map(candidate=>({name:candidate.name,idx:candidate.idx}));
  room.players.forEach(candidate=>send(candidate.ws,{type:'replay_ready',playerList,playerCount:room.players.length}));
  broadcastRoomsList();
}

function handleResultsExit(ws,room){
  const player=room.players.find(candidate=>candidate.ws===ws);
  if(!player) return;
  L.room(`${ws.playerName||'?'} eligió salir de resultados en sala ${ws.roomId}`);
  send(ws,{type:'leave_ack'});
  if(player.role==='host'){
    room.players.filter(candidate=>candidate.ws!==ws).forEach(candidate=>{
      if(candidate.ws?.readyState===WebSocket.OPEN) send(candidate.ws,{type:'host_left'});
      candidate.ws.roomId=null; candidate.ws.role=null; candidate.ws.playerIdx=null;
    });
    ws.roomId=null; ws.role=null; ws.playerIdx=null;
    rooms.delete([...rooms.entries()].find(([,candidate])=>candidate===room)?.[0]);
    broadcastRoomsList();
    return;
  }
  room.players=room.players.filter(candidate=>candidate!==player);
  ws.roomId=null; ws.role=null; ws.playerIdx=null;
  clearReplayState(room);
  if(room.players.length<2){
    room.players.forEach(candidate=>{
      if(candidate.ws?.readyState===WebSocket.OPEN){
        send(candidate.ws,{type:'return_to_lobby',reason:'not_enough_players'});
        candidate.ws.roomId=null; candidate.ws.role=null; candidate.ws.playerIdx=null;
      }
    });
    rooms.delete([...rooms.entries()].find(([,candidate])=>candidate===room)?.[0]);
  }else{
    room.players.forEach(candidate=>send(candidate.ws,{type:'player_left',name:player.name,idx:player.idx,remaining:room.players.length}));
  }
  broadcastRoomsList();
}

// ── Notificación de resultado de pozo/bono pendiente ──────────
// Si el jugador tiene una sesión abierta lo notifica ya; si no, la deja en cola (puede
// acumular más de un mensaje — p.ej. pozo de apuestas y bono de ganador casi a la vez) para
// entregarla en cuanto vuelva a identificarse (p.ej. ya está jugando otra partida)
function _sendOrQueueMsg(name, payload, accountPlayerId=null){
  const key=accountPlayerId?`account:${accountPlayerId}`:(name||'').toLowerCase();
  if(!key) return;
  const session=gameSessions.listSessions().find(s=>accountPlayerId?s.accountPlayerId===accountPlayerId:(s.name&&s.name.toLowerCase()===key));
  if(session?.ws?.readyState===WebSocket.OPEN){ send(session.ws,payload); }
  else { const q=pendingPotMsgs.get(key)||[]; q.push(payload); pendingPotMsgs.set(key,q); }
}
function _deliverPendingPotMsg(s){
  if(!s||!s.name) return;
  const keys=[s.accountPlayerId?`account:${s.accountPlayerId}`:null,s.name.toLowerCase()].filter(Boolean);
  const queued=keys.map(key=>[key,pendingPotMsgs.get(key)]).find(([,q])=>q&&q.length);
  if(!queued)return;
  const [key,q]=queued;
  if(s.ws?.readyState===WebSocket.OPEN){
    q.forEach(payload=>send(s.ws,payload));
    pendingPotMsgs.delete(key);
  }
}

// ── Disconnect ───────────────────────────────────────────────
function onDisconnect(ws){ // Marca la sesión como desconectada; la borra en 15 s si no reconecta
  const sessionId=getSessionId(ws);
  if(sessionId){
    const s=findActiveSession(gameSessions,sessionId);
    if(s&&s.ws&&s.ws!==ws)return;
    if(s&&s.name&&s.name!=='?'&&!ws._kicked){
      if(ws._clientClosing){
        gameSessions.removeSession(sessionId);
      }else{
        gameSessions.markDisconnected(sessionId);
      }
      schedulePanelBroadcast();
    } else {
      gameSessions.removeSession(sessionId);
    }
  }
  if(ws.roomId){
    const room=rooms.get(ws.roomId);
    if(room){
      if(ws._kicked){
        // Expulsado por el maestro → remoción permanente, sin reservar slot de reconexión
        room.players=room.players.filter(p=>p.ws!==ws);
        const remaining=room.players.filter(p=>p.ws?.readyState===WebSocket.OPEN);
        remaining.forEach(p=>send(p.ws,{type:'player_left',name:ws.playerName,idx:ws.playerIdx,remaining:remaining.length}));
        if(remaining.length===0) rooms.delete(ws.roomId);
      } else if(ws.role==='host'&&room.status!=='playing'){
        // Anfitrión salió del lobby → eliminar sala y avisar a los guests
        room.players.forEach(p=>{ if(p.ws!==ws) send(p.ws,{type:'host_left',name:ws.playerName}); });
        rooms.delete(ws.roomId);
      } else if(ws.role==='host'&&room.status==='playing'&&!room.gameStarted){
        // El host ya habia abierto la configuracion multijugador, pero la partida real
        // aun no iniciaba. En este punto los invitados deben salir de inmediato y no
        // quedarse viendo una configuracion "fantasma" de una sala que ya no existe.
        room.players.forEach(p=>{ if(p.ws!==ws) send(p.ws,{type:'host_left',name:ws.playerName}); });
        rooms.delete(ws.roomId);
      } else if(ws.role==='host'&&room.status==='playing'&&room.gameStarted&&room.finishedByPlayer?.size!==room.players.length){
        if(room.mpGameMode==='apuestas')settleApuestasRoom(room,{abandonedPlayerIdx:ws.playerIdx,abandonedHost:true});
        else settleNormalAbandonment(room);
        room.players.forEach(p=>{
          if(p.ws!==ws&&p.ws?.readyState===WebSocket.OPEN)send(p.ws,{type:'host_left',name:ws.playerName,abandoned:true,gameId:room.gameId});
          if(p.ws&&p.ws!==ws){p.ws.roomId=null;p.ws.role=null;p.ws.playerIdx=null;}
        });
        rooms.delete(ws.roomId);
      } else if(room.status==='playing'){
        // Partida en curso → conservar el slot para permitir reconexión, con expiración
        // (antes el slot quedaba ocupado para siempre si el alumno nunca volvía a conectar)
        const slot=room.players.find(p=>p.ws===ws);
        if(slot){
          slot.ws=null; slot.disconnected=true;
          if(slot._disconnectTimer) clearTimeout(slot._disconnectTimer);
        }
        const active=room.players.filter(p=>p.ws?.readyState===WebSocket.OPEN);
        active.forEach(p=>send(p.ws,{type:'player_left',name:ws.playerName,idx:ws.playerIdx,remaining:active.length}));
        if(active.length===0&&!room._emptyTimer){
          // Nadie activo: dar margen de 60s para que alguien reconecte antes de borrar la sala
          // (antes se borraba de inmediato y el último jugador perdía la partida sin poder volver)
          room._emptyTimer=setTimeout(()=>{
            const r=rooms.get(ws.roomId);
            if(r&&r.players.every(p=>p.ws?.readyState!==WebSocket.OPEN)) rooms.delete(ws.roomId);
          },60000);
        }
      } else {
        // Lobby: eliminar jugador normalmente
        room.players=room.players.filter(p=>p.ws!==ws);
        const remaining=room.players.length;
        room.players.forEach(p=>send(p.ws,{type:'player_left',name:ws.playerName,idx:ws.playerIdx,remaining}));
        compactLobbyRoomSlots(room);
        if(remaining===0) rooms.delete(ws.roomId);
      }
      broadcastRoomsList();
    }
  }
}

function getRoomsList(){ return [...rooms.entries()].filter(([,r])=>r.status==='lobby'&&r.players.length<r.maxPlayers).map(([id,r])=>({id,name:r.name,host:r.hostName,playerCount:r.players.length,maxPlayers:r.maxPlayers,mpGameMode:r.mpGameMode,betAmount:r.betAmount||0,difficulty:r.config?.difficulty||'',qpt:r.config?.qpt||0,ops:Array.isArray(r.config?.ops)?r.config.ops:[],tblSelMode:r.config?.tblSelMode||'all',tables:Array.isArray(r.config?.tables)?r.config.tables:[]})); } // Retorna la lista de salas disponibles en lobby con espacio libre
function broadcastRoomsList(){ const msg={type:'rooms_list',rooms:getRoomsList()}; wss.clients.forEach(ws=>{ if(!ws.roomId) send(ws,msg); }); }

// ── IP helper ────────────────────────────────────────────────
function getLocalIP(){
  const virtualPattern=/virtual|vmware|virtualbox|hyper-v|hyperv|vpn|tunnel|tailscale|hamachi|zerotier|wsl|bluetooth|loopback|docker|wireguard/i;
  const candidates=[];
  for(const [name,ifaces] of Object.entries(os.networkInterfaces())){
    for(const i of ifaces||[]){
      if(i.family!=='IPv4'||i.internal||/^127\.|^169\.254\.|^0\./.test(i.address)) continue;
      let score=0;
      if(/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)) score+=20;
      if(/wi-?fi|wireless|ethernet|lan/i.test(name)) score+=50;
      if(virtualPattern.test(name)) score-=1000;
      candidates.push({address:i.address,score:name==='Wi-Fi'?score+10:score,name});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  if(candidates[0]) return candidates[0].address;
  return 'localhost';
}

function _examAudienceMatchesFor(mode,name,grade){
  const players=loadPlayers();
  const player=name?resolveAccountPlayer(players,{name}):null;
  // Para cuentas registradas, el grado del perfil es la fuente de verdad. Así un
  // selector antiguo o una sesión pendiente no puede cruzar pruebas entre grados.
  const effectiveGrade=player?.grade||grade;
  if(!_examGradeMatches(mode?.grade,effectiveGrade)) return false;
  if(!Array.isArray(mode?.audienceAccountPlayerIds)) return true;
  if(!mode.audienceAccountPlayerIds.length||!player) return false;
  try{return mode.audienceAccountPlayerIds.includes(resolveAccountPlayerId(player,buildLegacyIdentityMap(players)));}
  catch(_){return false;}
}
function _examAudienceMatches(name){return _examAudienceMatchesFor(examMode,name,'');}

// ── Start ────────────────────────────────────────────────────
server.listen(PORT,'0.0.0.0',()=>{
  const ip=getLocalIP();
  console.log('------------------------------------------------------');
  console.log('  Math Attack - Servidor Multijugador');
  console.log('------------------------------------------------------');
  console.log('  Puerto: '+PORT);
  console.log('  IP: '+ip);
  console.log('');
  console.log('  Juego:    http://'+ip+':'+PORT);
  console.log('  Maestro:  http://'+ip+':'+PORT+'/maestro');
  console.log('  Ranking:  http://'+ip+':'+PORT+'/ranking');
  console.log('');
  console.log('  Celulares: abrir Chrome -> http://'+ip+':'+PORT);
  console.log('------------------------------------------------------');
});
function shutdown(){
  if(shutdownStarted) return;
  shutdownStarted=true;
  console.log('\n  Deteniendo servidor...');
  panelBroadcaster.stop();
  clearInterval(testScheduleInterval);
  clearInterval(heartbeatInterval);
  clearInterval(rankingBackupInterval);
  try{const frozenAttempts=testService.prepareForShutdown();if(frozenAttempts)L.game(`Intentos de prueba congelados al detener servidor: ${frozenAttempts}`);}catch(error){L.err(`No se pudo congelar el avance de pruebas al detener servidor: ${error.message}`);}
  // Un fallo aquí no debe impedir el resto del apagado; lo no escrito sigue en la bitácora.
  try{testStore.flushSync();}catch(error){L.err(`No se pudo escribir pruebas.json al detener: ${error.message}`);}
  // Por si quedó algo en cola sin escribir todavía (las escrituras son asíncronas)
  dataStore.flushSync();
  wss.clients.forEach(ws=>{ try{ ws.close(); }catch(e){} });
  server.close(()=>{ console.log('  Servidor detenido. Hasta luego.\\n'); process.exit(0); });
  setTimeout(()=>process.exit(0), 2000);
}
process.on('SIGINT',  shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP',  shutdown);
process.on('uncaughtException',  (err)=>{
  if(isBrokenPipeError(err)) return;
  if(err?.code==='EADDRINUSE'){
    L.err(`Puerto ${PORT} ya está en uso. Cierra la otra instancia antes de volver a iniciar.`);
    process.exit(1);
    return;
  }
  L.err('Excepción no capturada:',  err.message);
});
process.on('unhandledRejection', (r)  =>{ L.err('Promesa rechazada:',       r?.message||r); });
