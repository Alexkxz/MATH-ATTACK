'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {startTestServer}=require('./server-test-utils');

async function main(){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'math-attack-number-language-'));
  const previousDataPath=process.env.MATH_ATTACK_DATA_PATH;
  process.env.MATH_ATTACK_DATA_PATH=dataDir;
  let server,browser;
  try{
    server=await startTestServer({waitPath:'/api/ranking/avatars'});
    browser=await chromium.launch();
    const page=await browser.newPage();
    await page.goto(`${server.baseUrl}/math-attack.html`,{waitUntil:'domcontentloaded'});

    const language=await page.evaluate(()=>{
      const accepted=[
        ['cero',0],['dieciséis',16],['dieciseis',16],['veintidós',22],['veintidos',22],
        ['veintiún mil',21000],['veintiun mil',21000],['veintitrés mil',23000],['veintitres mil',23000],
        ['treinta y un mil',31000],['ciento un mil',101000],['ciento un mil uno',101001],
      ].map(([text,expected])=>({text,expected,actual:spanishWrittenNumberToNumber(text)}));
      const rejected=['','5','cinco basura','cincuenta de manzanas','y cinco','cinco seis','cero cinco','un millón','cinco más tres','respuesta cinco','cinco respuesta']
        .map(text=>({text,actual:spanishWrittenNumberToNumber(text)}));
      const spelling=[21000,21001,31000,101000,121000].map(value=>({value,text:numberToSpanish(value)}));
      let roundTripMismatch=null;
      for(let value=0;value<=999999;value++){
        const spoken=numberToSpanish(value),parsed=spanishWrittenNumberToNumber(spoken);
        if(parsed!==value){roundTripMismatch={value,spoken,parsed};break;}
      }
      workspaceDynamicState={mode:'solo',type:'levelup',numberMode:'number-writing',numberConfig:{digits:1,count:20}};
      const questions=buildNumberSenseQuestions();
      const distribution=Object.fromEntries(Array.from({length:10},(_,digit)=>[digit,questions.filter(question=>question.numberValue===digit).length]));
      return {accepted,rejected,spelling,roundTripMismatch,questionCount:questions.length,distribution};
    });

    language.accepted.forEach(item=>assert.equal(item.actual,item.expected,`Debe aceptar forma correcta ${item.text}`));
    language.rejected.forEach(item=>assert.equal(item.actual,null,`Debe rechazar respuesta no canónica ${JSON.stringify(item.text)}`));
    assert.deepEqual(language.spelling,[
      {value:21000,text:'veintiún mil'},
      {value:21001,text:'veintiún mil uno'},
      {value:31000,text:'treinta y un mil'},
      {value:101000,text:'ciento un mil'},
      {value:121000,text:'ciento veintiún mil'},
    ],'La apócope de uno antes de mil debe respetarse');
    assert.equal(language.roundTripMismatch,null,'Todas las cantidades del rango deben conservar ida y vuelta canónica 0–999999');
    assert.equal(language.questionCount,20,'La prueba de balance debe producir 20 preguntas');
    assert.deepEqual(Object.values(language.distribution),Array(10).fill(2),'Cada cifra del nivel 1 aparece exactamente dos veces');
    console.log('OK: parser estricto, tildes opcionales, apócope antes de mil, ida y vuelta 0–999999 y distribución equilibrada de 20 preguntas.');
  }finally{
    if(browser)await browser.close();
    if(server?.server){server.server.kill('SIGINT');if(server.server.exitCode===null)await new Promise(resolve=>server.server.once('exit',resolve));}
    if(previousDataPath===undefined)delete process.env.MATH_ATTACK_DATA_PATH;else process.env.MATH_ATTACK_DATA_PATH=previousDataPath;
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
