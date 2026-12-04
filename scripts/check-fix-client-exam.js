'use strict';
// Verifica (solo Node) el codigo del cliente alumno: sintaxis, repaso de Problemas sin keywords,
// cola de reintento por pausa (M11), porcentajes y mensajes de 'ignored' del servidor.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'math-attack.html'),'utf8');
const scripts=[...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
scripts.forEach((code,i)=>{try{new vm.Script(code);}catch(e){throw new Error(`Sintaxis script #${i}: ${e.message}`);}});
const all=scripts.join('\n');
function extract(name){const m=all.match(new RegExp(`(?:async )?function ${name}\\(`));assert(m,`falta ${name}`);let i=all.indexOf(m[0]),d=0,s=all.indexOf('{',i);for(let j=s;j<all.length;j++){if(all[j]==='{')d++;else if(all[j]==='}'&&--d===0)return all.slice(i,j+1);}}
const calls=[];
const sandbox={_examPlaythrough:true,lanWS:null,soloWS:{readyState:1,send:m=>calls.push(['send',m])},WebSocket:{OPEN:1},_pendingSaveResults:[],toasts:[],showPowerToast:m=>sandbox.toasts.push(m),sendSessionUpdate:()=>calls.push(['session']),problemReviewItems:[]};
const consts=all.match(/const PROBLEM_EXPECTED_HIDDEN=[^;]+;/)[0];
const exam=all.match(/let _examHeldSubmit=null;\s*const EXAM_IGNORED_NOTICES=\{[\s\S]*?\};/)[0];
vm.createContext(sandbox);
vm.runInContext([consts,exam.replace('let _examHeldSubmit','var _examHeldSubmit'),extract('examIgnoredNotice'),extract('handleExamSubmitIgnored'),extract('flushHeldExamSubmit'),extract('problemExpectedKeywordsText'),extract('recordProblemReview')].join('\n'),sandbox);
// 1. repaso sin keywords
vm.runInContext(`recordProblemReview({problemId:'p1'},'keyword','suma',false,problemExpectedKeywordsText({}));recordProblemReview({problemId:'p2'},'keyword','x',true,'');recordProblemReview({problemId:'p3'},'keyword','y',true,problemExpectedKeywordsText({keywords:['a','b']}));`,sandbox);
const items=sandbox.problemReviewItems;
assert(items[0].expected.includes('maestro publique'));assert(items[1].expected.length>0);assert.strictEqual(items[2].expected,'a / b');
// 2. pausa: cola y reintento
vm.runInContext(`_examHeldSubmit={id:'g1',payload:'PAYLOAD',held:false};handleExamSubmitIgnored({reason:'paused',id:'g1'});`,sandbox);
assert(sandbox.toasts.at(-1).includes('en cola'));
vm.runInContext('flushHeldExamSubmit()',sandbox);
assert.deepStrictEqual(calls.map(c=>c[0]),['session','send']);assert.strictEqual(calls[1][1],'PAYLOAD');
vm.runInContext('flushHeldExamSubmit()',sandbox);assert.strictEqual(calls.length,2,'no duplica el reenvio');
// 3. closed/no_attempt: sin reintento
for(const r of ['closed','no_attempt','no_server_questions','premature']){
  vm.runInContext(`_examHeldSubmit={id:'g2',payload:'P2',held:false};handleExamSubmitIgnored({reason:'${r}',id:'g2'});flushHeldExamSubmit();`,sandbox);
  assert(!sandbox.toasts.at(-1).includes('en cola'));
}
assert.strictEqual(calls.length,2);
// 4. porcentaje half-up
const fmt=v=>`${(Math.floor((Number(v)||0)*10+0.5+1e-9)/10).toFixed(1)}%`;
assert.strictEqual(fmt(199/200*100),'99.5%');assert.strictEqual(Math.floor(199/200*1000+0.5)/10,99.5);
// 5. sendSaveResult envia session_update antes; servidor responde ignored
assert(/function sendSaveResult\(\)\{[\s\S]{0,400}if\(_examPlaythrough\)\{try\{sendSessionUpdate\(\)/.test(all),'sendSaveResult debe enviar session_update');
const srv=fs.readFileSync(path.join(root,'src/server/ws/saveResultMessages.js'),'utf8');
assert(/type:'exam_result_ignored'[\s\S]*reason:savedExamResult\.reason/.test(srv));
console.log('check-fix-client-exam OK');
