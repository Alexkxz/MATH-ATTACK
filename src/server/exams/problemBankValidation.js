'use strict';

const OPERATIONS=['+','\u2212','\u00d7','\u00f7'];
const OPERATION_CLUES={
 '+':['suma','sumar','juntar','juntan','juntaron','agregar','agregan','agregaron','anadir','recibir','recibio','recibieron','en total','mas'],
 '\u2212':['resta','restar','quedan','quedo','faltan','diferencia','menos','perdio','perdieron','quitar','quitaron','regalo','regalaron','gasto','gastaron'],
 '\u00d7':['multiplicacion','multiplicar','veces','por cada','cada uno','cada una','grupos iguales','producto'],
 '\u00f7':['division','dividir','repartir','repartieron','distribuir','distribuyeron','por partes iguales','entre grupos','a cada grupo'],
};
const SMALL=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciseis','diecisiete','dieciocho','diecinueve'];
const SPECIAL_TWENTIES={20:'veinte',21:'veintiuno',22:'veintidos',23:'veintitres',24:'veinticuatro',25:'veinticinco',26:'veintiseis',27:'veintisiete',28:'veintiocho',29:'veintinueve'};
const TENS={30:'treinta',40:'cuarenta',50:'cincuenta',60:'sesenta',70:'setenta',80:'ochenta',90:'noventa'};
const HUNDREDS={200:'doscientos',300:'trescientos',400:'cuatrocientos',500:'quinientos',600:'seiscientos',700:'setecientos',800:'ochocientos',900:'novecientos'};

function normalize(value){return String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es-MX').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
function hasPhrase(haystack,needle){const normalizedNeedle=normalize(needle);if(!normalizedNeedle)return false;const pattern=normalizedNeedle.split(' ').map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+');return new RegExp(`(?:^|[^a-z0-9])${pattern}(?=$|[^a-z0-9])`,'u').test(haystack);}
function underHundred(number){if(number<20)return SMALL[number];if(number<30)return SPECIAL_TWENTIES[number];const ten=Math.floor(number/10)*10,unit=number%10;return unit?`${TENS[ten]} y ${SMALL[unit]}`:TENS[ten];}
function underThousand(number){if(number<100)return underHundred(number);if(number===100)return 'cien';const hundred=Math.floor(number/100)*100,rest=number%100;return `${hundred===100?'ciento':HUNDREDS[hundred]}${rest?` ${underHundred(rest)}`:''}`;}
function numberToSpanish(number){if(number<1000)return underThousand(number);const thousands=Math.floor(number/1000),rest=number%1000;const prefix=thousands===1?'mil':`${underThousand(thousands).replace(/uno$/,'un')} mil`;return `${prefix}${rest?` ${underThousand(rest)}`:''}`;}
function numberWordForms(number){const canonical=numberToSpanish(number),forms=new Set([canonical]);if(canonical==='cien')forms.add('ciento');if(canonical.endsWith('uno')){forms.add(canonical.slice(0,-3)+'un');forms.add(canonical.slice(0,-3)+'una');}if(canonical.includes('uno mil'))forms.add(canonical.replace('uno mil','un mil'));return [...forms];}
function numberMentioned(normalizedText,number){const digitPattern=new RegExp(`(?:^|[^0-9])${number}(?=$|[^0-9])`,'u');if(digitPattern.test(normalizedText))return true;return numberWordForms(number).some(form=>hasPhrase(normalizedText,form));}
function operationClues(normalizedText){return OPERATIONS.filter(operation=>OPERATION_CLUES[operation].some(clue=>hasPhrase(normalizedText,clue)));}
function calculate(op,a,b){if(op==='+')return a+b;if(op==='\u2212')return a-b;if(op==='\u00d7')return a*b;if(op==='\u00f7')return {quotient:Math.floor(a/b),remainder:a%b};return null;}

function analyzeProblemDraft(input={}){
 const errors=[],warnings=[];
 const problem=String(input.problem||'').trim(),op=String(input.op||''),a=input.a===''||input.a==null?NaN:Number(input.a),b=input.b===''||input.b==null?NaN:Number(input.b),difficulty=Number(input.difficulty);
 const keywords=String(input.keyword||'').split(/[,;\n]/).map(value=>value.trim()).filter(Boolean);
 if(!problem)errors.push('Escribe el enunciado.');
 else if(problem.length>1000)errors.push('El enunciado no puede superar 1000 caracteres.');
 if(!keywords.length||keywords.length>4||keywords.some(keyword=>keyword.length>80)||new Set(keywords.map(normalize)).size!==keywords.length)errors.push('Escribe entre una y cuatro palabras clave distintas, de hasta 80 caracteres cada una.');
 if(!OPERATIONS.includes(op))errors.push('Selecciona una operación válida.');
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<0||a>999999||b>999999)errors.push('Los operandos deben ser enteros entre 0 y 999999.');
 if(!Number.isInteger(difficulty)||difficulty<1||difficulty>5)errors.push('Selecciona un nivel del 1 al 5.');
 if(OPERATIONS.includes(op)&&Number.isSafeInteger(a)&&Number.isSafeInteger(b)){
  if(op==='\u2212'&&a<b)errors.push('El minuendo debe ser igual o mayor que el sustraendo.');
  if(op==='\u00f7'&&b===0)errors.push('El divisor debe ser distinto de cero.');
  if(op==='\u00f7'&&b!==0&&a%b!==0)errors.push('La división de problemas del juego debe ser exacta; el residuo no está habilitado en este banco.');
 }
 if(problem){
  const normalizedProblem=normalize(problem);
  if(keywords.length){
   const present=keywords.filter(keyword=>hasPhrase(normalizedProblem,keyword));
   if(!present.length)errors.push('Ninguna palabra clave aparece en el enunciado. Revisa su escritura o selección.');
   else if(present.length<keywords.length)warnings.push(`No aparecen en el enunciado estas palabras clave o sinónimos: ${keywords.filter(keyword=>!present.includes(keyword)).join(', ')}.`);
  }
  if(Number.isSafeInteger(a)&&!numberMentioned(normalizedProblem,a))errors.push(`No encuentro el número ${a} en el enunciado, ni escrito con cifras ni con palabras.`);
  if(Number.isSafeInteger(b)&&!numberMentioned(normalizedProblem,b))errors.push(`No encuentro el número ${b} en el enunciado, ni escrito con cifras ni con palabras.`);
  const clues=operationClues(normalizedProblem);
  if(OPERATIONS.includes(op)){
   if(!clues.length)warnings.push('No detecté una pista textual clara para confirmar la operación; revísala manualmente.');
   else if(!clues.includes(op))warnings.push('Las palabras detectadas podrían indicar otra operación. Revisa la operación elegida.');
   else if(clues.length>1)warnings.push('El enunciado contiene pistas de más de una operación; confirma cuál corresponde.');
  }
  if(!/^[\p{Lu}\d¿¡]/u.test(problem))warnings.push('Revisa el inicio de la redacción: normalmente comienza con mayúscula.');
  if(!/[.!?…]$/.test(problem))warnings.push('Revisa la puntuación final del enunciado.');
  if(/\b([\p{L}]+)\s+\1\b/iu.test(problem))warnings.push('Parece haber una palabra repetida consecutivamente. Revisa la escritura.');
 }
 return {errors,warnings,answer:OPERATIONS.includes(op)&&Number.isSafeInteger(a)&&Number.isSafeInteger(b)?calculate(op,a,b):null,keywords,difficulty};
}

module.exports={OPERATIONS,normalize,hasPhrase,numberToSpanish,numberMentioned,operationClues,calculate,analyzeProblemDraft};
