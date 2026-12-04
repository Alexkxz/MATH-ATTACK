'use strict';

const fs=require('fs');
const path=require('path');
const {randomUUID}=require('crypto');
const {analyzeProblemDraft,normalize,hasPhrase}=require('./problemBankValidation');

const OPERATIONS=['+','\u2212','\u00d7','\u00f7'];
const DEFAULT_FILE=path.resolve(__dirname,'../../../data/problemas.json');
const DEFAULT_TESTS_FILE=path.resolve(__dirname,'../../../pruebas.json');
const CLOSED_TEST_STATUSES=['finished','archived','cancelled'];
const resolveProblemBankPath=()=>path.resolve(process.env.MATH_ATTACK_PROBLEMS_FILE||DEFAULT_FILE);

function validateBank(rows){
 const labels=OPERATIONS;
 if(!Array.isArray(rows)||rows.length<1||!rows.every(item=>item&&typeof item.id==='string'&&labels.includes(item.op)&&Number.isSafeInteger(item.a)&&Number.isSafeInteger(item.b)&&item.a>=0&&item.b>=0&&Number.isInteger(item.difficulty)&&item.difficulty>=1&&item.difficulty<=5&&(item.op!=='\u00f7'||(item.b>0&&item.a%item.b===0))&&typeof item.problem==='string'&&Array.isArray(item.keywords)&&item.keywords.length>0&&Array.isArray(item.choices)&&item.choices.length===4))throw Error('El banco de problemas no está disponible o tiene un formato inválido.');
 const ids=new Set(rows.map(item=>item.id));
 if(ids.size!==rows.length)throw Error('El banco debe conservar identificadores únicos.');
 return rows;
}

function calculate(op,a,b){
 if(op==='+')return a+b;
 if(op==='\u2212')return a-b;
 if(op==='\u00d7')return a*b;
 if(op==='\u00f7')return {quotient:Math.floor(a/b),remainder:a%b};
 throw Error('Selecciona una operación válida.');
}

// Pruebas que dependen de un problema: las que lo eligieron por id y las de seleccion automatica que se quedarian sin enunciados suficientes.
function findProblemUsage(tests,deleted,remainingRows){
 const used=[];
 for(const test of Array.isArray(tests)?tests:[]){
  if(!test||CLOSED_TEST_STATUSES.includes(test.status))continue;
  const config=test.configuration||{},problem=config.problemConfig;
  if(!Array.isArray(config.modes)||!config.modes.includes('problems')||!problem)continue;
  const label={testId:test.testId,folio:test.folio,title:test.title,status:test.status};
  if(problem.selectionMode==='selected'){if(Array.isArray(problem.problemIds)&&problem.problemIds.includes(deleted.id))used.push({...label,reason:'selected'});}
  else if(Array.isArray(problem.operations)&&problem.operations.includes(deleted.op)){const available=remainingRows.filter(item=>problem.operations.includes(item.op)).length;if(Number(problem.count)>available)used.push({...label,reason:'automatic'});}
 }
 return used;
}
function readTestsFile(){try{return JSON.parse(fs.readFileSync(DEFAULT_TESTS_FILE,'utf8')).tests||[];}catch(_){return [];}}

