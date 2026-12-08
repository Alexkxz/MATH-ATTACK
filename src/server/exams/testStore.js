'use strict';
const fs=require('fs'),path=require('path');
const { createRoot }=require('./testModel');
const { migrate }=require('./testMigration');
const { validateTest,validateAttempt,validateCheckpoint }=require('./testValidation');
function validateRoot(root){
  if(!root||root.schemaVersion!==1||!Array.isArray(root.tests)||!Array.isArray(root.assignments)||!Array.isArray(root.attempts)||!Array.isArray(root.checkpoints)||!Array.isArray(root.results)||!Array.isArray(root.events))throw new Error('almacén de pruebas inválido');
  root.tests.forEach(validateTest);root.attempts.forEach(validateAttempt);root.checkpoints.forEach(validateCheckpoint);return true;
}
// Estados en los que un intento todavía acepta avance; los cerrados nunca se reemplazan desde la bitácora.
const OPEN_ATTEMPT=['pending','started','in_progress','paused','disconnected','reconnected','reopened'];
const LOCKED=['EBUSY','EPERM','EACCES'];
const pause=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
// Antivirus u OneDrive bloquean archivos por instantes en Windows: se reintenta antes de rendirse.
function retryLocked(action){for(let i=0;;i++){try{return action();}catch(e){if(!LOCKED.includes(e.code)||i>=4)throw e;pause(40*(i+1));}}}
// pruebas.json es grande: el avance en vivo se anota primero en una bitácora (rápida y forzada a disco)
// y el archivo completo se reescribe como máximo una vez cada `groupWriteMs`.
function createTestStore({baseDir,fileName='pruebas.json',logger=console,forceCopyFallback=false,groupWriteMs=2000}={}){
  if(!baseDir)throw new Error('baseDir obligatorio');const file=path.join(baseDir,fileName),journal=`${file}.journal`;
  let cachedRoot=null,timer=null,sequence=0,failedTemp=null,blocked=null,keepJournal=false;
  const report=e=>logger?.error?.('testStore:',e.message||e);
  function tmp(){return `${file}.${process.pid}.${Date.now()}.${++sequence}.tmp`;}
  const read=target=>retryLocked(()=>fs.readFileSync(target,'utf8'));
  function parseRoot(text){const raw=JSON.parse(text),data=migrate(raw);validateRoot(data);return {raw,data};}
  // Temporales completos y válidos, del más reciente al más antiguo.
  function validTemps(since=0){
    return fs.readdirSync(baseDir).filter(name=>name.startsWith(path.basename(file)+'.')&&name.endsWith('.tmp'))
      .map(name=>path.join(baseDir,name)).map(target=>({target,time:fs.statSync(target).mtimeMs})).filter(item=>item.time>=since)
      .sort((a,b)=>b.time-a.time).filter(item=>{try{parseRoot(fs.readFileSync(item.target,'utf8'));return true;}catch(_){return false;}});
  }
  // Recupera un pruebas.json ausente, o cortado a medias, desde el temporal de esa escritura.
  function recover(){
    if(!fs.existsSync(file)){const [best]=validTemps();if(best)fs.renameSync(best.target,file);return;}
    const text=read(file);
    try{JSON.parse(text);return;}catch(_){/* cortado o dañado */}
    const [best]=validTemps(fs.statSync(file).mtimeMs-60000);
    if(!best)return;
    fs.copyFileSync(file,`${file}.danado-${Date.now()}`);fs.copyFileSync(best.target,file);
    report('pruebas.json estaba dañado y se recuperó del último temporal; se conservó una copia del dañado');
  }
  // Escribe y obliga al sistema a pasar los datos al disco (resiste un corte de luz). Devuelve si lo logró.
  function writeDurable(target,text,flag){const fd=retryLocked(()=>fs.openSync(target,flag));try{fs.writeFileSync(fd,text,'utf8');try{fs.fsyncSync(fd);return true;}catch(e){report(e);return false;}}finally{fs.closeSync(fd);}}
  function syncFile(target){try{const fd=fs.openSync(target,'r+');try{fs.fsyncSync(fd);return true;}finally{fs.closeSync(fd);}}catch(e){report(e);return false;}}
  function replayJournal(data){
    if(!fs.existsSync(journal))return 0;
    let applied=0;
    // Un corte de luz puede dejar ceros al final: se descartan sin perder la línea anterior.
    for(const line of read(journal).replace(/\0/g,'').split('\n')){
      if(!line.trim())continue;
      try{
        const next=JSON.parse(line).attempt,index=data.attempts.findIndex(a=>a.attemptId===next.attemptId),current=data.attempts[index];
        if(!current||current.finishedAt||!OPEN_ATTEMPT.includes(current.status))continue;
        if(next.revision<current.revision||(next.revision===current.revision&&String(next.updatedAt)<String(current.updatedAt)))continue;
        validateAttempt(next);data.attempts[index]=next;applied++;
      }catch(e){report(`línea de bitácora ignorada (${e.message})`);} // una línea cortada no invalida las demás
    }
    return applied;
  }
  function initialize(){
    const existed=fs.existsSync(file);blocked=null;keepJournal=false;
    try{
      recover();
      if(!fs.existsSync(file)){keepJournal=fs.existsSync(journal);return {status:'new',data:createRoot(),persisted:false};}
      const {raw,data}=parseRoot(read(file));
      let replayed=0;try{replayed=replayJournal(data);}catch(e){keepJournal=true;report(`bitácora sin leer, se conserva (${e.message})`);}
      return {status:raw.schemaVersion===data.schemaVersion?'loaded':'migrated',data,persisted:true,recovered:!existed,replayed};
    }catch(e){
      // Si no se pudo leer, guardar encima borraría las pruebas: se rechaza hasta reiniciar con el archivo sano.
      blocked=e.message;report(e);return {status:'invalid',data:createRoot(),persisted:false,error:e.message};
    }
  }
  function load(){if(!cachedRoot){const started=initialize();cachedRoot=started.data;if(started.replayed)schedule();}return cachedRoot;}
  function writeSync(data){
    if(blocked)throw new Error(`pruebas.json no se pudo leer al arrancar y no se sobrescribe (${blocked})`);
    validateRoot(data);
    const temp=tmp();
    // Nunca se acumula más de un temporal fallido.
    if(failedTemp){fs.rmSync(failedTemp,{force:true});failedTemp=null;}
    try{
      let synced=writeDurable(temp,JSON.stringify(data),'w');
      try{if(forceCopyFallback)throw new Error('fallback forzado');retryLocked(()=>fs.renameSync(temp,file));}
      catch(e){retryLocked(()=>fs.copyFileSync(temp,file));synced=syncFile(file)&&synced;fs.unlinkSync(temp);}
      return synced;
    }catch(e){failedTemp=temp;throw e;} // se conserva: puede ser la única copia completa
  }
  // El archivo completo ya contiene todo lo anotado, así que la bitácora se vacía.
  function clearJournal(){if(keepJournal)return;try{fs.rmSync(journal,{force:true});}catch(e){try{fs.truncateSync(journal,0);}catch(_){report(e);}}}
  function writeNow(){const synced=writeSync(cachedRoot);clearTimeout(timer);timer=null;if(synced)clearJournal();}
  function schedule(){if(timer)return;timer=setTimeout(()=>{timer=null;try{writeNow();}catch(e){report(e);schedule();}},groupWriteMs);}
  function save(data){validateRoot(data);cachedRoot=data;writeNow();}
  // Para el avance frecuente de un intento que ya existe en el archivo.
  function saveAttempt(attempt){
    validateAttempt(attempt);load();
    if(blocked)writeNow(); // lanza el error explicativo
    // Los saltos de línea aíslan la anotación de una línea anterior que haya quedado cortada.
    try{writeDurable(journal,'\n'+JSON.stringify({attempt})+'\n','a');}catch(e){report(e);writeNow();return;}
    schedule();
  }
  function flushSync(){if(timer)writeNow();}
  return {file,journal,initialize,load,save,saveAttempt,flushSync,validateRoot};
}
module.exports={createTestStore,validateRoot};
