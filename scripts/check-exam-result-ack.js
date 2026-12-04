'use strict';
const assert=require('node:assert/strict');
const {createSessionStore}=require('../src/server/sessionStore');
const {createSaveResultMessages}=require('../src/server/ws/saveResultMessages');
const {createResultIdempotency}=require('../src/server/ws/resultIdempotency');
const accountPlayerId='11111111-1111-4111-8111-111111111111';
const testId='22222222-2222-4222-8222-222222222222';
const players=[{id:accountPlayerId,accountPlayerId,name:'Estudiante Ficticio',grade:'4',aureos:0,experiencia:0}];
const sessions=createSessionStore(),sent=[];
const idempotency=createResultIdempotency();
const ws={readyState:1,_uid:'session-test',_studentAccountPlayerId:accountPlayerId,playerName:players[0].name};
sessions.createSession(ws._uid,{name:players[0].name,ws});
const handler=createSaveResultMessages({
 wsContext:{gameSessions:sessions,examFinished:new Map(),getExamMode:()=>null,getExamModes:()=>[],identity:{getSessionId:socket=>socket._uid},persistence:{loadRanking:()=>[],saveRanking:()=>{},loadPlayers:()=>players,savePlayers:()=>{}}},
 multiplayerRewards:{_mpEarnedByGame:new Map()},
 buildCompletedResultRecord:(message,options)=>({...message,...options}),upsertCompletedResult:items=>items,
 calculateGameRewards:()=>({earnedAureos:0,earnedExperience:0,varietyMult:1}),ensurePlayerExperience:player=>player.experiencia||0,
 logAureosTx:()=>{},calculateDailyStreak:()=>({dailyStreak:{current:0}}),checkNewAchievements:()=>[],ACHIEVEMENTS_DEF:[],
 send:(socket,payload)=>sent.push(payload),L:{rank:()=>{}},resultIdempotency:idempotency,
 testService:{recordLiveExamResult:()=>({attempt:{status:'finished',attemptId:'attempt-ficticio'},result:{resultId:'33333333-3333-4333-8333-333333333333',score:10,correct:1,total:1}}),get:()=>({configuration:{publicationPolicy:'review'}})}
});
handler.handleSaveResult(ws,{type:'save_result',id:'exam-result-ficticio',name:players[0].name,isExam:true,examTestId:testId,examStartedAt:Date.now(),score:10,correct:1,total:1});
handler.handleSaveResult(ws,{type:'save_result',id:'exam-result-ficticio',name:players[0].name,isExam:true,examTestId:testId,examStartedAt:Date.now(),score:10,correct:1,total:1});
assert.equal(sent.filter(message=>message.type==='exam_result_saved'&&message.id==='exam-result-ficticio'&&message.testId===testId).length,2,'también confirma un reenvío idempotente cuando la primera confirmación se perdió.');
console.log('OK: el WebSocket confirma el resultado guardado y su reenvío idempotente.');
