'use strict';

const { randomUUID } = require('crypto');
const { multipliersForTable } = require('../../client/maestro/tableRanges');
const {createProblemBankService}=require('./problemBankService');
const {numberToSpanish,normalize:normalizeText,hasPhrase}=require('./problemBankValidation');

const clone=value=>JSON.parse(JSON.stringify(value));
const OP_SYMBOLS={mult:'\u00d7',add:'+',sub:'\u2212',div:'\u00f7'};
const OPS=Object.keys(OP_SYMBOLS),MAX_QUESTIONS=250,TEST_MODES=['individual','operations','problems'];
function readProblemBank(){
 return createProblemBankService().read();
}
const int=(n,fallback)=>Number.isInteger(Number(n))?Number(n):fallback;
const rnd=(random,min,max)=>min+Math.floor(random()*(max-min+1));
const shuffle=(items,random)=>{const out=items.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
const digitRange=digits=>[digits===1?1:10**(digits-1),10**digits-1];
function selectedOperations(configuration){
 const cfg=configuration.opsConfig&&typeof configuration.opsConfig==='object'?configuration.opsConfig:{};
 if(!Object.keys(cfg).length){if(Array.isArray(configuration.enabledOperations))return [];const fallback=Array.isArray(configuration.ops)&&configuration.ops.length?configuration.ops:[configuration.op||'mult'];return fallback.filter(op=>OPS.includes(op)).map(op=>[op,{...configuration,tables:configuration.tables||[1]}]);}
 const enabled=Array.isArray(configuration.enabledOperations)?configuration.enabledOperations:OPS.filter(op=>Object.prototype.hasOwnProperty.call(cfg,op));
 return enabled.filter((op,index)=>OPS.includes(op)&&enabled.indexOf(op)===index&&cfg[op]&&typeof cfg[op]==='object').map(op=>[op,cfg[op]]);
}
function operationQuantity(operation,cfg,legacy=false,totalFallback=1){
 if(cfg.digitQuantities&&typeof cfg.digitQuantities==='object'&&!Array.isArray(cfg.digitQuantities))return Object.values(cfg.digitQuantities).reduce((sum,value)=>sum+(Number.isInteger(Number(value))?Number(value):0),0);
 if(operation==='mult'&&cfg.mode==='quick')return int(cfg.perTableQty,0)*(Array.isArray(cfg.tables)?new Set(cfg.tables).size:0);
 if(operation==='mult'&&cfg.mode==='exact')return Array.isArray(cfg.matrix)?new Set(cfg.matrix.map(String)).size:0;
 if((cfg.qty===undefined||cfg.detailMode===true)&&Array.isArray(cfg.matrix))return new Set(cfg.matrix.map(String)).size;
 const qty=int(cfg.qty,int(cfg.total,int(cfg.questionCount,totalFallback)));
 return Math.max(1,qty)*(legacy&&cfg.quantityMode!=='total'&&['mult','div'].includes(operation)?Math.max(1,(cfg.tables||[]).length):1);
}
function mathQuestionCount(configuration){return selectedOperations(configuration).reduce((sum,[op,cfg])=>sum+operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1),0);}
function numberSenseQuestionCount(configuration={}){
 const config=configuration.numberSenseConfig;if(!config||typeof config!=='object'||Array.isArray(config))return 0;
 const activities=Array.isArray(config.activities)?config.activities:[];const quantities=config.digitQuantities&&typeof config.digitQuantities==='object'&&!Array.isArray(config.digitQuantities)?config.digitQuantities:{};
 return [...new Set(activities)].reduce((sum,activity)=>sum+Object.values(quantities[activity]||{}).reduce((subtotal,value)=>subtotal+(Number.isInteger(Number(value))?Number(value):0),0),0);
}
function totalQuestionCount(configuration){
 const modes=Array.isArray(configuration.modes)?configuration.modes:['individual'];
 return (modes.includes('individual')?mathQuestionCount(configuration)+numberSenseQuestionCount(configuration):0)
  +(modes.includes('operations')?mathQuestionCount(configuration.operationsModeConfig||{}):0)
  +(modes.includes('problems')?(configuration.problemConfig?.selectionMode==='selected'?new Set(configuration.problemConfig.problemIds||[]).size:int(configuration.problemConfig?.count,0)):0);
}
const numberSenseDomainSize=digits=>digits===1?10:9*10**(digits-1);
function validateNumberSenseConfiguration(config,{allowIncomplete=false}={}){
 if(config===undefined||config===null)return 0;
 if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).some(key=>!['activities','digitQuantities','frozenQuestions','useVoice'].includes(key))||config.useVoice!==undefined&&typeof config.useVoice!=='boolean')throw Error('Sentido numÃ©rico: configuraciÃ³n invÃ¡lida.');
 const allowed=['number-writing','number-reading'],activities=config.activities;
 if(!Array.isArray(activities)||new Set(activities).size!==activities.length||activities.some(activity=>!allowed.includes(activity)))throw Error('Sentido numÃ©rico: selecciona actividades vÃ¡lidas sin duplicados.');
 const quantities=config.digitQuantities;
 if(quantities!==undefined&&(!quantities||typeof quantities!=='object'||Array.isArray(quantities)||Object.keys(quantities).some(activity=>!allowed.includes(activity))))throw Error('Sentido numÃ©rico: distribuciÃ³n por actividad invÃ¡lida.');
 let total=0;
 for(const [activity,levels] of Object.entries(quantities||{})){
  if(!levels||typeof levels!=='object'||Array.isArray(levels))throw Error('Sentido numÃ©rico: distribuciÃ³n por nivel invÃ¡lida.');
  for(const [level,value] of Object.entries(levels)){const count=Number(value);if(!/^[1-6]$/.test(level)||!Number.isInteger(count)||count<0||count>MAX_QUESTIONS)throw Error('Sentido numÃ©rico: nivel o cantidad invÃ¡lidos.');const domain=numberSenseDomainSize(Number(level));if(activities.includes(activity)&&count>domain)throw Error(`Sentido numÃ©rico: ${Number(level)} ${Number(level)===1?'cifra':'cifras'} solo tiene ${domain} nÃºmeros distintos y pediste ${count} en ${activity==='number-writing'?'Escritura':'Lectura'}; reduce la cantidad.`);if(activities.includes(activity))total+=count;}
 }
 for(const activity of activities){const levels=quantities?.[activity];if(!allowIncomplete&&!Object.values(levels||{}).some(value=>Number(value)>0))throw Error(`Sentido numÃ©rico: configura preguntas para ${activity==='number-writing'?'Escritura':'Lectura'} de nÃºmeros.`);}
 if(config.frozenQuestions!==undefined){
  if(!Array.isArray(config.frozenQuestions))throw Error('Sentido numÃ©rico: la selecciÃ³n fijada es invÃ¡lida.');
  const seen=new Set(),counts={ 'number-writing':{}, 'number-reading':{} };
  for(const question of config.frozenQuestions){
   if(!question||typeof question!=='object'||!allowed.includes(question.activityMode)||!activities.includes(question.activityMode)||!Number.isInteger(question.numberValue)||question.numberValue<0||question.numberValue>999999||!Number.isInteger(question.digitLevel)||question.digitLevel<1||question.digitLevel>6||typeof question.prompt!=='string'||typeof question.answer!=='string'&&typeof question.answer!=='number'||question.useVoice!==undefined&&typeof question.useVoice!=='boolean'||question.useVoice!==undefined&&question.useVoice!==(config.useVoice===true)||!question.questionId||seen.has(question.questionId))throw Error('Sentido numÃ©rico: una pregunta fijada no coincide con el contrato.');
   const digits=String(question.numberValue).length,expectedPrompt=question.activityMode==='number-writing'?numberToSpanish(question.numberValue):question.numberValue.toLocaleString('es-MX'),expectedAnswer=question.activityMode==='number-writing'?question.numberValue:numberToSpanish(question.numberValue);
   if(digits!==question.digitLevel||question.prompt!==expectedPrompt||question.answer!==expectedAnswer)throw Error('Sentido numÃ©rico: la pregunta fijada no coincide con sus cifras o respuesta.');
   seen.add(question.questionId);counts[question.activityMode][question.digitLevel]=(counts[question.activityMode][question.digitLevel]||0)+1;
  }
  for(const activity of activities)for(let level=1;level<=6;level++)if((counts[activity][level]||0)!==(Number(quantities?.[activity]?.[level])||0))throw Error('Sentido numÃ©rico: las preguntas fijadas no coinciden con las cantidades elegidas.');
 }
 return total;
}
function selectedProblemRecords(problem){
 const ids=problem?.problemIds;
 if(!Array.isArray(ids)||!ids.length||ids.length>40||ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw Error('Problemas: selecciona entre 1 y 40 problemas distintos.');
 if(Array.isArray(problem.frozenProblems)){
  const byId=new Map(problem.frozenProblems.map(item=>[item?.id,item]));
  if(byId.size!==problem.frozenProblems.length||byId.size!==ids.length||ids.some(id=>!byId.has(id)))throw Error('Problemas: la copia fijada al activar no coincide con la selecciÃƒÂ³n guardada.');
  return ids.map(id=>byId.get(id));
 }
 return createProblemBankService().snapshot(ids);
}
function multiplicationVariants(table,from,to,limit){
 const maximum=Number(limit)||1,scales=[1,10,100,1000].filter(scale=>scale<=maximum),out=[];
 for(let factor=from;factor<=to;factor++)for(const scaleLeft of scales)for(const scaleRight of scales)out.push({a:table*scaleLeft,b:factor*scaleRight,answer:table*factor*scaleLeft*scaleRight,table:table*scaleLeft,baseTable:table,baseFactor:factor,scaleLeft,scaleRight});
 return out;
}

function validateMathConfiguration(configuration={}, {allowIncomplete=false,operationsMode=false}={}){
 if(Array.isArray(configuration.modes)){
  const modes=[...new Set(configuration.modes)];
  if(modes.some(mode=>!TEST_MODES.includes(mode))||(!modes.length&&!allowIncomplete))throw Error('Selecciona al menos un modo de ejercicios vÃƒÂ¡lido.');
  const base={...configuration};delete base.modes;delete base.operationsModeConfig;delete base.problemConfig;
  if(modes.includes('individual')){
   const numberSense=configuration.numberSenseConfig;const activities=Array.isArray(numberSense?.activities)?numberSense.activities:[];
   const hasArithmetic=Array.isArray(base.enabledOperations)?base.enabledOperations.length>0:Object.keys(base.opsConfig||{}).length>0||Array.isArray(base.ops)&&base.ops.length>0;
   validateMathConfiguration(base,{allowIncomplete:allowIncomplete||(!hasArithmetic&&activities.length>0)});
   validateNumberSenseConfiguration(numberSense,{allowIncomplete});
  }
  if(modes.includes('operations')){
   const operationsConfig=configuration.operationsModeConfig;
   const configuredOperations=Array.isArray(operationsConfig?.enabledOperations)?operationsConfig.enabledOperations:Object.keys(operationsConfig?.opsConfig||{});
   if(!configuredOperations.length)throw Error('Operaciones: activa al menos una operaciÃƒÂ³n.');
   validateMathConfiguration({...operationsConfig,answerMode:'write'},{allowIncomplete,operationsMode:true});
  }
  if(modes.includes('problems')){
   const problem=configuration.problemConfig||{},selectionMode=problem.selectionMode||'automatic',count=int(problem.count,0),operations=problem.operations;
   if(!['keywords','operation','complete'].includes(problem.kind))throw Error('Problemas: modalidad invÃƒÂ¡lida.');
   if(problem.wrongOperationBehavior!==undefined&&!['continue','skip'].includes(problem.wrongOperationBehavior))throw Error('Problemas: comportamiento invÃƒÂ¡lido para una operaciÃƒÂ³n incorrecta en Completa.');
   if(!['automatic','selected'].includes(selectionMode))throw Error('Problemas: elige selecciÃƒÂ³n automÃƒÂ¡tica o problemas concretos.');
   if(selectionMode==='automatic'&&count<1&&allowIncomplete){}else if(selectionMode==='automatic'&&(count<1||count>40))throw Error('Problemas: la cantidad debe estar entre 1 y 40.');
   if(selectionMode==='automatic'&&(!Array.isArray(operations)||!operations.length||operations.some(op=>!Object.values(OP_SYMBOLS).includes(op))||new Set(operations).size!==operations.length))throw Error('Problemas: selecciona operaciones vÃƒÂ¡lidas sin duplicados.');
   if(selectionMode==='selected'){
    const ids=problem.problemIds;
    if((!Array.isArray(ids)||!ids.length)&&allowIncomplete){}else{
     const records=selectedProblemRecords(problem),recordOps=[...new Set(records.map(item=>item.op))];
     if(Array.isArray(operations)&&(new Set(operations).size!==operations.length||new Set(operations).size!==recordOps.length||operations.some(op=>!recordOps.includes(op))))throw Error('Problemas: las operaciones configuradas no coinciden con los problemas elegidos.');
    }
   }
   if(!['options','write'].includes(problem.answerMode||'options'))throw Error('Problemas: forma de respuesta invÃƒÂ¡lida.');
   if(selectionMode==='automatic'){
    const available=readProblemBank().filter(item=>operations.includes(item.op));
    if(count>available.length)throw Error(`Problemas: solo hay ${available.length} enunciados disponibles para las operaciones seleccionadas.`);
   }
  }
  const total=totalQuestionCount(configuration);if((total<1&&!allowIncomplete)||total>MAX_QUESTIONS)throw Error(`El total combinado debe estar entre 1 y ${MAX_QUESTIONS} preguntas.`);
  return true;
 }
 const pairs=selectedOperations(configuration);if(!pairs.length){if(allowIncomplete)return true;throw Error('activa al menos una operaciÃƒÂ³n matemÃƒÂ¡tica');}
 const total=pairs.reduce((sum,[op,cfg])=>sum+operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1),0);
 if(total<1||total>MAX_QUESTIONS)throw Error(`La cantidad activa debe estar entre 1 y ${MAX_QUESTIONS} preguntas.`);
  for(const [op,cfg] of pairs){
   const distributed=operationsMode&&cfg.digitQuantities&&typeof cfg.digitQuantities==='object'&&!Array.isArray(cfg.digitQuantities);
   if(distributed){
    const distributedCount=operationQuantity(op,cfg);if(distributedCount<1||distributedCount>MAX_QUESTIONS)throw Error(`${OP_SYMBOLS[op]}: la distribuciÃ³n debe sumar entre 1 y ${MAX_QUESTIONS} ejercicios.`);
    if(op==='div'&&configuration.answerMode==='voice'&&(cfg.remainderMode||'exact')!=='exact')throw Error('El modo Voz no admite divisiones con residuo; selecciona respuesta escrita o divisiÃ³n exacta.');
    if(op==='div'&&configuration.answerMode==='options'&&(cfg.remainderMode||'exact')!=='exact')throw Error('Las opciones actuales solo admiten divisiones exactas; selecciona respuesta escrita o divisiÃ³n exacta.');
    const maxB=op==='mult'?3:op==='div'?2:4,validKeys=new Set();for(let a=1;a<=4;a++)for(let b=1;b<=maxB;b++)if(!['sub','div'].includes(op)||a>=b)validKeys.add(`${a}x${b}`);
    for(const [key,value] of Object.entries(cfg.digitQuantities))if(!validKeys.has(key)||!Number.isInteger(Number(value))||Number(value)<0||Number(value)>MAX_QUESTIONS)throw Error(`${OP_SYMBOLS[op]}: distribuciÃ³n de cifras invÃ¡lida.`);
    if(op==='mult'&&cfg.mode!=='vertical')throw Error('Operaciones: confirma la conversiÃ³n de multiplicaciÃ³n al formato vertical.');
    if(op==='div'&&(cfg.divisorMode||'digits')!=='digits')throw Error('Operaciones: la distribuciÃ³n de divisiÃ³n requiere divisores por cifras.');
    for(const [key,value] of Object.entries(cfg.digitQuantities)){const quantity=Number(value);if(!quantity)continue;const [digitsA,digitsB]=key.split('x').map(Number);let capacity=0;
     if(op==='mult')capacity=9*10**(digitsA-1)*9*10**(digitsB-1);
     else if(op==='add'||op==='sub'){const caps=arithmeticMixedCapacities(op,digitsA,digitsB),mode=op==='add'?(cfg.carryMode||'both'):(cfg.borrowMode||cfg.carryMode||'both');if(op==='add'&&!['direct','carry','both'].includes(mode))throw Error('Suma: modo de llevadas invÃ¡lido.');if(op==='sub'&&!['direct','borrow','both'].includes(mode))throw Error('Resta: modo de prÃ©stamos invÃ¡lido.');if(op==='sub'&&mode==='borrow'&&digitsA===1&&digitsB===1)throw Error('Resta de una cifra: no existen resultados no negativos con prÃ©stamo.');capacity=mode==='both'?caps.direct+(op==='add'?caps.withCarry:caps.withBorrow):mode==='direct'?caps.direct:(op==='add'?caps.withCarry:caps.withBorrow);}
     else if(op==='div'){if(!['exact','remainder','mixed'].includes(cfg.remainderMode||'exact'))throw Error('DivisiÃ³n: condiciÃ³n de residuo invÃ¡lida.');const [minDividend,maxDividend]=digitRange(digitsA),[minDivisor,maxDivisor]=digitRange(digitsB),divisors=Array.from({length:maxDivisor-minDivisor+1},(_,index)=>minDivisor+index).filter(divisor=>divisor<=maxDividend);capacity=divisionCapacity(divisors,minDividend,maxDividend,cfg.remainderMode||'exact',cfg.allowZeroQuotient===true);if(!capacity)throw Error(`DivisiÃ³n de ${digitsA} Ã· ${digitsB} cifras: no hay ejercicios para la condiciÃ³n elegida.`);}
     if(configuration.repeat!==true&&cfg.repeat!==true&&quantity>capacity)throw Error(`${OP_SYMBOLS[op]} ${digitsA} Ã— ${digitsB}: solo existen ${capacity} ejercicios distintos con la configuraciÃ³n elegida.`);
    }
    continue;
   }
  const qty=operationQuantity(op,cfg,!configuration.enabledOperations);if(qty<1||qty>MAX_QUESTIONS)throw Error(`${OP_SYMBOLS[op]}: cantidad invÃƒÂ¡lida.`);
   if(operationsMode&&op==='mult'){
    if(cfg.mode!=='vertical')throw Error('Operaciones: confirma la conversiÃƒÆ’Ã‚Â³n de multiplicaciÃƒÆ’Ã‚Â³n al formato vertical.');
    const multiplicandDigits=int(cfg.multiplicandDigits,0),multiplierDigits=int(cfg.multiplierDigits,0);
    if(multiplicandDigits<1||multiplicandDigits>4)throw Error('Operaciones: el multiplicando debe tener de 1 a 4 cifras.');
    if(multiplierDigits<1||multiplierDigits>3)throw Error('Operaciones: el multiplicador debe tener de 1 a 3 cifras.');
    const capacity=9*10**(multiplicandDigits-1)*9*10**(multiplierDigits-1),quantity=operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1);
    if(configuration.repeat!==true&&cfg.repeat!==true&&quantity>capacity)throw Error(`Operaciones: solo existen ${capacity} multiplicaciones distintas con estas cifras.`);
    continue;
   }
   if(!operationsMode&&op==='mult'&&cfg.mode==='vertical')throw Error('MultiplicaciÃƒÆ’Ã‚Â³n vertical solo estÃƒÆ’Ã‚Â¡ disponible en Modo Operaciones.');
   if(['mult','div'].includes(op)){
   if(op==='mult'&&cfg.mode!==undefined&&!['quick','exact'].includes(cfg.mode))throw Error('Multiplicacion: modo invalido.');
   if(op==='mult'&&cfg.mode==='quick'){
    const quickTables=cfg.tables??[],range=cfg.range;
    if(!Array.isArray(quickTables)||!quickTables.length||quickTables.some(t=>!Number.isInteger(t)||t<0||t>12)||new Set(quickTables).size!==quickTables.length)throw Error('Multiplicacion rapida: selecciona tablas unicas entre 0 y 12.');
    if(!Number.isInteger(cfg.perTableQty)||cfg.perTableQty<1||cfg.perTableQty>MAX_QUESTIONS)throw Error(`Multiplicacion rapida: indica preguntas por tabla entre 1 y ${MAX_QUESTIONS}.`);
    if(!range||!Number.isInteger(range.from)||!Number.isInteger(range.to)||range.from<0||range.to>12||range.from>range.to)throw Error('Multiplicacion rapida: el rango general debe estar entre 0 y 12 y Desde no puede superar Hasta.');
    if(!(configuration.repeat===true||cfg.repeat===true))for(const table of quickTables){const capacity=new Set(multiplicationVariants(table,range.from,range.to,cfg.expansionLimit).map(q=>keyFor('mult',q))).size;if(capacity<cfg.perTableQty)throw Error(`Multiplicacion rapida: la tabla ${table} solo tiene ${capacity} ejercicios distintos en el rango y ampliacion actuales; reduce preguntas por tabla o permite repeticiones.`);}
    if(!(configuration.repeat===true||cfg.repeat===true)&&!assignDistinctSlots(structuredSlots(cfg,()=>0.5)))throw Error('Multiplicacion rapida: las tablas elegidas comparten ejercicios (por ejemplo 1Ã—10 y 10Ã—1 con ampliacion), asi que no existen tantos ejercicios distintos en total; reduce preguntas por tabla, quita una tabla o permite repeticiones.');
    if(cfg.quickTables!==undefined&&(!Array.isArray(cfg.quickTables)||cfg.quickTables.some(t=>!Number.isInteger(t)||t<0||t>12)||new Set(cfg.quickTables).size!==cfg.quickTables.length))throw Error('Multiplicacion rapida: seleccion guardada de tablas invalida.');
   }
   if(op==='mult'&&cfg.mode==='exact'){
    if(!Array.isArray(cfg.matrix)||!cfg.matrix.length)throw Error('Multiplicacion exacta: selecciona al menos una casilla de la matriz.');
    if(new Set(cfg.matrix.map(String)).size!==cfg.matrix.length)throw Error('Multiplicacion exacta: la matriz contiene casillas repetidas.');
    const columns=[...new Set(cfg.matrix.map(value=>Number(String(value).split('x')[1])))].sort((a,b)=>a-b),normalized=[...new Set(cfg.tables??[])].sort((a,b)=>a-b);
    if(columns.length!==normalized.length||columns.some((table,index)=>table!==normalized[index]))throw Error('Multiplicacion exacta: las tablas deben coincidir con las columnas seleccionadas.');
    if(!(configuration.repeat===true||cfg.repeat===true)&&!assignDistinctSlots(structuredSlots(cfg,()=>0.5)))throw Error('Multiplicacion exacta: con la ampliacion elegida algunas casillas generan el mismo ejercicio y no hay combinaciones distintas suficientes; reduce la ampliacion o permite repeticiones.');
   }
   const tables=cfg.tables??[],minimum=op==='mult'?0:1;if(!Array.isArray(tables)||tables.some(t=>!Number.isInteger(t)||t<minimum||t>12))throw Error(`${OP_SYMBOLS[op]}: selecciona valores entre ${minimum} y 12.`);
   const extension=cfg.expansionLimit??1;if(op==='mult'&&![1,10,100,1000].includes(Number(extension)))throw Error('La ampliaciÃƒÂ³n de multiplicaciÃƒÂ³n debe ser Ãƒâ€”1, Ãƒâ€”10, Ãƒâ€”100 o Ãƒâ€”1000.');
   if(cfg.ranges!==undefined){if(!Array.isArray(cfg.ranges)||cfg.ranges.some(r=>!r||!Number.isInteger(r.table)||r.table<minimum||r.table>12||!Number.isInteger(r.from)||!Number.isInteger(r.to)||r.from<minimum||r.to>12||r.from>r.to))throw Error(`${OP_SYMBOLS[op]}: intervalo de factores invÃƒÂ¡lido (1Ã¢â‚¬â€œ12).`);}
   if(cfg.mode!=='quick'&&Array.isArray(cfg.matrix)&&cfg.matrix.some(value=>{const [factor,table]=String(value).split('x').map(Number);return !Number.isInteger(factor)||!Number.isInteger(table)||factor<minimum||factor>12||table<minimum||table>12||(tables.length&&!tables.includes(table));}))throw Error(`${OP_SYMBOLS[op]}: combinaciÃƒÂ³n avanzada fuera de la cuadrÃƒÂ­cula o de las tablas seleccionadas.`);
   if(op==='mult'&&cfg.mode===undefined){const {all}=classicMultiplicationCandidates(cfg),quantity=operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1);if(configuration.repeat!==true&&cfg.repeat!==true&&quantity>all.length)throw Error(`MultiplicaciÃ³n: solo existen ${all.length} ejercicios distintos con estas tablas, rangos y ampliaciÃ³n (pediste ${quantity}); reduce la cantidad o permite repetir.`);}
  }
  if(op==='div'){
   const mode=cfg.divisorMode||'specific';if(!['specific','digits'].includes(mode))throw Error('DivisiÃƒÂ³n: elige divisores concretos o por cifras.');
   const dividendDigits=int(cfg.dividendDigits,int(cfg.digits,2)),divisorDigits=int(cfg.divisorDigits,1);
   if(operationsMode&&mode==='digits'){
    if(divisorDigits>2)throw Error('Operaciones: el divisor debe tener 1 o 2 cifras.');
    if(divisorDigits>dividendDigits)throw Error('Operaciones: el dividendo debe tener al menos tantas cifras como el divisor.');
    const [minDividend,maxDividend]=digitRange(dividendDigits),[minDivisor,maxDivisor]=digitRange(divisorDigits);
    const divisors=Array.from({length:maxDivisor-minDivisor+1},(_,index)=>minDivisor+index).filter(divisor=>divisor<=maxDividend);
    const condition=cfg.remainderMode||'exact';
    const capacity=divisionCapacity(divisors,minDividend,maxDividend,condition,cfg.allowZeroQuotient===true);
    if(!capacity)throw Error('Operaciones: no existen divisiones que cumplan estas cifras y la condicion elegida.');
    const quantity=operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1);
    if(configuration.repeat!==true&&cfg.repeat!==true&&quantity>capacity)throw Error(`Operaciones: solo existen ${capacity} divisiones distintas con esta configuracion.`);
   }
   if(dividendDigits<1||dividendDigits>4||divisorDigits<1||divisorDigits>4)throw Error('DivisiÃƒÂ³n: las cifras deben estar entre 1 y 4.');
   if(mode==='specific'&&!(Array.isArray(cfg.divisors)&&cfg.divisors.length)&&!(Array.isArray(cfg.tables)&&cfg.tables.length))throw Error('DivisiÃƒÂ³n: selecciona al menos un divisor.');
   if(Array.isArray(cfg.divisors)&&cfg.divisors.some(d=>!Number.isInteger(d)||d<1||d>9999))throw Error('DivisiÃƒÂ³n: los divisores concretos deben ser de 1 a 9999.');
   if(!['exact','remainder','mixed'].includes(cfg.remainderMode||'exact'))throw Error('DivisiÃƒÂ³n: condiciÃƒÂ³n de residuo invÃƒÂ¡lida.');
   if(configuration.answerMode==='voice'&&(cfg.remainderMode||'exact')!=='exact')throw Error('El modo Voz no admite divisiones con residuo; selecciona respuesta escrita o divisiÃƒÂ³n exacta.');
   if(configuration.answerMode==='options'&&(cfg.remainderMode||'exact')!=='exact')throw Error('Las opciones actuales solo admiten divisiones exactas; selecciona respuesta escrita o divisiÃƒÂ³n exacta.');
   if(!(operationsMode&&mode==='digits')){
    const [minDividend,maxDividend]=digitRange(dividendDigits);
    const pool=mode==='digits'?Array.from({length:digitRange(divisorDigits)[1]-digitRange(divisorDigits)[0]+1},(_,index)=>digitRange(divisorDigits)[0]+index):[...new Set(cfg.divisors||cfg.tables||[])];
    const usable=pool.filter(d=>Number.isInteger(d)&&d>=1&&d<=maxDividend);
    if(!usable.length)throw Error(`DivisiÃ³n: todos los divisores elegidos son mayores que el dividendo mÃ¡ximo (${maxDividend}); sube las cifras del dividendo o elige divisores menores.`);
    const capacity=divisionCapacity(usable,minDividend,maxDividend,cfg.remainderMode||'exact',cfg.allowZeroQuotient===true);
    if(!capacity)throw Error('DivisiÃ³n: con estas cifras y divisores no existen ejercicios para la condiciÃ³n de residuo elegida (el dividendo debe ser al menos el divisor).');
    const quantity=operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1);
    if(configuration.repeat!==true&&cfg.repeat!==true&&quantity>capacity)throw Error(`DivisiÃ³n: solo existen ${capacity} ejercicios distintos con esta configuraciÃ³n (pediste ${quantity}); reduce la cantidad o permite repetir.`);
   }
  }
  if(op==='add'||op==='sub'){
   const simple=cfg.simpleDigits!==false,digitsA=int(simple?cfg.digits:cfg.digitsA,int(cfg.digits,1)),digitsB=int(simple?cfg.digits:cfg.digitsB,int(cfg.digits,1));
   if(digitsA<1||digitsA>4||digitsB<1||digitsB>4)throw Error(`${OP_SYMBOLS[op]}: cada operando debe tener de 1 a 4 cifras.`);
   if(op==='add'&&!['direct','carry','both'].includes(cfg.carryMode||'both'))throw Error('Suma: modo de llevadas invÃƒÂ¡lido.');
   if(op==='sub'&&!['direct','borrow','both'].includes(cfg.borrowMode||cfg.carryMode||'both'))throw Error('Resta: modo de prÃƒÂ©stamos invÃƒÂ¡lido.');
   if(op==='sub'&&digitsA<digitsB)throw Error('Resta: el minuendo no puede tener menos cifras que el sustraendo si el resultado debe ser no negativo.');
   if(op==='sub'&&(cfg.borrowMode||cfg.carryMode)==='borrow'&&digitsA===1&&digitsB===1)throw Error('Resta de una cifra: no hay una combinaciÃƒÂ³n no negativa que requiera prÃƒÂ©stamo.');
   if(!(operationsMode&&cfg.digitQuantities)){
    const caps=arithmeticMixedCapacities(op,digitsA,digitsB),mode=op==='add'?(cfg.carryMode||'both'):(cfg.borrowMode||cfg.carryMode||'both'),other=op==='add'?caps.withCarry:caps.withBorrow,capacity=mode==='both'?caps.direct+other:mode==='direct'?caps.direct:other,quantity=operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1);
    if(!capacity)throw Error(`${OP_SYMBOLS[op]}: no existen ejercicios con ${digitsA} y ${digitsB} cifras para la condiciÃ³n elegida.`);
    if(configuration.repeat!==true&&cfg.repeat!==true&&quantity>capacity)throw Error(`${OP_SYMBOLS[op]==='+'?'Suma':'Resta'}: solo existen ${capacity} ejercicios distintos con ${digitsA===digitsB?digitsA:digitsA+' y '+digitsB} cifras y la condiciÃ³n elegida (pediste ${quantity}); reduce la cantidad o permite repetir.`);
   }
  }
 }
 return true;
}