function createProblemBankService({filename=resolveProblemBankPath(),testsProvider}={}){
 const file=path.resolve(filename);
 // Solo el banco real consulta pruebas.json (solo lectura); un banco de fixture no mira datos reales salvo que se inyecte testsProvider.
 const listTests=testsProvider||(file===DEFAULT_FILE?readTestsFile:()=>[]);
 function read(){return validateBank(JSON.parse(fs.readFileSync(file,'utf8')));}
 function readRaw(){return fs.readFileSync(file);}
 function snapshot(ids){
  if(!Array.isArray(ids)||ids.length<1||ids.length>40||ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw Error('Selecciona entre 1 y 40 problemas distintos.');
  const rows=read(),byId=new Map(rows.map(row=>[row.id,row])),missing=ids.filter(id=>!byId.has(id));
  if(missing.length)throw Error(`${missing.length} problema(s) seleccionado(s) ya no están en el banco. Revísalos antes de activar.`);
  return ids.map(id=>{const row=byId.get(id);return {id:row.id,op:row.op,a:row.a,b:row.b,problem:row.problem,keywords:row.keywords.slice(),choices:row.choices.slice(),difficulty:row.difficulty};});
 }
 function persist(rows){
  const next=validateBank(rows);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=`${file}.${process.pid}.${randomUUID()}.tmp`;
  try{fs.writeFileSync(temp,`${JSON.stringify(next,null,2)}\n`,{encoding:'utf8',flag:'wx'});fs.renameSync(temp,file);}catch(error){try{fs.rmSync(temp,{force:true});}catch{}throw error;}
 }
 function buildRecord(input={},id=`doc-${randomUUID()}`,prior=null){
  const problem=String(input.problem||'').trim(),keywords=String(input.keyword||'').split(/[,;\n]/).map(value=>value.trim()).filter(Boolean),op=String(input.op||''),a=input.a===''||input.a==null?NaN:Number(input.a),b=input.b===''||input.b==null?NaN:Number(input.b);
  const difficulty=Number(input.difficulty??prior?.difficulty);
  const validation=analyzeProblemDraft({...input,problem,keyword:keywords.join(', '),op,a,b,difficulty});
  if(validation.errors.length)throw Error(validation.errors[0]);
  if(validation.warnings.length&&!input.confirmedWarnings)throw Error(`Revisa y confirma las advertencias: ${validation.warnings.join(' ')}`);
  const distractors=['en total','quedan','grupos iguales','cada uno','diferencia','producto','repartir','juntar','veces','quitar'],text=normalize(problem);
  // Una sola opcion correcta: una palabra clave (preferentemente presente en el enunciado) + 3 distractores que no son palabras clave ni aparecen en el texto.
  const correct=keywords.find(keyword=>hasPhrase(text,keyword))||keywords[0],keywordNorms=keywords.map(normalize);
  const priorChoices=(prior?.choices||[]).filter(value=>typeof value==='string');
  const additional=[...priorChoices,...distractors].filter(value=>{const norm=normalize(value);return norm&&!hasPhrase(text,value)&&!keywordNorms.some(keyword=>keyword===norm||hasPhrase(norm,keyword)||hasPhrase(keyword,value));});
  const choices=[...new Set([correct,...additional])].slice(0,4);
  if(choices.length<4)throw Error('No se pudieron preparar 4 opciones con una sola palabra clave correcta; usa palabras clave menos genéricas.');
  return {id,op,a,b,problem,keywords,choices,difficulty};
 }
 function ensureUnique(rows,row,ignoreId=null){
  const normalized=row.problem.toLocaleLowerCase('es-MX').replace(/\s+/g,' ');
  if(rows.some(item=>item.id!==ignoreId&&item.op===row.op&&item.problem.trim().toLocaleLowerCase('es-MX').replace(/\s+/g,' ')===normalized))throw Error('Ya existe un problema igual para esta operación.');
 }
 function add(input={}){const rows=read(),row=buildRecord(input);ensureUnique(rows,row);persist([...rows,row]);return {problem:row,answer:calculate(row.op,row.a,row.b)};}
 function update(id,input={}){const rows=read(),index=rows.findIndex(item=>item.id===id);if(index<0)throw Error('Problema no encontrado.');const prior=rows[index],row={...prior,...buildRecord(input,id,prior)};ensureUnique(rows,row,id);const next=rows.slice();next[index]=row;persist(next);return {problem:row,answer:calculate(row.op,row.a,row.b)};}
 function usage(id){const rows=read(),deleted=rows.find(item=>item.id===id);if(!deleted)throw Error('Problema no encontrado.');return findProblemUsage(listTests(),deleted,rows.filter(item=>item.id!==id));}
 function remove(id,{force=false}={}){const rows=read(),index=rows.findIndex(item=>item.id===id);if(index<0)throw Error('Problema no encontrado.');if(rows.length<=1)throw Error('No se puede eliminar: debe permanecer al menos un problema en el banco.');const deleted=rows[index],next=rows.slice();next.splice(index,1);
  const usedBy=findProblemUsage(listTests(),deleted,next);
  if(usedBy.length&&force!==true){const error=Error(`No se puede eliminar: lo usan ${usedBy.length} prueba(s) sin cerrar (${usedBy.map(item=>item.title||item.folio||item.testId).join(', ')}). Edita esas pruebas primero o confirma el borrado forzado.`);error.code='PROBLEM_IN_USE';error.usedBy=usedBy;throw error;}
  persist(next);return {problem:deleted,remaining:next.length,usedBy};}
 function validate(input={}){return analyzeProblemDraft(input);}
 return {file,read,readRaw,snapshot,add,update,remove,usage,validate};
}

module.exports={OPERATIONS,resolveProblemBankPath,validateBank,calculate,createProblemBankService};
