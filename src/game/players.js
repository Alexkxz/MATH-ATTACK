'use strict';

const { randomUUID, pbkdf2, pbkdf2Sync, randomBytes, timingSafeEqual } = require('crypto');
const { promisify } = require('util');
const pbkdf2Async = promisify(pbkdf2);

const { getPlayerExperience, getPlayerLevel } = require('./playerLevels');
const { getThemeState } = require('./themeService');

const REGISTRATION_REQUIRED_ERROR = 'Nombre y contraseña requeridos';
const INVALID_PLAYER_NAME_ERROR = 'El nombre debe tener hasta 32 caracteres y no incluir <, > ni comillas';
const PLAYER_EXISTS_ERROR = 'Jugador ya existe';
const PLAYER_ID_GENERATION_ERROR = 'No se pudo generar un ID de jugador unico';
const MAX_PLAYER_ID_ATTEMPTS = 5;
const PASSWORD_MIN_LENGTH = 4;
const PASSWORD_MAX_LENGTH = 16;
const PASSWORD_HASH_ITERATIONS = 310000;
const PASSWORD_HASH_BYTES = 32;
const passwordMigrations = new WeakSet();

function normalizePlayerPassword(password){
  if(typeof password!=='string')return {ok:false,error:'La contraseña debe ser texto.'};
  const length=[...password].length;
  if(length<PASSWORD_MIN_LENGTH||length>PASSWORD_MAX_LENGTH)return {ok:false,error:`La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres.`};
  if(/\s/u.test(password)||/[\u0000-\u001f\u007f]/u.test(password))return {ok:false,error:'La contraseña no puede contener espacios ni caracteres de control.'};
  if(!/\p{L}/u.test(password)&&!/[0-9]/.test(password))return {ok:false,error:'Incluye al menos una letra o un número.'};
  return {ok:true,password};
}