function addCarry(a,b){let carry=0;while(a||b){if(a%10+b%10>=10)return true;a=Math.floor(a/10);b=Math.floor(b/10);}return false;}
function subBorrow(a,b){let borrow=0,seen=false;while(a||b){const x=a%10-borrow,y=b%10;if(x<y){borrow=1;seen=true;}else borrow=0;a=Math.floor(a/10);b=Math.floor(b/10);}return seen;}
function randomDigits(digits,random){const out=[];for(let i=0;i<digits;i++)out.push(rnd(random,i===digits-1?1:0,9));return out;}
function numberFromDigits(digits){return digits.reduce((n,d,index)=>n+d*10**index,0);}
function makeArithmetic(op,cfg,random){
 const simple=cfg.simpleDigits!==false,dA=int(simple?cfg.digits:cfg.digitsA,int(cfg.digits,1)),dB=int(simple?cfg.digits:cfg.digitsB,int(cfg.digits,1));
  let aDigits=randomDigits(dA,random),bDigits=randomDigits(dB,random),a=numberFromDigits(aDigits),b=numberFromDigits(bDigits);
 if(op==='add'){
  const mode=cfg.carryMode||'both';if(mode==='direct'){for(let i=0;i<Math.max(dA,dB);i++){const av=i<dA?Array.from({length:i===dA-1?9:10},(_,j)=>j+(i===dA-1?1:0)):[0],bv=i<dB?Array.from({length:i===dB-1?9:10},(_,j)=>j+(i===dB-1?1:0)):[0],valid=[];for(const x of av)for(const y of bv)if(x+y<=9)valid.push([x,y]);const [x,y]=valid[rnd(random,0,valid.length-1)];if(i<dA)aDigits[i]=x;if(i<dB)bDigits[i]=y;}a=numberFromDigits(aDigits);b=numberFromDigits(bDigits);}
  if(mode==='carry'&&!addCarry(a,b)){aDigits[0]=9;bDigits[0]=1;a=numberFromDigits(aDigits);b=numberFromDigits(bDigits);}
  return {a,b,answer:a+b};
 }
 const mode=cfg.borrowMode||cfg.carryMode||'both';
 if(mode==='direct'){
  for(let i=0;i<Math.max(dA,dB);i++){const x=aDigits[i]||0,y=bDigits[i]||0;if(x<y)aDigits[i]=y;}
  a=numberFromDigits(aDigits);b=numberFromDigits(bDigits);
 } else if(mode==='borrow'){
   // Rejection sampling keeps the selected digit widths and samples from
   // valid operand pairs instead of forcing one fixed pair (20 - 11).
   // The bounded loop protects callers even if a custom RNG is pathological.
   let found=false;
   for(let attempt=0;attempt<128;attempt++){
    aDigits=randomDigits(dA,random);bDigits=randomDigits(dB,random);a=numberFromDigits(aDigits);b=numberFromDigits(bDigits);
    if(a>=b&&subBorrow(a,b)){found=true;break;}
   }
   if(!found)throw Error('Resta con prÃƒÂ©stamo: no se pudo generar una combinaciÃƒÂ³n vÃƒÂ¡lida con las cifras seleccionadas.');
 } else if(a<b)[a,b]=[b,a];
 return {a,b,answer:a-b};
}
function arithmeticMixedCapacities(op,digitsA,digitsB){
 if(op==='add'){
  let direct=1;
  for(let index=0;index<Math.max(digitsA,digitsB);index++){
   const aDigits=index<digitsA?(index===digitsA-1?Array.from({length:9},(_,digit)=>digit+1):Array.from({length:10},(_,digit)=>digit)):[0];
   const bDigits=index<digitsB?(index===digitsB-1?Array.from({length:9},(_,digit)=>digit+1):Array.from({length:10},(_,digit)=>digit)):[0];
   let valid=0;for(const a of aDigits)for(const b of bDigits)if(a+b<10)valid++;
   direct*=valid;
  }
  const total=(9*10**(digitsA-1))*(9*10**(digitsB-1));
  return {direct,withCarry:total-direct};
 }
 if(digitsA<digitsB)return {direct:0,withBorrow:0};
 const [minA,maxA]=digitRange(digitsA),[minB,maxB]=digitRange(digitsB);
 const total=digitsA===digitsB?((maxA-minA+1)*(maxA-minA+2))/2:(maxA-minA+1)*(maxB-minB+1);
 const direct=45*55**(digitsB-1)*(digitsA===digitsB?1:9*10**(digitsA-digitsB-1));
 return {direct,withBorrow:total-direct};
}
function balancedMixedCounts(quantity,directCapacity,otherCapacity,repeat,random){
 let direct=Math.floor(quantity/2)+(quantity%2&&random()<0.5?1:0);
 if(directCapacity===0)direct=0;
 if(otherCapacity===0)direct=quantity;
 if(!repeat){
  const minDirect=Math.max(0,quantity-otherCapacity),maxDirect=Math.min(quantity,directCapacity);
  if(minDirect>maxDirect)throw Error(`Solo existen ${directCapacity+otherCapacity} ejercicios distintos con esta configuraciÃƒÆ’Ã‚Â³n; reduce la cantidad o permite repetir.`);
  direct=Math.max(minDirect,Math.min(maxDirect,direct));
 }
 return {direct,other:quantity-direct};
}
function generateBalancedMixedArithmetic(op,cfg,quantity,repeat,random,digitsA,digitsB){
 const capacities=arithmeticMixedCapacities(op,digitsA,digitsB),directCapacity=capacities.direct,otherCapacity=op==='add'?capacities.withCarry:capacities.withBorrow;
 if(!repeat&&quantity>directCapacity+otherCapacity)throw Error(`${OP_SYMBOLS[op]}: solo existen ${directCapacity+otherCapacity} ejercicios distintos con esta configuraciÃƒÆ’Ã‚Â³n; reduce la cantidad o permite repetir.`);
 const counts=balancedMixedCounts(quantity,directCapacity,otherCapacity,repeat,random);
 const directConfig=op==='add'?{...cfg,carryMode:'direct'}:{...cfg,borrowMode:'direct'};
 const otherConfig=op==='add'?{...cfg,carryMode:'carry'}:{...cfg,borrowMode:'borrow'};
 const direct=counts.direct?uniqueTake(op,counts.direct,repeat,()=>makeArithmetic(op,directConfig,random),random,directCapacity):[];
 const other=counts.other?uniqueTake(op,counts.other,repeat,()=>makeArithmetic(op,otherConfig,random),random,otherCapacity):[];
 return shuffle([...direct,...other],random);
}
function keyFor(op,q){return `${op}:${q.a}:${q.b}:${q.remainder??''}`;}
function uniqueTake(op,quantity,repeat,create,random,capacity){
 if(!repeat&&capacity<quantity)throw Error(`${OP_SYMBOLS[op]}: solo existen ${capacity} ejercicios distintos con esta configuraciÃƒÂ³n; reduce la cantidad o permite repetir.`);
 const out=[],seen=new Set(),attemptLimit=Math.max(1000,quantity*250);
 for(let i=0;i<attemptLimit&&out.length<quantity;i++){const candidate=create();const key=keyFor(op,candidate);if(repeat||!seen.has(key)){seen.add(key);out.push(candidate);}}
 if(out.length<quantity)throw Error(`${OP_SYMBOLS[op]}: no se pudieron elegir ${quantity} combinaciones distintas; revisa el rango.`);
 return out.map(q=>({...q,questionId:randomUUID(),op:OP_SYMBOLS[op]}));
}
function structuredSlots(cfg,random){
 const exact=cfg.mode==='exact',tables=[...new Set(cfg.tables||[])],range=cfg.range||{from:1,to:12},maximum=Number(cfg.expansionLimit)||1;
 if(!exact&&!tables.length)throw Error('Multiplicacion rapida: selecciona al menos una tabla.');
 const bases=exact?[...new Set(cfg.matrix.map(String))].map(value=>value.split('x').map(Number)).map(([factor,table])=>({factor,table})):tables.flatMap(table=>Array.from({length:cfg.perTableQty},(_,slot)=>({table,slot})));
 return bases.map(base=>{const variants=exact?multiplicationVariants(base.table,base.factor,base.factor,maximum):multiplicationVariants(base.table,range.from,range.to,maximum);const unique=[...new Map(variants.map(q=>[keyFor('mult',q),q])).values()];return {...base,candidates:shuffle(unique,random)};});
}
// Asignacion sin repetidos (emparejamiento) sobre la UNION de combinaciones de todas las tablas; devuelve null si no existe.
function assignDistinctSlots(slots){
 const owner=new Map(),assigned=Array(slots.length);const place=(index,seen)=>{for(const candidate of slots[index].candidates){const key=keyFor('mult',candidate);if(seen.has(key))continue;seen.add(key);const previous=owner.get(key);if(previous===undefined||place(previous,seen)){owner.set(key,index);assigned[index]=candidate;return true;}}return false;};
 for(let i=0;i<slots.length;i++)if(!place(i,new Set()))return null;
 return assigned;
}
function generateStructuredMultiplication(cfg,repeat,random){
 const exact=cfg.mode==='exact';
 let slots=structuredSlots(cfg,random);
 if(cfg.manner!=='ordered')slots=shuffle(slots,random);
 let chosen;
 if(repeat)chosen=slots.map(slot=>slot.candidates[rnd(random,0,slot.candidates.length-1)]);
 else {
  chosen=assignDistinctSlots(slots);
  if(!chosen)throw Error(`Multiplicacion: no existe una combinacion sin repetir para las ${slots.length} preguntas seleccionadas (las tablas comparten ejercicios); ajusta rango, tablas, cantidad o ampliacion.`);
 }
 let pairs=slots.map((slot,index)=>({slot,question:chosen[index]}));if(cfg.manner==='ordered')pairs.sort((a,b)=>(a.question.baseTable??a.slot.table)-(b.question.baseTable??b.slot.table)||(a.question.baseFactor??a.slot.factor??a.slot.slot)-(b.question.baseFactor??b.slot.factor??b.slot.slot)||a.question.scaleLeft-b.question.scaleLeft||a.question.scaleRight-b.question.scaleRight);else pairs=shuffle(pairs,random);
 return pairs.map(({question})=>({...question,questionId:randomUUID(),op:OP_SYMBOLS.mult}));
}
// Combinaciones de la multiplicacion clasica: exige un rango por cada tabla seleccionada cuando se configuran rangos.
function classicMultiplicationCandidates(cfg){
 const tables=[...new Set(cfg.tables||[])];if(!tables.length)throw Error('MultiplicaciÃ³n: selecciona al menos una tabla.');
 const exact=Array.isArray(cfg.matrix)?[...new Set(cfg.matrix.map(String))].map(v=>v.split('x').map(Number)):null;
 if(!exact&&Array.isArray(cfg.ranges)){const ranged=new Set(cfg.ranges.map(r=>r.table)),missing=tables.filter(table=>!ranged.has(table));if(missing.length)throw Error(`MultiplicaciÃ³n: falta el rango de factores para la${missing.length>1?'s':''} tabla${missing.length>1?'s':''} ${missing.join(', ')}; define un rango por cada tabla seleccionada.`);}
 const ranges=Array.isArray(cfg.ranges)?cfg.ranges:tables.map(table=>({table,from:1,to:12}));
 const base=exact?exact.filter(([factor,table])=>tables.includes(table)&&factor>=0&&factor<=12):ranges.filter(r=>tables.includes(r.table)).flatMap(r=>Array.from({length:r.to-r.from+1},(_,i)=>[r.from+i,r.table]));
 if(!base.length)throw Error('MultiplicaciÃ³n: el rango y las tablas no contienen combinaciones.');
 const limit=Number(cfg.expansionLimit)||1,scales=[1,10,100,1000].filter(scale=>scale<=limit),candidates=[];
 for(const [factor,table] of base)for(const left of scales)for(const right of scales)candidates.push({a:table*left,b:factor*right,answer:table*left*factor*right,table:table*left,baseTable:table,baseFactor:factor,scaleLeft:left,scaleRight:right});
 return {all:[...new Map(candidates.map(q=>[keyFor('mult',q),q])).values()],tables,exact:!!exact};
}
function generateMultiplication(cfg,quantity,repeat,random){
 if(cfg.mode==='quick'||cfg.mode==='exact')return generateStructuredMultiplication(cfg,repeat,random);
 const {all,tables,exact}=classicMultiplicationCandidates(cfg);
 if(!repeat&&all.length<quantity)throw Error(`MultiplicaciÃ³n: solo existen ${all.length} ejercicios distintos con estas tablas, rangos y ampliaciÃ³n (pediste ${quantity}); reduce la cantidad o permite repetir.`);
 const ordered=(x,y)=>x.baseTable-y.baseTable||x.baseFactor-y.baseFactor||x.scaleLeft-y.scaleLeft||x.scaleRight-y.scaleRight;
 let chosen;
 if(repeat&&cfg.manner==='ordered')chosen=Array.from({length:quantity},(_,i)=>all.slice().sort(ordered)[i%all.length]);
 else if(exact)chosen=repeat?Array.from({length:quantity},()=>all[rnd(random,0,all.length-1)]):shuffle(all,random).slice(0,quantity);
 else{
  // Reparto equilibrado de la cantidad entre tablas; el sobrante de una tabla agotada pasa a las que aun tienen ejercicios.
  const groups=tables.map(table=>({table,items:shuffle(all.filter(q=>q.baseTable===table),random),taken:0})).filter(group=>group.items.length);
  const share=groups.map(()=>Math.floor(quantity/groups.length));let extra=quantity-share.reduce((sum,value)=>sum+value,0);
  const order=extra>0?shuffle(groups.map((_,index)=>index),random):[];for(let i=0;i<extra;i++)share[order[i%order.length]]++;
  chosen=[];
  if(repeat){groups.forEach((group,index)=>{for(let i=0;i<share[index];i++)chosen.push(group.items[rnd(random,0,group.items.length-1)]);});}
  else{
   let left=quantity;groups.forEach((group,index)=>{const take=Math.min(share[index],group.items.length);for(let i=0;i<take;i++)chosen.push(group.items[group.taken++]);left-=take;});
   while(left>0){const open=groups.filter(group=>group.taken<group.items.length);if(!open.length)break;for(const group of shuffle(open,random)){if(left<=0)break;chosen.push(group.items[group.taken++]);left--;}}
  }
  if(groups.length>1)chosen=shuffle(chosen,random);
 }
 if(cfg.manner==='ordered'&&!repeat)chosen.sort(ordered);
 return chosen.map(q=>({...q,questionId:randomUUID(),op:OP_SYMBOLS.mult}));
}
function divisionCapacity(divisors,min,max,mode,allowZero=false){let exact=0,total=0;for(const d of divisors){if(d<1)continue;const lo=allowZero?min:Math.max(min,d);if(lo>max)continue;total+=max-lo+1;exact+=Math.floor(max/d)-Math.floor((lo-1)/d);}return mode==='exact'?exact:mode==='remainder'?total-exact:total;}
function generateDivision(cfg,quantity,repeat,random){
 const [minDividend,maxDividend]=digitRange(int(cfg.dividendDigits,int(cfg.digits,2))),allowZero=cfg.allowZeroQuotient===true;
 let divisors;if(cfg.divisorMode==='digits'){const [min,max]=digitRange(int(cfg.divisorDigits,1));divisors=Array.from({length:max-min+1},(_,i)=>min+i);}else divisors=[...new Set(cfg.divisors||cfg.tables||[])];
 divisors=divisors.filter(d=>Number.isInteger(d)&&d>=1&&d<=maxDividend);const mode=cfg.remainderMode||'exact',capacity=divisionCapacity(divisors,minDividend,maxDividend,mode,allowZero);
 if(!capacity)throw Error('DivisiÃ³n: no hay divisiones que cumplan las cifras, divisores y condiciÃ³n de residuo (el dividendo debe ser al menos el divisor).');
 const exactCount=divisionCapacity(divisors,minDividend,maxDividend,'exact',allowZero),remainderCount=divisionCapacity(divisors,minDividend,maxDividend,'remainder',allowZero);
 const lowFor=d=>allowZero?minDividend:Math.max(minDividend,d);
 // Divisores que admiten al menos un dividendo con residuo distinto de cero dentro del rango.
 const remainderDivisors=divisors.filter(d=>{const lo=lowFor(d);return d>1&&lo<=maxDividend&&(maxDividend-lo+1)-(Math.floor(maxDividend/d)-Math.floor((lo-1)/d))>0;});
 const exactDivisors=divisors.filter(x=>Math.floor(maxDividend/x)>=Math.ceil(lowFor(x)/x)&&Math.floor(maxDividend/x)>=1);
 const createExact=()=>{const d=exactDivisors[rnd(random,0,exactDivisors.length-1)],qmin=Math.max(1,Math.ceil(lowFor(d)/d)),qmax=Math.floor(maxDividend/d),q=rnd(random,qmin,qmax);return {a:q*d,b:d,answer:q,remainder:0,table:d,divisor:d};};
 const createRemainder=()=>{const d=remainderDivisors[rnd(random,0,remainderDivisors.length-1)],lo=lowFor(d);let dividend=rnd(random,lo,maxDividend);if(dividend%d===0)dividend=dividend+1<=maxDividend?dividend+1:dividend-1;return {a:dividend,b:d,answer:Math.floor(dividend/d),remainder:dividend%d,table:d,divisor:d};};
 let questions;
 if(mode==='mixed'){
  const counts=balancedMixedCounts(quantity,exactCount,remainderCount,repeat,random);
  const exact=counts.direct?uniqueTake('div',counts.direct,repeat,createExact,random,exactCount):[];
  const withRemainder=counts.other?uniqueTake('div',counts.other,repeat,createRemainder,random,remainderCount):[];
  questions=shuffle([...exact,...withRemainder],random);
 }else questions=uniqueTake('div',quantity,repeat,mode==='exact'?createExact:createRemainder,random,repeat?quantity:capacity);
 questions=questions.map(q=>({...q,dividend:q.a,op:OP_SYMBOLS.div})); if(cfg.manner==='ordered')questions.sort((a,b)=>a.divisor-b.divisor||a.dividend-b.dividend);
 return questions;
}
function generateArithmeticOperation(op,cfg,quantity,repeat,random,operationsMode=false){
  const digitsA=int(cfg.simpleDigits===false?cfg.digitsA:cfg.digits,int(cfg.digits,1)),digitsB=int(cfg.simpleDigits===false?cfg.digitsB:cfg.digits,int(cfg.digits,1));
  const [amin,amax]=digitRange(digitsA),[bmin,bmax]=digitRange(digitsB);
  const mode=op==='add'?(cfg.carryMode||'both'):(cfg.borrowMode||cfg.carryMode||'both');
  if(operationsMode&&mode==='both')return generateBalancedMixedArithmetic(op,cfg,quantity,repeat,random,digitsA,digitsB).map(q=>({...q,table:q.a,op:OP_SYMBOLS[op]}));
 let capacity=Number.POSITIVE_INFINITY;
  if(op==='add'&&digitsA===1&&digitsB===1){const mode=cfg.carryMode||'both';capacity=mode==='direct'?36:mode==='carry'?45:81;}
  if(op==='sub'){
   const mode=cfg.borrowMode||cfg.carryMode||'both';
   if(digitsA<digitsB)capacity=0;
   else {
    const total=digitsA===digitsB?((amax-amin+1)*(amax-amin+2))/2:(amax-amin+1)*(bmax-bmin+1);
    const direct=45*55**(digitsB-1)*(digitsA===digitsB?1:9*10**(digitsA-digitsB-1));
    capacity=mode==='direct'?direct:mode==='borrow'?total-direct:total;
   }
  }
  if(capacity===0&&op==='sub'&&(cfg.borrowMode||cfg.carryMode)==='borrow')throw Error('Resta de una cifra: no existen resultados no negativos con prÃƒÂ©stamo.');
 return uniqueTake(op,quantity,repeat,()=>makeArithmetic(op,cfg,random),random,capacity).map(q=>({...q,table:q.a,op:OP_SYMBOLS[op]}));
}
 function generateVerticalMultiplication(cfg,quantity,repeat,random){
  const multiplicandDigits=int(cfg.multiplicandDigits,0),multiplierDigits=int(cfg.multiplierDigits,0);
  const capacity=9*10**(multiplicandDigits-1)*9*10**(multiplierDigits-1);
  return uniqueTake('mult',quantity,repeat,()=>{
   const a=numberFromDigits(randomDigits(multiplicandDigits,random)),b=numberFromDigits(randomDigits(multiplierDigits,random));
   return {a,b,answer:a*b,table:a};
  },random,capacity).map(question=>({...question,op:OP_SYMBOLS.mult}));
 }
