'use strict';
const crypto=require('crypto');
const {STUDENT_SESSION_TTL_MS}=require('./studentAuthContract');
const {readRuntimeState,writeRuntimeState}=require('../runtimeState');
const REVOKED_RETENTION_MS=60*1000;
const hash=value=>crypto.createHash('sha256').update(value).digest();
const opaqueToken=()=>crypto.randomBytes(32).toString('base64url');
function createStudentHttpSessionStore({ttlMs=STUDENT_SESSION_TTL_MS,maxSessionsPerStudent=1,now=()=>Date.now(),file=null,logger=null}={}){
  const sessions=new Map();
  const tokenIndex=new Map();
  const sessionKeys=new Map();
  function tokenKey(token){return crypto.createHash('sha256').update(token).digest('hex');}
  // Con `file` las sesiones sobreviven al reinicio. Solo se guarda el hash del token, nunca el token.
  const stored=readRuntimeState(file,logger);
  for(const row of Array.isArray(stored)?stored:[]){
    if(!row?.sessionId||!row.accountPlayerId||!/^[0-9a-f]{64}$/.test(row.tokenHash||'')||!(row.expiresAt>now()))continue;
    sessions.set(row.sessionId,{...row,tokenHash:Buffer.from(row.tokenHash,'hex'),connectionId:null,revokedAt:null});
    tokenIndex.set(row.tokenHash,row.sessionId);sessionKeys.set(row.sessionId,row.tokenHash);
  }
  function persist(){if(file)writeRuntimeState(file,[...sessions.values()].filter(s=>!s.revokedAt&&s.expiresAt>now()).map(s=>({sessionId:s.sessionId,accountPlayerId:s.accountPlayerId,tokenHash:s.tokenHash.toString('hex'),createdAt:s.createdAt,expiresAt:s.expiresAt,revision:s.revision})),logger);}
  function createStudentSession(accountPlayerId,{connectionId=null}={}){
    if(typeof accountPlayerId!=='string'||!accountPlayerId)throw Error('accountPlayerId obligatorio');
    cleanupExpiredStudentSessions();
    const active=[...sessions.values()].filter(s=>s.accountPlayerId===accountPlayerId&&!s.revokedAt&&s.expiresAt>now());
    const revokedSessionIds=[];
    while(active.length>=maxSessionsPerStudent){const oldest=active.shift();if(revokeStudentSessionById(oldest.sessionId))revokedSessionIds.push(oldest.sessionId);}
    const token=opaqueToken(),sessionId=crypto.randomUUID(),createdAt=now();
    const session={sessionId,accountPlayerId,tokenHash:hash(token),createdAt,expiresAt:createdAt+ttlMs,connectionId,revision:1,revokedAt:null};
    sessions.set(sessionId,session);tokenIndex.set(tokenKey(token),sessionId);sessionKeys.set(sessionId,tokenKey(token));persist();
    return {token,session:{sessionId,accountPlayerId,createdAt,expiresAt:session.expiresAt,connectionId,revision:1},revokedSessionIds};
  }
  function lookup(token){if(typeof token!=='string'||token.length<20)return null;const id=tokenIndex.get(tokenKey(token));const s=id&&sessions.get(id);if(!s)return null;const candidate=hash(token);if(candidate.length!==s.tokenHash.length||!crypto.timingSafeEqual(candidate,s.tokenHash))return null;return s;}
  function validateStudentSession(token,{connectionId=null}={}){if(sessions.size>0&&Math.random()<0.01)cleanupExpiredStudentSessions();const s=lookup(token);if(!s)return {ok:false,code:'STUDENT_AUTH_REQUIRED'};if(s.revokedAt)return {ok:false,code:'STUDENT_SESSION_REVOKED'};if(s.expiresAt<=now())return {ok:false,code:'STUDENT_SESSION_EXPIRED'};if(connectionId&&s.connectionId&&s.connectionId!==connectionId)return {ok:false,code:'STUDENT_CONNECTION_UNBOUND'};return {ok:true,session:{sessionId:s.sessionId,accountPlayerId:s.accountPlayerId,createdAt:s.createdAt,expiresAt:s.expiresAt,connectionId:s.connectionId,revision:s.revision}};}
  function revokeStudentSessionById(sessionId){const s=sessions.get(sessionId);if(!s||s.revokedAt)return false;s.revokedAt=now();s.revision++;persist();return true;}
  function revokeStudentSession(token){const s=lookup(token);return s?revokeStudentSessionById(s.sessionId):false;}
  function revokeStudentSessionsForAccount(accountPlayerId){
    if(typeof accountPlayerId!=='string'||!accountPlayerId)return [];
    const revoked=[];
    for(const session of sessions.values()){
      if(session.accountPlayerId===accountPlayerId&&!session.revokedAt&&revokeStudentSessionById(session.sessionId))revoked.push(session.sessionId);
    }
    return revoked;
  }
  function getStudentSession(token){const s=lookup(token);return s?{sessionId:s.sessionId,accountPlayerId:s.accountPlayerId,expiresAt:s.expiresAt,revokedAt:s.revokedAt}:null;}
  function rotateStudentSession(token){const result=validateStudentSession(token);if(!result.ok)return result;const current=lookup(token);const nextToken=opaqueToken();tokenIndex.delete(tokenKey(token));current.tokenHash=hash(nextToken);current.createdAt=now();current.expiresAt=current.createdAt+ttlMs;current.revision++;{const nk=tokenKey(nextToken);tokenIndex.set(nk,current.sessionId);sessionKeys.set(current.sessionId,nk);}persist();return {ok:true,token:nextToken,session:{sessionId:current.sessionId,accountPlayerId:current.accountPlayerId,createdAt:current.createdAt,expiresAt:current.expiresAt,connectionId:current.connectionId,revision:current.revision}};}
  function cleanupExpiredStudentSessions(){let removed=0;for(const [id,s] of sessions){if(s.expiresAt<=now()||(s.revokedAt&&now()-s.revokedAt>=REVOKED_RETENTION_MS)){sessions.delete(id);{const k=sessionKeys.get(id);if(k){tokenIndex.delete(k);sessionKeys.delete(id);}}removed++;}}return removed;}
  function bindStudentConnection(token,connectionId){if(typeof connectionId!=='string'||!connectionId)return {ok:false,code:'INVALID_CONNECTION'};const result=validateStudentSession(token);if(!result.ok)return result;const s=lookup(token);s.connectionId=connectionId;s.revision++;return validateStudentSession(token);}
  function unbindStudentConnection(token,connectionId){const result=validateStudentSession(token);if(!result.ok)return result;const s=lookup(token);if(connectionId&&s.connectionId!==connectionId)return {ok:false,code:'STUDENT_CONNECTION_UNBOUND'};s.connectionId=null;s.revision++;return {ok:true};}
  const sweeper=setInterval(cleanupExpiredStudentSessions,60*1000);if(sweeper.unref)sweeper.unref();
  return {createStudentSession,validateStudentSession,getStudentSession,revokeStudentSession,revokeStudentSessionsForAccount,rotateStudentSession,cleanupExpiredStudentSessions,bindStudentConnection,unbindStudentConnection};
}
module.exports={createStudentHttpSessionStore};