function hashPlayerPassword(password){
  const salt=randomBytes(16);
  const hash=pbkdf2Sync(password,salt,PASSWORD_HASH_ITERATIONS,PASSWORD_HASH_BYTES,'sha256');
  return `pbkdf2_sha256$${PASSWORD_HASH_ITERATIONS}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function hashPlayerPasswordAsync(password){
  const salt=randomBytes(16);
  const hash=await pbkdf2Async(password,salt,PASSWORD_HASH_ITERATIONS,PASSWORD_HASH_BYTES,'sha256');
  return `pbkdf2_sha256$${PASSWORD_HASH_ITERATIONS}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPlayerPassword(player,password){
  if(!player||typeof password!=='string')return false;
  const encoded=player.passwordHash;
  if(typeof encoded==='string'){
    const parts=encoded.split('$');
    if(parts.length!==4||parts[0]!=='pbkdf2_sha256')return false;
    const iterations=Number(parts[1]);
    if(!Number.isInteger(iterations)||iterations<100000||iterations>1000000||! /^[a-f0-9]{32}$/i.test(parts[2])||! /^[a-f0-9]{64}$/i.test(parts[3]))return false;
    const expected=Buffer.from(parts[3],'hex');
    const actual=pbkdf2Sync(password,Buffer.from(parts[2],'hex'),iterations,expected.length,'sha256');
    return timingSafeEqual(actual,expected);
  }
  return typeof player.pin==='string'&&player.pin===password;
}

async function verifyPlayerPasswordAsync(player,password){
  if(!player||typeof password!=='string')return false;
  const encoded=player.passwordHash;
  if(typeof encoded!=='string')return typeof player.pin==='string'&&player.pin===password;
  const parts=encoded.split('$');
  if(parts.length!==4||parts[0]!=='pbkdf2_sha256')return false;
  const iterations=Number(parts[1]);
  if(!Number.isInteger(iterations)||iterations<100000||iterations>1000000||! /^[a-f0-9]{32}$/i.test(parts[2])||! /^[a-f0-9]{64}$/i.test(parts[3]))return false;
  const expected=Buffer.from(parts[3],'hex');
  const actual=await pbkdf2Async(password,Buffer.from(parts[2],'hex'),iterations,expected.length,'sha256');
  return timingSafeEqual(actual,expected);
}

function setPlayerPassword(player,password){
  const validation=normalizePlayerPassword(password);
  if(!validation.ok)throw new Error(validation.error);
  player.passwordHash=hashPlayerPassword(validation.password);
  delete player.pin;
  return true;
}

async function setPlayerPasswordAsync(player,password){
  const validation=normalizePlayerPassword(password);
  if(!validation.ok)throw new Error(validation.error);
  player.passwordHash=await hashPlayerPasswordAsync(validation.password);
  delete player.pin;
  return true;
}

function consumePasswordMigrationFlag(player){
  if(!player||!passwordMigrations.has(player))return false;
  passwordMigrations.delete(player);
  return true;
}

function normalizePlayerName(name){
  return name.toLowerCase();
}

function findPlayerById(players, id){
  if(id===undefined||id===null||id==='') return undefined;
  return (Array.isArray(players)?players:[]).find(player=>player.id===id);
}

function findPlayerIndexById(players, id){
  if(id===undefined||id===null||id==='') return -1;
  return (Array.isArray(players)?players:[]).findIndex(player=>player.id===id);
}

function findPlayerByName(players, name){
  const normalizedName=normalizePlayerName(name);
  return (Array.isArray(players)?players:[])
    .find(player=>normalizePlayerName(player.name)===normalizedName);
}

// Cuando llega un ID, el nombre también debe coincidir. Esto conserva el criterio
// usado por checkpoints, save_result y coinrob: un ID válido no autoriza un nombre distinto.
function resolveCanonicalPlayer(players, { id, name }){
  if(id===undefined||id===null||id===''){
    if(name===undefined||name===null||name==='') return undefined;
    return findPlayerByName(players,name);
  }
  if(name===undefined||name===null||name==='') return undefined;
  const normalizedName=normalizePlayerName(name);
  return (Array.isArray(players)?players:[])
    .find(player=>player.id===id&&normalizePlayerName(player.name)===normalizedName);
}

function indexPlayersByName(players){
  return new Map((Array.isArray(players)?players:[])
    .map(player=>[normalizePlayerName(player.name||''),player]));
}

function validatePlayerName(name){
  if(typeof name!=='string') return {ok:false};
  const value=name.trim();
  if(!value||[...value].length>32||/[<>"']/.test(value)||/[\u0000-\u001f\u007f]/.test(value)) return {ok:false};
  return {ok:true,name:value};
}

function sanitizePlayerName(name,fallback='Jugador'){
  const value=[...String(name??'').replace(/[<>"']/g,'').replace(/[\u0000-\u001f\u007f]/g,'').trim()].slice(0,32).join('');
  return value||fallback;
}

function validatePlayerRegistration(input={}){
  const name=input.name,password=input.password??input.pin;
  if(typeof name!=='string'||!name.trim()||typeof password!=='string'){
    return { ok:false, error:REGISTRATION_REQUIRED_ERROR };
  }
  const passwordResult=normalizePlayerPassword(password);
  if(!passwordResult.ok)return passwordResult;
  const nameResult=validatePlayerName(name);
  if(!nameResult.ok) return {ok:false,error:INVALID_PLAYER_NAME_ERROR};
  return { ok:true };
}

function generatePlayerId(options={}){
  const generator=options.idGenerator||randomUUID;
  return generator();
}

function createInitialPlayer({ name, password, pin, grade, groupLabel }, options={}){
  const player = {
    id:generatePlayerId(options),
    name,
    passwordHash:hashPlayerPassword(String(password??pin)),
    grade:grade||'',
    aureos:0,
    experiencia:0,
    inventory:{},
    achievements:[],
    gamesPlayed:0,
    themeColor:'',
    themeId:'purple',
    ownedThemes:['purple'],
    dailyStreak:{current:0,best:0,lastDate:''},
    tableHistory:{},
  };
  const normalizedGroupLabel=typeof groupLabel==='string'&&groupLabel.trim()?groupLabel.trim().slice(0,40):'A';
  if(normalizedGroupLabel) player.groupLabel=normalizedGroupLabel;
  return player;
}

// Prepara el alta sin modificar el arreglo recibido; HTTP y persistencia siguen en server.js.
function preparePlayerRegistration(players, input, options={}){
  const validation=validatePlayerRegistration(input);
  if(!validation.ok) return validation;
  const normalizedInput={...input,name:input.name.trim(),password:input.password??input.pin};
  if(findPlayerByName(players,normalizedInput.name)) return { ok:false, error:PLAYER_EXISTS_ERROR };
  const maxAttempts=options.maxIdAttempts??MAX_PLAYER_ID_ATTEMPTS;
  for(let attempt=0;attempt<maxAttempts;attempt++){
    const player=createInitialPlayer(normalizedInput,options);
    if(typeof player.id==='string'&&player.id!==''&&findPlayerById(players,player.id)===undefined){
      return { ok:true, player };
    }
  }
  return { ok:false, error:PLAYER_ID_GENERATION_ERROR };
}

function authenticatePlayer(players, name, pin){
  const normalizedName=normalizePlayerName(name);
  const password=String(pin??'');
  const player=(Array.isArray(players)?players:[]).find(item=>normalizePlayerName(item.name)===normalizedName);
  if(!player||!verifyPlayerPassword(player,password))return undefined;
  if(!player.passwordHash&&typeof player.pin==='string'){
    player.passwordHash=hashPlayerPassword(password);
    delete player.pin;
    passwordMigrations.add(player);
  }
  return player;
}

async function authenticatePlayerAsync(players,name,password){
  const normalizedName=normalizePlayerName(name);
  const submitted=String(password??'');
  const player=(Array.isArray(players)?players:[]).find(item=>normalizePlayerName(item.name)===normalizedName);
  if(!player||!await verifyPlayerPasswordAsync(player,submitted))return undefined;
  if(!player.passwordHash&&typeof player.pin==='string'){
    player.passwordHash=await hashPlayerPasswordAsync(submitted);
    delete player.pin;
    passwordMigrations.add(player);
  }
  return player;
}

// Vista derivada: completa fallbacks legados sin escribir sobre el jugador original.
function buildPlayerProfile(player){
  const experiencia=getPlayerExperience(player);
  const themeState=getThemeState(player);
  return {
    id:player.id,
    name:player.name,
    passwordConfigured:Boolean(player.passwordHash||player.pin),
    grade:player.grade||'',
    ...(player.groupLabel?{groupLabel:player.groupLabel}:{}),
    aureos:player.aureos||0,
    experiencia,
    inventory:player.inventory||{},
    achievements:player.achievements||[],
    gamesPlayed:player.gamesPlayed||0,
    themeColor:themeState.active,
    themeId:themeState.active,
    ownedThemes:themeState.owned,
    avatar:player.avatar||{},
    cosmetics:player.cosmetics||{},
    dailyStreak:player.dailyStreak||{current:0,best:0,lastDate:''},
    level:getPlayerLevel(experiencia),
  };
}

function normalizeAdminPin(pin){
  const result=normalizePlayerPassword(String(pin??''));
  return result.ok?{ok:true,pin:result.password}:result;
}

function updatePlayerPin(player, pin){
  return setPlayerPassword(player,String(pin??''));
}

function updatePlayerPinAsync(player,password){
  return setPlayerPasswordAsync(player,String(password??''));
}

function updatePlayerGrade(player, grade){
  player.grade=grade||'';
  return player.grade;
}

function updatePlayerThemeColor(player, color){
  player.themeColor=color||'';
  return player.themeColor;
}

function updatePlayerAvatar(player, avatar){
  player.avatar=avatar||{};
  return player.avatar;
}

function ensurePlayerInventory(player){
  if(!player.inventory) player.inventory={};
  return player.inventory;
}

function addPlayerInventoryItem(player, itemId){
  const inventory=ensurePlayerInventory(player);
  inventory[itemId]=(inventory[itemId]||0)+1;
  return inventory;
}

function setPlayerInventoryQuantity(player, itemId, quantity){
  const inventory=ensurePlayerInventory(player);
  const normalizedQuantity=Math.max(0,Math.round(Number(quantity))||0);
  if(normalizedQuantity===0) delete inventory[itemId];
  else inventory[itemId]=normalizedQuantity;
  return normalizedQuantity;
}

function consumePlayerInventoryItem(player, itemId){
  const inventory=ensurePlayerInventory(player);
  if((inventory[itemId]||0)<=0) return { ok:false, inventory };
  inventory[itemId]--;
  if(inventory[itemId]===0) delete inventory[itemId];
  return { ok:true, inventory };
}

function ensurePlayerCosmetics(player){
  if(!player.cosmetics) player.cosmetics={};
  return player.cosmetics;
}

function unlockPlayerCosmetic(player, itemId){
  const cosmetics=ensurePlayerCosmetics(player);
  cosmetics[itemId]=true;
  return cosmetics;
}

module.exports={
  REGISTRATION_REQUIRED_ERROR,
  INVALID_PLAYER_NAME_ERROR,
  PLAYER_EXISTS_ERROR,
  PLAYER_ID_GENERATION_ERROR,
  MAX_PLAYER_ID_ATTEMPTS,
  normalizePlayerName,
  findPlayerById,
  findPlayerIndexById,
  findPlayerByName,
  resolveCanonicalPlayer,
  indexPlayersByName,
  validatePlayerRegistration,
  validatePlayerName,
  sanitizePlayerName,
  generatePlayerId,
  createInitialPlayer,
  preparePlayerRegistration,
  authenticatePlayer,
  buildPlayerProfile,
  normalizeAdminPin,
  normalizePlayerPassword,
  hashPlayerPassword,
  hashPlayerPasswordAsync,
  verifyPlayerPassword,
  verifyPlayerPasswordAsync,
  authenticatePlayerAsync,
  setPlayerPasswordAsync,
  updatePlayerPinAsync,
  setPlayerPassword,
  consumePasswordMigrationFlag,
  updatePlayerPin,
  updatePlayerGrade,
  updatePlayerThemeColor,
  updatePlayerAvatar,
  ensurePlayerInventory,
  addPlayerInventoryItem,
  setPlayerInventoryQuantity,
  consumePlayerInventoryItem,
  ensurePlayerCosmetics,
  unlockPlayerCosmetic,
};