function generateDistributedOperation(op,cfg,repeat,random){
 const rows=[],entries=Object.entries(cfg.digitQuantities||{}).sort(([left],[right])=>{const [la,lb]=left.split('x').map(Number),[ra,rb]=right.split('x').map(Number);return la-ra||lb-rb;});for(const [key,rawQuantity] of entries){const quantity=Number(rawQuantity)||0;if(!quantity)continue;const [digitsA,digitsB]=key.split('x').map(Number);let batch;
  if(op==='mult')batch=generateVerticalMultiplication({...cfg,multiplicandDigits:digitsA,multiplierDigits:digitsB},quantity,repeat,random);
  else if(op==='div')batch=generateDivision({...cfg,dividendDigits:digitsA,divisorDigits:digitsB,divisorMode:'digits'},quantity,repeat,random);
  else batch=generateArithmeticOperation(op,{...cfg,simpleDigits:false,digitsA,digitsB},quantity,repeat,random,true);
  rows.push(...batch);
 }return rows;
}
 function generateMathQuestions(configuration={},random=Math.random){
 const pairs=selectedOperations(configuration),repeat=configuration.repeat===true,byOperation=new Map();
 for(const [op,cfg] of pairs){const quantity=operationQuantity(op,cfg,!configuration.enabledOperations,configuration.total||1),allowRepeat=repeat||cfg.repeat===true;let rows;
  if(configuration.operationsMode&&cfg.digitQuantities&&typeof cfg.digitQuantities==='object')rows=generateDistributedOperation(op,cfg,allowRepeat,random);
  else if(op==='mult')rows=configuration.operationsMode&&cfg.mode==='vertical'?generateVerticalMultiplication(cfg,quantity,allowRepeat,random):generateMultiplication(cfg,quantity,allowRepeat,random);
  else if(op==='div')rows=generateDivision(cfg,quantity,allowRepeat,random);
  else rows=generateArithmeticOperation(op,cfg,quantity,allowRepeat,random,configuration.operationsMode===true);
  byOperation.set(op,rows);
 }
 let questions=[];const order=Array.isArray(configuration.operationOrder)?configuration.operationOrder:OPS;for(const op of order)if(byOperation.has(op))questions.push(...byOperation.get(op));for(const [op,rows] of byOperation)if(!order.includes(op))questions.push(...rows);
 if(configuration.order==='random')questions=shuffle(questions,random);return questions;
}
const GENERIC_KEYWORD_DISTRACTORS=['en total','quedan','grupos iguales','cada uno','diferencia','producto','repartir','juntar','veces','quitar','agregar','dividir','sumar','restar','faltan','perdio'];
// Cuatro opciones barajadas con EXACTAMENTE una palabra clave correcta; los distractores no son palabras clave del problema ni aparecen en el enunciado.
function buildKeywordChoices(item,random,pool=[]){
 const text=normalizeText(item.problem||item.text||''),keywords=(item.keywords||[]).filter(Boolean),keywordNorms=keywords.map(normalizeText);
 if(!keywords.length)throw Error(`Problemas: el problema ${item.id||''} no tiene palabras clave.`);
 const present=keywords.filter(keyword=>hasPhrase(text,keyword)),correct=(present.length?present:keywords)[rnd(random,0,(present.length||keywords.length)-1)];
 const seen=new Set(keywordNorms),distractors=[];
 for(const candidate of shuffle([...GENERIC_KEYWORD_DISTRACTORS,...pool],random)){
  const norm=normalizeText(candidate);if(!norm||seen.has(norm)||hasPhrase(text,candidate)||keywordNorms.some(keyword=>hasPhrase(norm,keyword)||hasPhrase(keyword,candidate)))continue;
  seen.add(norm);distractors.push(candidate);if(distractors.length===3)break;
 }
 if(distractors.length<3)throw Error(`Problemas: no hay suficientes opciones incorrectas para el problema ${item.id||''}.`);
 return shuffle([correct,...distractors],random);
}
function generateConfiguredQuestions(configuration={},random=Math.random){
 const modes=Array.isArray(configuration.modes)?configuration.modes:null;
 if(!modes){validateMathConfiguration(configuration);return generateMathQuestions(configuration,random);}
 validateMathConfiguration(configuration);
 const blocks=[];
 for(const mode of ['individual','operations'])if(modes.includes(mode)){
  let scoped;
  if(mode==='individual'){scoped={...configuration};delete scoped.modes;delete scoped.operationsModeConfig;delete scoped.problemConfig;}
  else scoped={...(configuration.operationsModeConfig||{}),answerMode:'write',operationsMode:true};
  const generated=mode==='individual'?[...generateMathQuestions(scoped,random),...generateNumberSenseQuestions(configuration.numberSenseConfig,random)]:generateMathQuestions(scoped,random);
  blocks.push(generated.map(question=>({...question,questionMode:mode})));
 }
 if(modes.includes('problems')){
  const config=configuration.problemConfig;
  let bank=[];try{bank=readProblemBank();}catch(_){}
  const pool=[...new Set(bank.flatMap(item=>item.keywords||[]))];
  let chosen;
  if(config.selectionMode==='selected')chosen=selectedProblemRecords(config);
  else{const available=bank.filter(item=>config.operations.includes(item.op));if(available.length<Number(config.count))throw Error(`Problemas: solo hay ${available.length} enunciados disponibles para las operaciones seleccionadas y la prueba pide ${Number(config.count)}; reduce la cantidad o agrega problemas al banco.`);chosen=shuffle(available,random).slice(0,Number(config.count));}
  blocks.push(chosen.map(item=>{const answer=item.op==='+'?item.a+item.b:item.op==='\u2212'?item.a-item.b:item.op==='\u00d7'?item.a*item.b:Math.floor(item.a/item.b);return {...item,questionId:randomUUID(),questionMode:'problems',problemKind:config.kind,answerMode:config.answerMode||'options',...(config.kind==='keywords'?{choices:buildKeywordChoices(item,random,pool)}:{choices:undefined}),problemId:item.id,table:item.op==='\u00f7'?item.b:item.a,b:item.b,answer,_divA:item.op==='\u00f7'?item.a:null,_remainder:item.op==='\u00f7'?item.a%item.b:0};}));
 }
 let questions=blocks.flat();if(configuration.order==='random')questions=shuffle(questions,random);return questions;
}
function generateNumberSenseQuestions(config={},random=Math.random){
 if(!config||!Array.isArray(config.activities)||!config.digitQuantities)return [];
 if(Array.isArray(config.frozenQuestions))return config.frozenQuestions.map(question=>({...question,questionId:randomUUID()}));
 const questions=[];
 for(const activity of ['number-writing','number-reading'])if(config.activities.includes(activity)){
  const levels=config.digitQuantities[activity]||{};
  for(let digits=1;digits<=6;digits++){
   const quantity=Number(levels[digits])||0;if(!quantity)continue;
   const min=digits===1?0:10**(digits-1),max=10**digits-1;
   // Sin reemplazo mientras la cantidad quepa en el dominio; si lo excede (solo configuraciones legadas) se reinicia el ciclo.
   const domainSize=max-min+1;let values=[];
   while(values.length<quantity){
    const need=Math.min(domainSize,quantity-values.length);
    if(domainSize<=5000)values.push(...shuffle(Array.from({length:domainSize},(_,index)=>min+index),random).slice(0,need));
    else{const picked=new Set();while(picked.size<need)picked.add(rnd(random,min,max));values.push(...picked);}
   }
   for(const value of values){
    const words=numberToSpanish(value);
    questions.push({questionId:randomUUID(),op:'N',activityMode:activity,numberSense:true,useVoice:config.useVoice===true,numberValue:value,prompt:activity==='number-writing'?words:value.toLocaleString('es-MX'),answer:activity==='number-writing'?value:words,digitLevel:digits});
   }
  }
 }
 return questions;
}
function publicQuestion(q){const prompt=q.prompt||q.problem||`${q.a} ${q.op} ${q.b}`,view={questionId:q.questionId,op:q.op,a:q.a,b:q.b,text:prompt};if(q.numberSense===true)view.prompt=prompt;if(q.questionMode)view.questionMode=q.questionMode;if(q.activityMode)view.activityMode=q.activityMode;if(q.numberSense===true){view.numberSense=true;view.useVoice=q.useVoice===true;}if(Number.isInteger(q.digitLevel))view.digitLevel=q.digitLevel;if(q.problemKind)view.problemKind=q.problemKind;if(q.answerMode)view.answerMode=q.answerMode;if(q.choices&&q.problemKind===undefined)view.choices=clone(q.choices);if(q.problemId)view.problemId=q.problemId;if(Number.isInteger(q.difficulty))view.difficulty=q.difficulty;if(q.table!==undefined)view.table=q.table;return view;}
function publicQuestions(questions){return (questions||[]).map(publicQuestion);}
function scoreFor(correct,multiplier=1){return Math.max(0,correct)*Math.max(1,int(multiplier,1));}
// Modo Seleccionar: el alumno toca una palabra del enunciado; vale si forma parte de una palabra clave (p. ej. "total" en "en total").
function tappedKeywordMatches(question,answer){
 const words=value=>normalizeText(value).replace(/[^a-z0-9]+/g,' ').trim(),tapped=words(answer);
 if(!tapped)return false;
 const tokens=String(question.problem||question.prompt||'').split(/\s+/).map(words),keywords=new Set((question.keywords||[]).map(words).filter(Boolean));
 return tokens.some((_,start)=>tokens.slice(start,start+6).some((__,length)=>{const span=tokens.slice(start,start+length+1);return span.includes(tapped)&&keywords.has(span.filter(Boolean).join(' '));}));
}
function answerQuestion(question,answer){
 if(question.questionMode==='problems'){
  const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');
  const operationMatches=value=>{const source=String(value??'').trim(),symbols={'+':['+'],'\u2212':['\u2212','-'],'\u00d7':['\u00d7'],'\u00f7':['\u00f7']};if((symbols[question.op]||[]).includes(source))return true;const raw=normalize(source),labels={'+':['suma','sumar','adicion'],'\u2212':['resta','restar','sustraccion'],'\u00d7':['x','multiplicacion','multiplicar'],'\u00f7':['division','dividir']};return !!raw&&(labels[question.op]||[]).some(alias=>normalize(alias)===raw);};
  if(question.problemKind==='keywords')return (question.keywords||[]).some(keyword=>normalize(keyword)===normalize(answer))||((question.answerMode||'options')==='options'&&tappedKeywordMatches(question,answer));
  if(question.problemKind==='operation')return operationMatches(answer);
  if(question.problemKind==='complete')return !!answer&&typeof answer==='object'&&operationMatches(answer.operation)&&Number(answer.value)===Number(question.answer);
 }
 if(question.numberSense===true||['number-writing','number-reading'].includes(question.activityMode)){
  const expected=Number(question.numberValue);if(!Number.isInteger(expected)||expected<0||expected>999999)return false;
  if(question.activityMode==='number-writing'){const raw=String(answer??'').trim();return /^\d+$/.test(raw)&&Number(raw)===expected;}
  if(question.activityMode==='number-reading'){
   const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-MX').replace(/[^a-z]+/g,' ').trim().replace(/\s+/g,' ');
   return normalize(answer)===normalize(numberToSpanish(expected));
  }
  return false;
 }
 if(question.op==='\u00f7'&&question.remainder!==undefined&&question.remainder>0){const match=String(answer??'').trim().match(/^(\d+)\s*(?:r|residuo|resto|,|\+)\s*(\d+)$/i);if(!match)return false;return Number(match[1])===question.answer&&Number(match[2])===question.remainder;}
 const numeric=typeof answer==='number'?answer:(typeof answer==='string'&&answer.trim()!==''?Number(answer):NaN);if(!Number.isFinite(numeric))throw Error('respuesta invalida');return numeric===question.answer;
}
module.exports={generateConfiguredQuestions,generateNumberSenseQuestions,publicQuestion,publicQuestions,answerQuestion,scoreFor,clone,shuffle,validateMathConfiguration,totalQuestionCount,selectedOperations,selectedProblemRecords,MAX_QUESTIONS};
