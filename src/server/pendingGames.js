'use strict';
// Partidas de práctica sin terminar: una por alumno, para continuarlas o eliminarlas desde cualquier equipo.
const fs=require('fs');
const path=require('path');

const MAX_PENDING_BYTES=600_000;
// Si no se continúa en 5 días, la partida pendiente se elimina.
const PENDING_TTL_MS=5*24*60*60*1000;

function createPendingGames({file,logger=null,now=()=>Date.now()}){
  let cache=null;
  function load(){
    if(cache) return cache;
    try{
      const parsed=JSON.parse(fs.readFileSync(file,'utf8'));
      cache=parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};
    }catch(error){
      if(error.code!=='ENOENT') logger?.err?.(`No se pudieron leer las partidas pendientes: ${error.message}`);
      cache={};
    }
    return cache;
  }
  function purgeExpired(){
    const limit=now()-PENDING_TTL_MS;
    const expired=Object.keys(load()).filter(id=>!(cache[id]?.savedAt>limit));
    if(!expired.length) return;
    expired.forEach(id=>delete cache[id]);
    persist();
  }
  function persist(){
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(`${file}.tmp`,JSON.stringify(cache));
    fs.renameSync(`${file}.tmp`,file);
  }
  purgeExpired(); // al arrancar el servidor
  return Object.freeze({
    get(accountPlayerId){ purgeExpired(); return load()[accountPlayerId]||null; },
    save(accountPlayerId,game){
      if(!game||typeof game!=='object'||!game.config||!game.state||!Array.isArray(game.state.questions)||!game.state.questions.length) return false;
      if(Buffer.byteLength(JSON.stringify(game))>MAX_PENDING_BYTES) return false;
      purgeExpired();
      cache[accountPlayerId]={...game,savedAt:now()};
      persist();
      return true;
    },
    remove(accountPlayerId){
      if(!load()[accountPlayerId]) return false;
      delete cache[accountPlayerId];
      persist();
      return true;
    },
  });
}

module.exports={createPendingGames};
