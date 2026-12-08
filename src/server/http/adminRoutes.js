'use strict';
function parseJsonObject(body){const v=JSON.parse(body);if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('El cuerpo debe ser un objeto JSON');return v;}

const { buildLegacyIdentityMap, resolveAccountPlayerId } = require('../exams/legacyIdentityAdapter');
const { getCurrentMedalPoints, getMedalLevel } = require('../../client/shared/medalProgress');

let rankingPdfBrowserPromise=null;
async function renderRankingPdf(html){
  if(!rankingPdfBrowserPromise){
    const { chromium }=require('playwright');
    rankingPdfBrowserPromise=chromium.launch({headless:true});
  }
  const browser=await rankingPdfBrowserPromise;
  const page=await browser.newPage();
  try{
    await page.setContent(html,{waitUntil:'domcontentloaded',timeout:15000});
    return await page.pdf({format:'A4',landscape:true,printBackground:true,preferCSSPageSize:true,margin:{top:'10mm',right:'10mm',bottom:'10mm',left:'10mm'}});
  }finally{ await page.close(); }
}

const { toRankingSummary, toRankingDetails, filterStudentRows } = require('./rankingViews');

function createHttpAdminRoutes(context) {
  const getStudentAccountId = context.getStudentAccountId;
  const loginRateLimiter=context.loginRateLimiter;
  const getStudentAccountIdForPlayer=context.getStudentAccountIdForPlayer;
  const revokeStudentSessionsForAccount=context.revokeStudentSessionsForAccount;
  const broadcastWalletUpdate = context.broadcastWalletUpdate;
  const { readBody, sendJson, requireAdmin, send, WebSocket, wss, maestroClients, connLog, getSessionId, getExternalPlayerId, getConnectionId, findActiveSession, gameSessions, loadRanking, saveRanking, buildRankingCsv, importRankingRows, removePlayerResults, removeRankingResult, removeRankingResults, persistCheckpoint, L, loadPlayers, savePlayers, calculatePlayerAverages, buildPlayerProfile, findPlayerById, findPlayerIndexById, findPlayerByName, preparePlayerRegistration, authenticatePlayerAsync, consumePasswordMigrationFlag, verifyPlayerPasswordAsync, updatePlayerPinAsync, REGISTRATION_REQUIRED_ERROR, INVALID_PLAYER_NAME_ERROR, getPlayerExperience, getPlayerLevel, ensurePlayerExperience, addPlayerInventoryItem, setPlayerInventoryQuantity, consumePlayerInventoryItem, normalizeAdminPin, updatePlayerPin, updatePlayerGrade, updatePlayerAvatar, ensurePlayerCosmetics, unlockPlayerCosmetic, calculateDirectGameReward, logAureosTx, resolveAccountPlayer, loadAureosLog, saveAureosLog, flushSync, buildStudentHistory, testService } = context;
  const adminState = context.adminState;
  const pinChangeNotifications = context.pinChangeNotifications;
  const groupService = context.groupService;
  const saveAdminConfig = context.saveAdminConfig;
  const problemBankService=context.problemBankService;
  const withMedalLevel=(player,ranking)=>{
    const medalPoints=getCurrentMedalPoints(ranking,player?.name);
    const medalLevel=getMedalLevel(medalPoints);
    return {...buildPlayerProfile(player),level:{level:medalLevel,name:`Nivel ${medalLevel}`},medalPoints,medalLevel};
  };

  function matches(req) {
    const url = req.url.split('?')[0];
    if (/^\/api\/maestro\/groups(?:\/[0-9a-f-]+(?:\/members(?:\/[0-9a-f-]+)?)?)?$/i.test(url)) return true;
    if (req.method === 'GET' && (url === '/api/ranking' || url === '/api/ranking/details' || url === '/api/student/ranking' || url === '/api/ranking/avatars' || url === '/api/ranking/students' || url === '/api/ranking/export' ||
      url === '/api/maestro/config' || url === '/api/maestro/problems' || url === '/api/players' || url === '/api/maestro/pin-change-notifications' ||
      url.startsWith('/api/players/get-pin') || url === '/api/players/export' ||
      url.startsWith('/api/students/history') || url.startsWith('/api/players/aureos-log'))) return true;
      if (req.method === 'POST' && (url === '/api/ranking/exam-pdf' || url === '/api/connections' || url === '/api/maestro/auth' ||
        url === '/api/maestro/config' || url === '/api/maestro/problems' || url === '/api/maestro/problems/validate' || url === '/api/maestro/pin-change-notifications/read' || url === '/api/ranking/clear' ||
      url === '/api/ranking/clear-student' || url === '/api/ranking/delete-game' || url === '/api/ranking/delete-games' ||
      url === '/api/ranking/import' || url === '/api/ranking/checkpoint' ||
      url === '/api/cmd/all' || url.startsWith('/api/cmd/') ||
      url === '/api/players/register' || url === '/api/players/login' ||
      url === '/api/players/buy' ||
      url === '/api/players/add-aureos' || url === '/api/players/use-power' ||
      url === '/api/players/admin-aureos' || url === '/api/players/admin-power' ||
      url === '/api/players/admin-pin' || url === '/api/players/admin-grade' || url === '/api/players/admin-group-label' ||
      url === '/api/players/aureos-log/clear' || url === '/api/players/aureos-reset' || url === '/api/players/bulk-aureos' ||
      url === '/api/players/set-color' || url === '/api/players/buy-cosmetic' ||
      url === '/api/players/coinrob' || url === '/api/players/set-avatar')) return true;
    if(req.method==='PATCH'&&/^\/api\/maestro\/problems\/[^/]+$/.test(url))return true;
    if(req.method==='DELETE'&&/^\/api\/maestro\/problems\/[^/]+$/.test(url))return true;
    return req.method === 'DELETE' && /^\/api\/players\/[^/]+$/.test(url);
  }

  function handle(req, res) {
    const url = req.url.split('?')[0];
  if(url==='/api/maestro/pin-change-notifications'&&req.method==='GET'){
    if(!requireAdmin(req,res))return;
    const notifications=pinChangeNotifications?.list?.()||[];
    return sendJson(res,200,{ok:true,notifications,unreadCount:notifications.filter(item=>!item.readAt).length});
  }
  if(url==='/api/maestro/pin-change-notifications/read'&&req.method==='POST'){
    if(!requireAdmin(req,res))return;
    if(!pinChangeNotifications)return sendJson(res,503,{ok:false,error:'Avisos de PIN no disponibles.'});
    try{
      const notifications=pinChangeNotifications.markAllRead();
      return sendJson(res,200,{ok:true,notifications,unreadCount:0});
    }catch(error){return sendJson(res,500,{ok:false,error:'No se pudieron guardar los avisos leídos.'});}
  }
  if(url==='/api/maestro/problems'&&req.method==='GET'){
    if(!requireAdmin(req,res))return;
    if(!problemBankService)return sendJson(res,503,{ok:false,error:'Banco de problemas no disponible'});
    try{
      const problems=problemBankService.read().map(({id,op,a,b,problem,keywords,difficulty})=>({id,op,a,b,problem,keywords,difficulty}));
      return sendJson(res,200,{ok:true,problems});
    }catch(error){return sendJson(res,503,{ok:false,error:error.message||'Banco de problemas no disponible'});}
  }
  if(url==='/api/maestro/problems'&&req.method==='POST'){
    if(!requireAdmin(req,res))return;
    if(!problemBankService)return sendJson(res,503,{ok:false,error:'Banco de problemas no disponible'});
    return readBody(req,res,body=>{
      let input;try{input=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud inválida'});}
      try{return sendJson(res,201,{ok:true,...problemBankService.add(input)});}
      catch(error){const message=error.message||'No se pudo registrar el problema';return sendJson(res,/ya existe/.test(message)?409:422,{ok:false,error:message});}
    });
  }
  if(url==='/api/maestro/problems/validate'&&req.method==='POST'){
    if(!requireAdmin(req,res))return;
    if(!problemBankService)return sendJson(res,503,{ok:false,error:'Banco de problemas no disponible'});
    return readBody(req,res,body=>{
      let input;try{input=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud inválida'});}
      try{return sendJson(res,200,{ok:true,...problemBankService.validate(input)});}
      catch(error){return sendJson(res,422,{ok:false,error:error.message||'No se pudo revisar el problema'});}
    });
  }
  const problemIdMatch=url.match(/^\/api\/maestro\/problems\/([^/]+)$/);
  if(problemIdMatch&&req.method==='PATCH'){
    if(!requireAdmin(req,res))return;
    if(!problemBankService)return sendJson(res,503,{ok:false,error:'Banco de problemas no disponible'});
    return readBody(req,res,body=>{
      let input;try{input=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud inválida'});}
      let id;try{id=decodeURIComponent(problemIdMatch[1]);}catch(_){return sendJson(res,400,{ok:false,error:'Identificador inválido'});}
      try{return sendJson(res,200,{ok:true,...problemBankService.update(id,input)});}
      catch(error){const message=error.message||'No se pudo actualizar el problema';return sendJson(res,/no encontrado/.test(message)?404:/ya existe/.test(message)?409:422,{ok:false,error:message});}
    });
  }
  if(problemIdMatch&&req.method==='DELETE'){
    if(!requireAdmin(req,res))return;
    if(!problemBankService)return sendJson(res,503,{ok:false,error:'Banco de problemas no disponible'});
    let id;try{id=decodeURIComponent(problemIdMatch[1]);}catch(_){return sendJson(res,400,{ok:false,error:'Identificador inválido'});}
    try{return sendJson(res,200,{ok:true,...problemBankService.remove(id)});}
    catch(error){
      const message=error.message||'No se pudo eliminar el problema';
      // M26: el problema lo usan pruebas sin cerrar: 409 con la lista para que el maestro sepa cuáles.
      if(error.code==='PROBLEM_IN_USE')return sendJson(res,409,{ok:false,error:message,code:'PROBLEM_IN_USE',usedBy:Array.isArray(error.usedBy)?error.usedBy:[]});
      return sendJson(res,/no encontrado/.test(message)?404:/no se puede eliminar/.test(message)?409:422,{ok:false,error:message});
    }
  }
  if(req.method==='POST'&&url==='/api/players/coinrob'){
    return sendJson(res,410,{ok:false,error:'El robo de monedas se liquida desde la partida.'});
  }
  if(req.method==='POST'&&url==='/api/ranking/exam-pdf'){
    return readBody(req,res,async body=>{
      let data={};try{data=parseJsonObject(body||'{}');}catch(_){return sendJson(res,400,{ok:false,error:'Solicitud invalida'});}
      if(typeof data.html!=='string'||!data.html.trim())return sendJson(res,400,{ok:false,error:'Reporte vacio'});
      try{
        const pdf=await renderRankingPdf(data.html);
        const filename=String(data.filename||'math-attack-prueba.pdf').replace(/[^a-z0-9._-]+/gi,'-');
        res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${filename||'math-attack-prueba.pdf'}"`,'Content-Length':pdf.length,'Cache-Control':'no-store'});
        res.end(pdf);
      }catch(error){ L.err(`No se pudo generar PDF de ranking: ${error.message}`); if(!res.headersSent)sendJson(res,500,{ok:false,error:'No se pudo generar el PDF'}); }
    });
  }
  // ── Registro central de grupos ───────────────────────────
  const groupMatch=url.match(/^\/api\/maestro\/groups(?:\/([0-9a-f-]+)(?:\/members(?:\/([0-9a-f-]+))?)?)?$/i);
  if(groupMatch){
    if(!['GET','POST','PATCH','DELETE'].includes(req.method))return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
    if(!requireAdmin(req,res))return;
    if(!groupService)return sendJson(res,503,{ok:false,error:'Grupos no disponibles'});
    if(req.method==='GET'){
      try{return groupMatch[1]?sendJson(res,200,{ok:true,group:groupService.get(groupMatch[1])}):sendJson(res,200,{ok:true,groups:groupService.list()});}
      catch(e){return sendJson(res,/no encontrado/.test(e.message)?404:422,{ok:false,error:e.message});}
    }
    return readBody(req,res,body=>{
      let data={};try{data=body?parseJsonObject(body):{};}catch(_){return sendJson(res,400,{ok:false,error:'JSON invalido'});}
      try{
        if(req.method==='POST'&&!groupMatch[1])return sendJson(res,201,{ok:true,...groupService.create({...data,actor:'admin'})});
        if(req.method==='PATCH'&&groupMatch[1])return sendJson(res,200,{ok:true,...groupService.update({...data,groupId:groupMatch[1],actor:'admin'})});
        if(req.method==='POST'&&groupMatch[1]&&!groupMatch[2])return sendJson(res,200,{ok:true,...groupService.addMember({...data,groupId:groupMatch[1],actor:'admin'})});
        if(req.method==='DELETE'&&groupMatch[1]&&groupMatch[2])return sendJson(res,200,{ok:true,...groupService.removeMember({...data,groupId:groupMatch[1],accountPlayerId:groupMatch[2],actor:'admin'})});
        return sendJson(res,405,{ok:false,error:'Metodo no permitido'});
      }catch(e){const msg=e.message||'Solicitud invalida';return sendJson(res,/no encontrado|no pertenece/.test(msg)?404:/no autorizado/.test(msg)?403:/duplicado|ya pertenece|contradictorio/.test(msg)?409:/revision antigua|invalido|obligatorio/.test(msg)?422:400,{ok:false,error:msg});}
    });
  }
  // ── Ranking data API ──
  // ── Export CSV ──
  if(req.method==='GET'&&url==='/api/ranking/students'){
    const adminName=String(adminState.username||'admin').trim().toLocaleLowerCase();
    const avatarFields=['style','animal','extraterrestrial','robot','skin','headShape','brows','hairStyle','hairColor','eyeType','eyeColor','mouth','accessory','ears','nose','furColor','furPattern','alienColor','antennaStyle','antennaColor','robotShell','robotScreen'];
    const students=loadPlayers().filter(player=>String(player?.name||'').trim()&&String(player.name).trim().toLocaleLowerCase()!==adminName).map(player=>{
      const avatar={};
      if(player.avatar&&typeof player.avatar==='object')for(const field of avatarFields)if(typeof player.avatar[field]==='string')avatar[field]=player.avatar[field];
      return {name:String(player.name).trim(),grade:String(player.grade||''),avatar};
    });
    return sendJson(res,200,{students});
  }
  if(req.method==='GET'&&url==='/api/ranking/avatars'){
    const rankedNames=new Set(loadRanking().map(row=>String(row?.name||'').trim().toLocaleLowerCase()).filter(Boolean));
    const avatarFields=['style','animal','extraterrestrial','robot','skin','headShape','brows','hairStyle','hairColor','eyeType','eyeColor','mouth','accessory','ears','nose','furColor','furPattern','alienColor','antennaStyle','antennaColor','robotShell','robotScreen'];
    const avatars=[];
    for(const player of loadPlayers()){
      const name=String(player?.name||'').trim();
      if(!name||!rankedNames.has(name.toLocaleLowerCase())||!player.avatar||typeof player.avatar!=='object')continue;
      const avatar={};
      for(const field of avatarFields)if(typeof player.avatar[field]==='string')avatar[field]=player.avatar[field];
      if(Object.keys(avatar).length)avatars.push({name,avatar});
    }
    return sendJson(res,200,{avatars});
  }
  if(req.method==='GET'&&url==='/api/ranking/export'){
    if(!requireAdmin(req,res)) return;
    res.writeHead(200,{
      'Content-Type':'text/csv;charset=utf-8',
      'Content-Disposition':'attachment;filename="math-attack-ranking.csv"'
    });
    res.end(buildRankingCsv(loadRanking())); // BOM for Excel UTF-8
    return;
  }
  // El historial completo es del maestro (resumen + detalle aparte); el alumno solo recibe el suyo con su sesión.
  if(req.method==='GET'&&(url==='/api/ranking'||url==='/api/ranking/details'||url==='/api/student/ranking')){
    let ownRows=null;
    if(url==='/api/student/ranking'){
      const accountPlayerId=getStudentAccountId(req);
      if(!accountPlayerId) return sendJson(res,401,{ok:false,error:'Sesion no valida'});
      ownRows=rows=>filterStudentRows(rows,loadPlayers(),accountPlayerId);
    }else if(!requireAdmin(req,res)) return;
    const testsById=new Map();
    const attemptsById=new Map();
    const questionDetailFromAttempt=attempt=>{
      const questions=attempt?.progress?.questions;
      const answers=attempt?.progress?.answers;
      if(!Array.isArray(questions)||!questions.length||!Array.isArray(answers)) return null;
      const answersById=new Map(answers.map(item=>[item.questionId,item]));
      return questions.reduce((out,q)=>{
        const answer=answersById.get(q.questionId),op=q.op||'×';
        if(!out[op]) out[op]=[];
        out[op].push({questionId:q.questionId||null,operation:op,mode:['individual','operations','problems'].includes(q.questionMode)?q.questionMode:'unclassified',problemKind:q.problemKind||null,answerMode:q.answerMode||null,table:q.table??q.a??null,a:q.a??null,b:q.b??null,dividend:q._divA??null,question:q.problem||q.text||`${q.a??''} ${op} ${q.b??''}`.trim(),studentAnswer:q.questionMode==='operations'?null:(answer?.answer??null),expectedAnswer:q.answer??null,elapsedMs:Number.isFinite(Number(answer?.elapsedMs))?Number(answer.elapsedMs):null,status:answer?.timeout===true||answer?.status==='timeout'?'timeout':answer?.corrected===true?'correct':answer?'wrong':'timeout'});
        return out;
      },{});
    };
    try{ (testService?.list?.()||[]).forEach(test=>{ const title=test.title||test.configuration?.title||test.configurationSnapshot?.title||test.folio; if(test.testId&&title) testsById.set(String(test.testId),String(title)); (testService?.listAttempts?.(test.testId)||[]).forEach(attempt=>attemptsById.set(String(attempt.attemptId),attempt)); }); }catch(_){ }
    const currentPlayers=loadPlayers();
    const identityMap=buildLegacyIdentityMap(currentPlayers);
    const playersByName=new Map();
    const playersByAccountId=new Map();
    currentPlayers.forEach(player=>{
      const name=String(player?.name||'').trim().toLocaleLowerCase();
      if(name) playersByName.set(name,player);
      const accountPlayerId=resolveAccountPlayerId(player,identityMap);
      if(accountPlayerId) playersByAccountId.set(String(accountPlayerId),player);
      if(player?.id) playersByAccountId.set(String(player.id),player);
    });
    const ranking=loadRanking().map(row=>{
      const attempt=attemptsById.get(String(row?.attemptId));
      const snapshot=attempt?.progress?.studentSnapshot||{};
      const next={...row};
      const accountPlayerId=next.accountPlayerId||attempt?.accountPlayerId;
      const accountPlayer=accountPlayerId?playersByAccountId.get(String(accountPlayerId)):null;
      if((!next.name||next.name==='?')&&accountPlayer?.name) next.name=accountPlayer.name;
      if((!next.name||next.name==='?')&&snapshot.name) next.name=snapshot.name;
      if(!next.grade&&snapshot.grade) next.grade=snapshot.grade;
      if(!next.grade){ const player=accountPlayer||playersByName.get(String(next.name||'').trim().toLocaleLowerCase()); if(player?.grade) next.grade=player.grade; }
      if((!next.questionDetail||!Object.keys(next.questionDetail).length)&&attempt){ const detail=questionDetailFromAttempt(attempt); if(detail&&Object.keys(detail).length) next.questionDetail=detail; }
      if(!next.testTitle&&testsById.has(String(next.testId))) next.testTitle=testsById.get(String(next.testId));
      return next;
    });
    const payload=ownRows?ownRows(ranking):url==='/api/ranking/details'?toRankingDetails(ranking):ranking.map(toRankingSummary);
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(payload));
    return;
  }

  // ── Estado de conexiones WS (pestaña Conexión del maestro) ──
  if(req.method==='POST'&&url==='/api/connections'){
    readBody(req, res, body=>{
      let parsed={}; try{ parsed=parseJsonObject(body||'{}'); }catch(e){}
      if(!requireAdmin(req,res,parsed)) return;
      const now=Date.now();
      const conns=[];
      wss.clients.forEach(c=>{
        if(c.readyState!==WebSocket.OPEN) return;
        const isMaestro=maestroClients.has(c);
        const sessionId=getSessionId(c);
        const session=!isMaestro?findActiveSession(gameSessions,sessionId):null;
        conns.push({
          id:       getConnectionId(c)||0,
          type:     isMaestro?'maestro':'player',
          name:     isMaestro?'Panel Maestro':(c.playerName||'Anónimo'),
          grade:    session?.grade||'',
          ip:       c._ip||'?',
          connectedMs: now-(c._connTime||now),
          msgIn:    c._msgIn||0,
          msgOut:   c._msgOut||0,
          latency:  c._latency,
          playerId: getExternalPlayerId(c), // Alias externo: aqui significa sessionId.
          gameMode: session?.gameMode||'',
          score:    session?.score||0
        });
      });
      res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
      res.end(JSON.stringify({connections:conns, log:connLog.slice(0,100), ts:now}));
    });
    return;
  }

  // ── Autenticación del panel del maestro ──
  if(req.method==='POST'&&url==='/api/maestro/auth'){
    readBody(req, res, body=>{
      try{
        const {username,password}=parseJsonObject(body);
        if(username!==adminState.username||password!==adminState.password){ sendJson(res,401,{ok:false}); return; }
      }catch(e){ sendJson(res,401,{ok:false}); return; }
      sendJson(res,200,{ok:true});
    });
    return;
  }

  // ── Obtener configuración del maestro (sin contraseña) ──
  if(req.method==='GET'&&url==='/api/maestro/config'){
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({username:adminState.username}));
    return;
  }

  // ── Actualizar credenciales del maestro ──
  if(req.method==='POST'&&url==='/api/maestro/config'){
    readBody(req, res, body=>{
      try{
        const {currentPassword,newUsername,newPassword}=parseJsonObject(body);
        if(!requireAdmin(req,res,{currentPassword})){ return; }
        if(newUsername) adminState.username=newUsername.trim();
        if(newPassword) adminState.password=newPassword;
        saveAdminConfig();
        L.panel(`Credenciales del maestro actualizadas — usuario: ${adminState.username}`);
        sendJson(res,200,{ok:true});
       }catch(e){ sendJson(res,400,{ok:false,error:'Solicitud inválida'}); }
    });
    return;
  }

  // ── Clear ranking ──
  if(req.method==='POST'&&url==='/api/ranking/clear'){
    readBody(req, res, body=>{
      let parsed;
      try{ parsed=parseJsonObject(body); }catch(e){ sendJson(res,401,{ok:false}); return; }
      if(!requireAdmin(req,res,parsed)) return;
      saveRanking([]);
      L.rank('Ranking limpiado manualmente');
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({ok:true}));
    });
    return;
  }

  // ── Clear student history ──
  if(req.method==='POST'&&url==='/api/ranking/clear-student'){
    readBody(req, res, body=>{
      let parsed;
      try{ parsed=parseJsonObject(body); }catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false})); return; }
      const {password,name}=parsed;
      if(!requireAdmin(req,res,parsed)) return;
      if(!name){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false})); return; }
      const lower=name.toLowerCase();
      const result=removePlayerResults(loadRanking(),lower);
      const {removed}=result;
      saveRanking(result.ranking);
      L.rank(`Historial de "${name}" eliminado (${removed} partidas)`);
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({ok:true,removed}));
    });
    return;
  }

  // ── Eliminar partida individual del ranking ──
  if(req.method==='POST'&&url==='/api/ranking/delete-game'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {id}=parsed;
        if(!id){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false})); return; }
        const result=removeRankingResult(loadRanking(),id);
        const {removed}=result;
        if(removed>0){ saveRanking(result.ranking); L.rank(`Partida ${id} eliminada`); }
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,removed}));
      }catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false})); }
    });
    return;
  }

  // Eliminar varios resultados de una sola escritura para no dejar sesiones a medias.
  if(req.method==='POST'&&url==='/api/ranking/delete-games'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const ids=Array.isArray(parsed.ids)?parsed.ids.filter(id=>id!==null&&id!==undefined&&String(id)!==''):[];
        if(!ids.length||ids.length>500){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'La selección de partidas no es válida.'})); return; }
        const result=removeRankingResults(loadRanking(),ids);
        if(result.removed>0){ saveRanking(result.ranking); L.rank(`${result.removed} resultados del ranking eliminados en bloque`); }
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,removed:result.removed}));
      }catch(e){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false})); }
    });
    return;
  }

  // ── Guardar checkpoint de partida en curso (sendBeacon del cliente) ──
  if(req.method==='POST'&&url==='/api/ranking/import'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        const {password}=parsed;
        const rows=Array.isArray(parsed.rows)?parsed.rows:[];
        if(!requireAdmin(req,res,parsed)) return;
        if(!rows.length){
          res.writeHead(400,{'Content-Type':'application/json'});
          res.end(JSON.stringify({ok:false,error:'No hay partidas para importar'}));
          return;
        }
        const imported=importRankingRows(loadRanking(),rows);
        if(imported.added) saveRanking(imported.ranking);
        L.rank(`Importación ranking: ${imported.added} nuevas, ${imported.skipped} duplicadas, ${imported.invalid} inválidas`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,added:imported.added,skipped:imported.skipped,invalid:imported.invalid,total:loadRanking().length}));
      }catch(e){
        res.writeHead(400,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:false,error:'Archivo o solicitud inválida'}));
      }
    });
    return;
  }

  if(req.method==='POST'&&url==='/api/ranking/checkpoint'){
    readBody(req, res, body=>{
      try{
        const msg=parseJsonObject(body);
        const saved=persistCheckpoint(msg,msg.name||'?');
        if(saved.saved) L.rank(`Checkpoint incompleto: ${msg.name} (${msg.gameMode} ${msg.gameType})`);
        res.writeHead(204); res.end();
      }catch(e){ res.writeHead(400); res.end(); }
    });
    return;
  }

  // ── Maestro commands (pause/end) ──
  if(req.method==='POST'&&url.startsWith('/api/cmd/')&&url!=='/api/cmd/all'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {action,playerId}=parsed;
        const session=findActiveSession(gameSessions,playerId);
        if(!session){ res.writeHead(404); res.end('{}'); return; }
        if(action==='pause'){
          send(session.ws,{type:'maestro_cmd',cmd:'pause'});
          session.paused=true;
          L.panel(`⏸️  Pausa enviada a ${session.name}`);
        } else if(action==='resume'){
          send(session.ws,{type:'maestro_cmd',cmd:'resume'});
          session.paused=false;
          L.panel(`▶️  Continuar enviado a ${session.name}`);
        } else if(action==='end'){
          send(session.ws,{type:'maestro_cmd',cmd:'end'});
          L.panel(`🛑 Terminar enviado a ${session.name}`);
        }
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true}));
      } catch(e){ res.writeHead(400); res.end('{}'); }
    });
    return;
  }

  // ── Comandos grupales del maestro (por grado o todos) ──
  if(req.method==='POST'&&url==='/api/cmd/all'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {action,grade}=parsed;
        let count=0;
        gameSessions.listSessions().forEach(s=>{
          if(grade&&s.grade!==grade) return;
          if(action==='pause'&&!s.paused){ send(s.ws,{type:'maestro_cmd',cmd:'pause'}); s.paused=true; count++; }
          else if(action==='resume'&&s.paused){ send(s.ws,{type:'maestro_cmd',cmd:'resume'}); s.paused=false; count++; }
          else if(action==='end'){ send(s.ws,{type:'maestro_cmd',cmd:'end'}); count++; }
        });
        L.panel(`Comando grupal "${action}"${grade?' grado:'+grade:' todos'} → ${count} jugadores`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,count}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Listar jugadores (panel maestro) ──
  if(req.method==='GET'&&url==='/api/players'){
    if(!requireAdmin(req,res)) return;
    const players=loadPlayers();
    const ranking=loadRanking();
    const identityMap=buildLegacyIdentityMap(players);
    res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
    res.end(JSON.stringify(players.map(p=>{
      const {avgPct}=calculatePlayerAverages(ranking,p.name);
      return {...withMedalLevel(p,ranking),accountPlayerId:resolveAccountPlayerId(p,identityMap),avgPct};
    })));
    return;
  }

  // ── Verificar si el alumno tiene contraseña configurada (sin revelar secreto) ──
  if(req.method==='GET'&&url.startsWith('/api/players/get-pin')){
    const _qs=new URL('http://x'+req.url).searchParams;
    const id=_qs.get('id')||'';
    if(!requireAdmin(req,res)) return;
    const players=loadPlayers();
    const player=findPlayerById(players,id);
    if(!player){ res.writeHead(404,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false})); return; }
    res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
    res.end(JSON.stringify({ok:true,configured:Boolean(player.passwordHash||player.pin)}));
    return;
  }

  // ── Exportar alumnos como CSV ──
  if(req.method==='GET'&&url==='/api/players/export'){
    if(!requireAdmin(req,res)) return;
    const players=loadPlayers();
    const ranking=loadRanking();
    const header='Nombre,Grado,Áureos,Experiencia,Nivel,Partidas,Puntaje Promedio,Precisión Promedio,Racha Actual,Logros\n';
    const rows=players.map(p=>{
      const {avgScore,avgPct}=calculatePlayerAverages(ranking,p.name);
      const experiencia=getPlayerExperience(p);
      const medalPoints=getCurrentMedalPoints(ranking,p.name);
      const medalLevel=getMedalLevel(medalPoints);
      return [
        `"${(p.name||'').replace(/"/g,'""')}"`,
        `"${(p.grade||'').replace(/"/g,'""')}"`,
        p.aureos||0, experiencia, String(medalLevel),
        p.gamesPlayed||0, avgScore, avgPct+'%',
        (p.dailyStreak||{}).current||0,
        (p.achievements||[]).length
      ].join(',');
    }).join('\n');
    res.writeHead(200,{'Content-Type':'text/csv;charset=utf-8','Content-Disposition':'attachment;filename="alumnos-math-attack.csv"'});
    res.end('ï»¿'+header+rows);
    return;
  }

  // ── Registrar jugador (maestro) ──
  if(req.method==='POST'&&url==='/api/players/register'){
    readBody(req, res, body=>{
      try{
        const input=parseJsonObject(body);
        const players=loadPlayers();
        const registration=preparePlayerRegistration(players,input);
        if(!registration.ok){
          res.writeHead([REGISTRATION_REQUIRED_ERROR,INVALID_PLAYER_NAME_ERROR].includes(registration.error)?400:200,{'Content-Type':'application/json'});
          res.end(JSON.stringify(registration)); return;
        }
        const {name}=input;
        const newPlayer=registration.player;
        players.push(newPlayer); savePlayers(players);
        L.game(`Jugador registrado: ${name}`);
        maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify({type:'students_updated',newUser:name})); });
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,player:{id:newPlayer.id,name:newPlayer.name,grade:newPlayer.grade||'',groupLabel:newPlayer.groupLabel||'',aureos:0,experiencia:0,inventory:{}}}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Login con PIN ──
  if(req.method==='POST'&&url==='/api/players/login'){
    readBody(req, res, async body=>{
      try{
        const input=parseJsonObject(body),name=input.name,password=input.password??input.pin;
        const submitted=String(password??'');
        if(typeof name!=='string'||[...name].length>64||[...submitted].length>64){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Credenciales incorrectas'}));return;}
        const attempt={account:name,ip:req.socket?.remoteAddress||'unknown'};
        const limit=loginRateLimiter?.check(attempt);
        if(limit&&!limit.allowed){const retryAfter=Math.max(1,Math.ceil(limit.retryAfterMs/1000));res.writeHead(429,{'Content-Type':'application/json','Retry-After':String(retryAfter)});res.end(JSON.stringify({ok:false,code:'LOGIN_RATE_LIMITED',error:'Demasiados intentos. Espera '+retryAfter+' segundos y vuelve a intentar.'}));return;}
        const players=loadPlayers();
        const player=await authenticatePlayerAsync(players,name,submitted);
        if(!player){loginRateLimiter?.recordFailure(attempt);res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:'Credenciales incorrectas'}));return;}
        loginRateLimiter?.recordSuccess(attempt);
        if(consumePasswordMigrationFlag(player))savePlayers(players);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,player:withMedalLevel(player,loadRanking())}));
      }catch(e){res.writeHead(400);res.end('{}');}
    }); return;
  }

  if(req.method==='POST'&&url==='/api/players/buy'){
    readBody(req, res, body=>{
      try{
        // Catálogo de precios en el servidor — el cliente nunca dicta el costo
        const POWER_COSTS={
          shield:30, magnifier:75, extratime:50, fifty:30, secondchance:30,
          streaksafe:25, doublepts:65, skip:45, blind:50, chaos:55,
          freeze:45, steal:70, mirror:75, hardq:25,
          drainlife:70, timethief:35, sabotage:55, fog:30, curse:30, inversion:85,
          bounce:55, doubleornothing:30, coinrob:45,
          aureosmagnet:15, streakbreak:25, aura:65, sticker:10,
          hint:20, antidote:20, mirrorchallenge:30,
        };
        const {id,powerId}=parseJsonObject(body);
        const cost=POWER_COSTS[powerId];
        if(!cost){ res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Poder no válido'})); return; }
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        ensurePlayerExperience(player);
        if((player.aureos||0)<cost){ res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Áureos insuficientes'})); return; }
        player.aureos-=cost;
        logAureosTx(player,-cost,'compra_poder:'+powerId);
        addPlayerInventoryItem(player,powerId);
        savePlayers(players);
        broadcastWalletUpdate?.(player);
        L.game(`${player.name} compró poder [${powerId}] por ${cost} Áureos`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,aureos:player.aureos,inventory:player.inventory}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Eliminar jugador (requiere contraseña de maestro) ──
  if(req.method==='DELETE'&&url.startsWith('/api/players/')){
    const pid=url.split('/').pop();
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body||'{}');
        if(!requireAdmin(req,res,parsed)) return;
        const players=loadPlayers();
        const idx=findPlayerIndexById(players,pid);
        if(idx===-1){ res.writeHead(404); res.end('{}'); return; }
        const name=players[idx].name;
        players.splice(idx,1); savePlayers(players);
        L.panel(`Maestro elimin\u00F3 al jugador: ${name}`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Ajuste de Áureos por maestro (valor exacto) ──
  if(req.method==='POST'&&url==='/api/players/admin-aureos'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {id,aureos}=parsed;
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        ensurePlayerExperience(player);
        const _prevAureos=player.aureos||0;
        player.aureos=Math.max(0,Math.round(Number(aureos))||0);
        logAureosTx(player,player.aureos-_prevAureos,'ajuste_maestro');
        savePlayers(players);
        L.panel(`Maestro ajustó Áureos de ${player.name} → ${player.aureos}`);
        const _as=gameSessions.listSessions().find(s=>s.name.toLowerCase()===player.name.toLowerCase());
        if(_as?.ws?.readyState===WebSocket.OPEN) _as.ws.send(JSON.stringify({type:'admin_update',aureos:player.aureos}));
        maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify({type:'students_updated'})); });
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,aureos:player.aureos}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Ajuste de cantidad de poder por maestro ──
  if(req.method==='POST'&&url==='/api/players/admin-power'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {id,powerId,qty}=parsed;
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        const n=setPlayerInventoryQuantity(player,powerId,qty);
        savePlayers(players);
        L.panel(`Maestro ajustó poder [${powerId}]×${n} de ${player.name}`);
        const _ps=gameSessions.listSessions().find(s=>s.name.toLowerCase()===player.name.toLowerCase());
        if(_ps?.ws?.readyState===WebSocket.OPEN) _ps.ws.send(JSON.stringify({type:'admin_update',inventory:player.inventory}));
        maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify({type:'students_updated'})); });
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,inventory:player.inventory}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Agregar Áureos directamente (bomb/survival) ──
  if(req.method==='POST'&&url==='/api/players/add-aureos'){
    readBody(req, res, body=>{
      try{
        const {id,amount}=parseJsonObject(body);
        if(!Number.isFinite(amount)||amount<=0){ res.writeHead(400); res.end('{}'); return; }
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        const {earnedAureos:gained,earnedExperience:gainedExperience}=calculateDirectGameReward(amount);
        const baseExperience=ensurePlayerExperience(player);
        player.aureos=(player.aureos||0)+gained;
        player.experiencia=baseExperience+gainedExperience;
        logAureosTx(player,gained,'bonus_juego');
        savePlayers(players);
        L.game(`${player.name} ganó ${gained} Áureos y ${gainedExperience} XP (bomb/survival)`);
        res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
        res.end(JSON.stringify({ok:true,aureos:player.aureos,experiencia:player.experiencia,experience:player.experiencia}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Uso de poder por el jugador durante la partida ──
  if(req.method==='POST'&&url==='/api/players/use-power'){
    readBody(req, res, body=>{
      try{
        const {id,powerId}=parseJsonObject(body);
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        const useResult=consumePlayerInventoryItem(player,powerId);
        if(!useResult.ok){
          // El inventario del servidor ya estaba en 0 (desincronizado con el cliente) —
          // avisar con ok:false para que el cliente revierta el efecto/uso local
          res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
          res.end(JSON.stringify({ok:false,error:'Sin inventario',inventory:player.inventory}));
          return;
        }
        savePlayers(players);
        L.game(`${player.name} usó poder [${powerId}]`);
        res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
        res.end(JSON.stringify({ok:true,inventory:player.inventory}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Cambiar PIN de alumno por maestro ──
  if(req.method==='POST'&&url==='/api/players/admin-pin'){
    readBody(req, res, async body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {id}=parsed,password=parsed.newPassword??parsed.pin??(req.headers['x-admin-password']?parsed.password:'');
        const normalizedPin=normalizeAdminPin(password);
        if(!normalizedPin.ok){ res.writeHead(400); res.end(JSON.stringify(normalizedPin)); return; }
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end(JSON.stringify({ok:false,error:'Jugador no encontrado'})); return; }
        const changed=!await verifyPlayerPasswordAsync(player,normalizedPin.pin);
        if(changed&&!pinChangeNotifications)return sendJson(res,503,{ok:false,error:'Avisos no disponibles; no se modifico la contrase\u00f1a.'});
        const previousHash=player.passwordHash,previousPin=player.pin;
        const hadHash=Object.prototype.hasOwnProperty.call(player,'passwordHash'),hadPin=Object.prototype.hasOwnProperty.call(player,'pin');
        let notification;
        try{
          if(changed)notification=pinChangeNotifications.record({studentId:player.id,studentName:player.name,source:'teacher'});
          await updatePlayerPinAsync(player,normalizedPin.pin);
          await savePlayers(players);
        }catch(error){
          if(hadHash)player.passwordHash=previousHash;else delete player.passwordHash;
          if(hadPin)player.pin=previousPin;else delete player.pin;
          try{if(notification)pinChangeNotifications.remove(notification.id);}catch(rollbackError){L.err('[TEACHER_PASSWORD] No se pudo retirar el aviso tras fallo de guardado:',rollbackError?.message||rollbackError);}
          try{await savePlayers(players);}catch(rollbackError){L.err('[TEACHER_PASSWORD] No se pudo persistir la restauracion:',rollbackError?.message||rollbackError);}
          L.err('[TEACHER_PASSWORD] No se confirmo el cambio:',error?.message||error);
          return sendJson(res,500,{ok:false,error:'No se pudo guardar la nueva contrase\u00f1a.'});
        }
        let accountPlayerId=player.id;try{accountPlayerId=getStudentAccountIdForPlayer(player)||player.id;}catch(_){}
        const revokedSessionIds=revokeStudentSessionsForAccount?.(accountPlayerId)||[];
        const revokedSet=new Set(revokedSessionIds);
        for(const client of wss.clients){
          if(revokedSet.has(client._studentAuthSessionId)||client._studentAccountPlayerId===accountPlayerId){try{client.close(4006,'student password reset');}catch(_){}}
        }
        L.panel(`Maestro cambió PIN de ${player.name}`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,revokedSessions:revokedSessionIds.length}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Cambiar grado escolar de alumno por maestro ──
  if(req.method==='POST'&&url==='/api/players/admin-grade'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {id,grade}=parsed;
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end(JSON.stringify({ok:false,error:'Jugador no encontrado'})); return; }
        updatePlayerGrade(player,grade);
        savePlayers(players);
        L.panel(`Maestro cambió grado de ${player.name} a "${player.grade||'sin grado'}"`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,grade:player.grade}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Cambiar grupo visible de alumno por maestro ──
  if(req.method==='POST'&&url==='/api/players/admin-group-label'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {id,groupLabel}=parsed;
        if(typeof groupLabel!=='string'||groupLabel.trim().length>40){ res.writeHead(400,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Grupo inválido'})); return; }
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end(JSON.stringify({ok:false,error:'Jugador no encontrado'})); return; }
        player.groupLabel=groupLabel.trim();
        savePlayers(players);
        L.panel(`Maestro cambió grupo de ${player.name} a "${player.groupLabel||'sin grupo'}"`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,groupLabel:player.groupLabel}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Historial de partidas de un alumno ──
  if(req.method==='GET'&&url.startsWith('/api/students/history')){
    if(!requireAdmin(req,res)) return;
    const name=new URL('http://x'+req.url).searchParams.get('name')||'';
    const history=buildStudentHistory(loadRanking(),name,10);
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(history)); return;
  }

  // ── Borrar transacciones de Áureos ──
  if(req.method==='POST'&&url==='/api/players/aureos-log/clear'){
    readBody(req,res,body=>{
      try{
        const parsed=parseJsonObject(body||'{}');
        if(!requireAdmin(req,res,parsed)) return;
        const {name,grade,date}=parsed;
        const nameLow=(name||'').toLowerCase().trim();
        const gradeVal=(grade||'').trim();
        const dateVal=(date||'').trim(); // 'YYYY-MM-DD'
        let log=loadAureosLog();
        const before=log.length;
        log=log.filter(t=>{
          const matchName=nameLow?t.name.toLowerCase()===nameLow:true;
          const matchGrade=gradeVal?t.grade===gradeVal:true;
          const matchDate=dateVal?new Date(t.ts).toLocaleDateString('sv')===dateVal:true;
          return !(matchName&&matchGrade&&matchDate);
        });
        saveAureosLog(log);
        const removed=before-log.length;
        L.panel(`Transacciones borradas: ${removed} entradas${nameLow?' ['+nameLow+']':''}${gradeVal?' ['+gradeVal+']':''}${dateVal?' ['+dateVal+']':''}`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,removed}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // Reset total: saldo en memoria, archivo de alumnos e historial.
  if(req.method==='POST'&&url==='/api/players/aureos-reset'){
    readBody(req,res,body=>{
      try{
        const parsed=parseJsonObject(body||'{}');
        if(!requireAdmin(req,res,parsed)) return;
        const players=loadPlayers();
        const affected=players.filter(p=>(Number(p.aureos)||0)!==0);
        const previousTotal=affected.reduce((sum,p)=>sum+(Number(p.aureos)||0),0);
        players.forEach(p=>{ p.aureos=0; });
        savePlayers(players);
        const previousLogCount=loadAureosLog().length;
        saveAureosLog([]);
        flushSync();
        players.forEach(p=>{
          const s=gameSessions.listSessions().find(item=>item.name.toLowerCase()===p.name.toLowerCase());
          if(s?.ws?.readyState===WebSocket.OPEN) s.ws.send(JSON.stringify({type:'admin_update',aureos:0}));
        });
        maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify({type:'students_updated'})); });
        L.panel(`Reset total de Aureos: ${players.length} alumnos, ${previousLogCount} transacciones`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,count:players.length,affected:affected.length,previousTotal,removedTransactions:previousLogCount}));
      }catch(e){ L.err(`No se pudo resetear Aureos: ${e.message}`); res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // ── Historial de transacciones de Áureos ──
  if(req.method==='GET'&&url.startsWith('/api/players/aureos-log')){
    if(!requireAdmin(req,res)) return;
    const qs=new URL('http://x'+req.url).searchParams;
    const name=(qs.get('name')||'').toLowerCase().trim();
    const grade=(qs.get('grade')||'').trim();
    const date=(qs.get('date')||'').trim(); // 'YYYY-MM-DD'
    let entries=loadAureosLog();
    if(name) entries=entries.filter(t=>t.name.toLowerCase()===name);
    else if(grade) entries=entries.filter(t=>t.grade===grade);
    if(date) entries=entries.filter(t=>new Date(t.ts).toLocaleDateString('sv')===date);
    // El log ya está en orden de inserción (cronológico asc); devolver últimas 500 en desc
    const slice=entries.slice(-500).reverse();
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(slice)); return;
  }

  // ── Áureos masivos a un grado o a todos ──
  if(req.method==='POST'&&url==='/api/players/bulk-aureos'){
    readBody(req, res, body=>{
      try{
        const parsed=parseJsonObject(body);
        if(!requireAdmin(req,res,parsed)) return;
        const {grade,amount}=parsed;
        const n=Math.max(1,Math.round(Number(amount))||1);
        const players=loadPlayers();
        const affected=players.filter(p=>!grade||p.grade===grade);
        affected.forEach(p=>{ ensurePlayerExperience(p); p.aureos=(p.aureos||0)+n; logAureosTx(p,n,'regalo_masivo'); });
        savePlayers(players);
        // Notificar jugadores activos
        affected.forEach(p=>{
          const s=gameSessions.listSessions().find(s=>s.name.toLowerCase()===p.name.toLowerCase());
          if(s?.ws?.readyState===WebSocket.OPEN) s.ws.send(JSON.stringify({type:'admin_update',aureos:p.aureos}));
        });
        maestroClients.forEach(mc=>{ if(mc.readyState===WebSocket.OPEN) mc.send(JSON.stringify({type:'students_updated'})); });
        L.panel(`Áureos masivos +${n} → ${affected.length} alumnos${grade?' ('+grade+')':''}`);
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({ok:true,count:affected.length}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  // El selector gratuito anterior se retiró; los temas ahora requieren la sesión HTTP y el catálogo autenticado.
  if(req.method==='POST'&&url==='/api/players/set-color'){
    return sendJson(res,410,{ok:false,error:'El selector antiguo fue retirado; administra tus temas desde Perfil → Sistema.'});
  }

  // ── Comprar cosmético (accesorio de avatar) con Áureos ──
  if(req.method==='POST'&&url==='/api/players/buy-cosmetic'){
    readBody(req, res, body=>{
      try{
        const COSMETIC_PRICES={
          animal_cat:45,animal_fox:55,animal_rabbit:45,animal_bear:65,animal_panda:75,
          animal_penguin:60,animal_unicorn:75,alien_type_moon:60,alien_type_heart:75,robot_type_rocket:60,robot_type_catbot:75,
          hair_long_bangs:60,hair_flame:75,hair_high_pony:60,hair_side_braid:75,
          alien_type_bluey:45,alien_type_purply:50,alien_type_crystal:55,alien_type_slime:50,alien_type_cosmic:60,alien_type_sunny:50,alien_type_nebula:65,alien_type_lava:60,alien_type_ice:55,
          robot_type_android:60,robot_type_droid:55,robot_type_mecha:75,robot_type_retro:60,robot_type_cyber:70,robot_type_sentinel:70,robot_type_stealth:65,robot_type_quantum:80,robot_type_worker:55,robot_type_hologram:80,
          mask:40,headband:60,catears:80,monocle:90,cap:100,horns:120,wizard:150,halo:180,crown:250,
          head_round:30,head_long:30,
          brow_straight:25,brow_arched:25,brow_thick:25,brow_worried:25,
          fur_cream:45,fur_chocolate:45,fur_gray:45,fur_golden:45,
          antenna_straight:50,antenna_central:50,antenna_triple:50,
          antenna_cyan:40,antenna_pink:40,antenna_gold:40,antenna_violet:40,
          shell_silver:50,shell_blue:50,shell_red:50,shell_gold:50,shell_violet:50,
          screen_cyan:40,screen_green:40,screen_pink:40,screen_amber:40,screen_violet:40,
          furpattern_blaze:55,furpattern_spots:55,furpattern_stripes:55,furpattern_freckles:55,furpattern_mask:55,
          alien_aqua:45,alien_blue:45,alien_violet:45,alien_coral:45,alien_amber:45,alien_lime:45,
          stars:40,wink:30,unamused:35,angry:45,hearts:60,spiral:80,
          surprised:25,cat:30,grin:35,whistle:25,grumpy:30,laugh:40,drool:55,cool:45,
          crying:40,sparkle:55,robot:75,heterochromia:110,
          bun:60,afro:70,undercut:80,braids:90,
          pixie:60,emo:65,quiff:70,mullet:75,odango:80,cornrows:85,dreadlocks:95,liberty:100,
          pointed:55,earrings:45,pinky:35,
          hoop:50,bear:60,fox:65,dragon:85,
          freckles:35,clown:40,piggy:45,witch:50,
          green:50,orange:50,cyan:60,silver:70,
          anose_heart:40,anose_pink:45,anose_triangle:50,anose_shiny:55,adet_blush:40,adet_fangs:45,adet_buckteeth:50,adet_lashes:55,collar_bell:40,collar_scarf:45,collar_bow:50,collar_medal:55,collar_flower:60,amark_stripes:40,amark_stars:45,amark_thirdeye:50,amark_swirl:55,crest_fins:40,crest_spikes:45,crest_frill:50,crest_ring:55,rant_dish:40,rant_propeller:45,rant_bolt:50,rant_twin:55,rside_headphones:40,rside_lights:45,rside_wings:50,rside_gears:55,rside_arms:60,sticker_bolt:40,sticker_heart:45,sticker_number:50,sticker_gear:55,fur_white:45,fur_black:45,fur_orange:45,fur_pink:45,fur_blue:45,alien_red:45,alien_silver:45,alien_galaxy:45,
        };
        const {id,item}=parseJsonObject(body);
        const cost=COSMETIC_PRICES[item];
        if(!cost){ res.writeHead(200,{'Content-Type':'application/json'}); res.end(JSON.stringify({ok:false,error:'Accesorio no válido'})); return; }
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        ensurePlayerExperience(player);
        const cosmetics=ensurePlayerCosmetics(player);
        if(cosmetics[item]){ res.writeHead(200); res.end(JSON.stringify({ok:false,error:'Ya desbloqueado'})); return; }
        if((player.aureos||0)<cost){ res.writeHead(200); res.end(JSON.stringify({ok:false,error:'Áureos insuficientes'})); return; }
        player.aureos-=cost;
        logAureosTx(player,-cost,'compra_cosmetico:'+item);
        unlockPlayerCosmetic(player,item);
        savePlayers(players);
        broadcastWalletUpdate?.(player);
        res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
        res.end(JSON.stringify({ok:true,aureos:player.aureos,item}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }

  if(req.method==='POST'&&url==='/api/players/set-avatar'){
    readBody(req, res, body=>{
      try{
        const {id,avatar}=parseJsonObject(body);
        const players=loadPlayers();
        const player=findPlayerById(players,id);
        if(!player){ res.writeHead(404); res.end('{}'); return; }
        const speciesUnlocks={
          animal:{field:'animal',ids:{cat:'animal_cat',fox:'animal_fox',rabbit:'animal_rabbit',bear:'animal_bear',panda:'animal_panda',penguin:'animal_penguin',unicorn:'animal_unicorn'}},
          extraterrestrial:{field:'extraterrestrial',ids:{bluey:'alien_type_bluey',purply:'alien_type_purply',crystal:'alien_type_crystal',slime:'alien_type_slime',cosmic:'alien_type_cosmic',sunny:'alien_type_sunny',nebula:'alien_type_nebula',lava:'alien_type_lava',ice:'alien_type_ice',moon:'alien_type_moon',heart:'alien_type_heart'}},
          robot:{field:'robot',ids:{android:'robot_type_android',droid:'robot_type_droid',mecha:'robot_type_mecha',retro:'robot_type_retro',cyber:'robot_type_cyber',sentinel:'robot_type_sentinel',stealth:'robot_type_stealth',quantum:'robot_type_quantum',worker:'robot_type_worker',hologram:'robot_type_hologram',rocket:'robot_type_rocket',catbot:'robot_type_catbot'}}
        };
        const speciesConfig=speciesUnlocks[avatar?.style];
        const speciesId=speciesConfig?avatar?.[speciesConfig.field]:null;
        const speciesUnlockId=speciesConfig?.ids[speciesId];
        const previouslyEquippedSpecies=!!speciesConfig&&player.avatar?.style===avatar?.style&&player.avatar?.[speciesConfig.field]===speciesId;
        if(speciesUnlockId&&!player.cosmetics?.[speciesUnlockId]&&!previouslyEquippedSpecies){
          res.writeHead(403,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
          res.end(JSON.stringify({ok:false,error:'Debes comprar esta especie antes de guardarla'}));
          return;
        }
        updatePlayerAvatar(player,avatar);
        savePlayers(players);
        res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
        res.end(JSON.stringify({ok:true}));
      }catch(e){ res.writeHead(400); res.end('{}'); }
    }); return;
  }


    return false;
  }

  return { handle, matches };
}

module.exports = { createHttpAdminRoutes };
