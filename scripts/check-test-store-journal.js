'use strict';
// Almacén de pruebas: guardado agrupado + bitácora. Usa solo carpetas temporales.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),{spawnSync}=require('child_process');
const {createTestStore}=require('../src/server/exams/testStore');
const {createAttempt,createRoot}=require('../src/server/exams/testModel');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ma-journal-'));
const quiet={error(){}};
const open=(extra={})=>createTestStore({baseDir:dir,logger:quiet,...extra});
const onDisk=()=>JSON.parse(fs.readFileSync(path.join(dir,'pruebas.json'),'utf8'));
const journal=path.join(dir,'pruebas.json.journal');
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const root=createRoot();
  root.attempts.push(createAttempt({testId:uuid(1),accountPlayerId:uuid(2),status:'in_progress',progress:{answers:[]}}));
  open().save(root);
  assert(!fs.readFileSync(path.join(dir,'pruebas.json'),'utf8').includes('\n  '),'el archivo se guarda compacto');

  const answer=(store,n)=>{const a=store.load().attempts[0];a.progress={...a.progress,answers:[...a.progress.answers,n]};a.revision++;a.updatedAt=new Date().toISOString();store.saveAttempt(a);};

  // Agrupado: no reescribe al momento, sí después del intervalo
  const grouped=open({groupWriteMs:100});answer(grouped,1);answer(grouped,2);
  assert.deepStrictEqual(onDisk().attempts[0].progress.answers,[],'aún no se reescribe');
  assert(fs.existsSync(journal),'la respuesta queda en la bitácora');
  await wait(400);
  assert.deepStrictEqual(onDisk().attempts[0].progress.answers,[1,2]);
  assert(!fs.existsSync(journal),'bitácora vaciada tras guardar');

  // flushSync escribe lo pendiente
  const flushed=open({groupWriteMs:60000});answer(flushed,3);flushed.flushSync();
  assert.deepStrictEqual(onDisk().attempts[0].progress.answers,[1,2,3]);

  // Apagado brusco: proceso aparte que muere sin guardar el archivo completo
  const child=`const {createTestStore}=require(${JSON.stringify(require.resolve('../src/server/exams/testStore'))});
    const s=createTestStore({baseDir:process.argv[1],groupWriteMs:60000});
    for(const n of [4,5]){const a=s.load().attempts[0];a.progress={...a.progress,answers:[...a.progress.answers,n]};a.revision++;a.updatedAt=new Date().toISOString();s.saveAttempt(a);}
    process.kill(process.pid,'SIGKILL');`;
  spawnSync(process.execPath,['-e',child,dir]);
  assert.deepStrictEqual(onDisk().attempts[0].progress.answers,[1,2,3],'el proceso murió antes de reescribir');
  fs.appendFileSync(journal,'\n{"attempt":{"attemptId"'); // línea cortada a medias
  const recovered=open({groupWriteMs:60000});
  assert.deepStrictEqual(recovered.load().attempts[0].progress.answers,[1,2,3,4,5],'se recupera lo anotado');
  answer(recovered,6);
  assert.deepStrictEqual(open({groupWriteMs:60000}).load().attempts[0].progress.answers,[1,2,3,4,5,6],'anotar tras una línea cortada funciona');
  recovered.flushSync();

  // Una bitácora vieja nunca reabre un intento entregado
  const old=JSON.parse(JSON.stringify(onDisk().attempts[0]));
  const closing=open();const done=closing.load();done.attempts[0].status='finished';done.attempts[0].finishedAt=new Date().toISOString();closing.save(done);
  fs.writeFileSync(journal,'\n'+JSON.stringify({attempt:{...old,revision:old.revision+10,updatedAt:'2999-01-01T00:00:00.000Z'}}));
  assert.strictEqual(open().load().attempts[0].status,'finished');

  // Archivo cortado a medias con el temporal completo al lado: se recupera
  fs.rmSync(journal,{force:true});
  const file=path.join(dir,"pruebas.json"),good=fs.readFileSync(file,"utf8");
  fs.writeFileSync(file+".999.1.1.tmp",good);fs.writeFileSync(file,good.slice(0,good.length>>1));
  assert.strictEqual(open().load().attempts.length,1,"se recupera del temporal");
  assert(fs.readdirSync(dir).some(n=>n.includes(".danado-")),"se conserva el dañado");
  // Archivo ilegible sin temporal: nunca se sobrescribe
  fs.readdirSync(dir).filter(n=>n.endsWith(".tmp")).forEach(n=>fs.rmSync(path.join(dir,n)));
  fs.writeFileSync(file,"{roto");
  const bad=open();bad.load();
  assert.throws(()=>bad.save(createRoot()),/no se sobrescribe/);
  assert.strictEqual(fs.readFileSync(file,"utf8"),"{roto");
  // Ceros pegados al final de la bitácora no hacen perder la última anotación
  fs.writeFileSync(file,good);
  const zero=JSON.parse(good).attempts[0];zero.status="in_progress";zero.finishedAt=null;
  const base=JSON.parse(good);base.attempts[0]=zero;fs.writeFileSync(file,JSON.stringify(base));
  fs.writeFileSync(journal,"\n"+JSON.stringify({attempt:{...zero,revision:zero.revision+1,progress:{answers:[99]}}})+"\0\0\0");
  assert.deepStrictEqual(open({groupWriteMs:60000}).load().attempts[0].progress.answers,[99]);
  fs.rmSync(dir,{recursive:true,force:true});
  console.log('OK: bitácora y guardado agrupado');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
