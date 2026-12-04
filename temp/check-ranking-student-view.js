const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const root = process.cwd();
const out = path.join(root, 'evidence', 'ranking-por-alumno-implementacion-2026-11-26');
fs.mkdirSync(out, { recursive: true });
const rows = [
 {id:1,name:'Marlen Demo',grade:'3° Grado',score:120,correct:8,wrong:2,timeout:0,total:10,pct:80,streak:4,gameMode:'solo',date:'24/11/2026',time:'10:00 AM',tblResults:{'+':{correct:4,wrong:1,timeout:0,total:5},'×':{correct:4,wrong:1,timeout:0,total:5}}},
 {id:2,name:'Marlen Demo',grade:'3° Grado',score:80,correct:5,wrong:5,timeout:0,total:10,pct:50,streak:2,gameMode:'solo',date:'25/11/2026',time:'10:00 AM',tblResults:{'+':{correct:3,wrong:2,timeout:0,total:5},'×':{correct:2,wrong:3,timeout:0,total:5}}},
 {id:3,name:'Ana Muestra',grade:'4° Grado',score:200,correct:9,wrong:1,timeout:0,total:10,pct:90,streak:6,gameMode:'solo',date:'25/11/2026',time:'11:00 AM',tblResults:{'+':{correct:9,wrong:1,timeout:0,total:10}}},
 {id:4,name:'Marlen Demo',grade:'3° Grado',score:300,correct:7,wrong:3,timeout:0,total:10,pct:70,streak:3,gameMode:'solo',date:'26/11/2026',time:'12:00 PM',isExam:true,testTitle:'Evaluación de muestra',tblResults:{'+':{correct:7,wrong:3,timeout:0,total:10}}}
];
const server = http.createServer((req,res)=>{
 const u = new URL(req.url,'http://localhost');
 if (u.pathname==='/api/ranking') {res.writeHead(200,{'content-type':'application/json'}); return res.end(JSON.stringify(rows));}
 if (u.pathname==='/api/ranking/avatars') {res.writeHead(200,{'content-type':'application/json'}); return res.end(JSON.stringify({avatars:{}}));}
 if (u.pathname==='/api/ranking/students') {res.writeHead(200,{'content-type':'application/json'}); return res.end(JSON.stringify({students:[]}));}
 let file;
 if (u.pathname==='/') file=path.join(root,'ranking-ui-build','index.html');
 else if (u.pathname.startsWith('/ranking-assets/')) file=path.join(root,u.pathname.replace('/ranking-assets/','ranking-ui-build/'));
 if (!file || !fs.existsSync(file)) {res.writeHead(404);return res.end('not found');}
 res.writeHead(200,{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}); fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 try {
  const port=server.address().port;
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}`); await page.getByRole('tab',{name:/Por Alumno/}).click();
  await page.getByLabel('Ordenar alumnos por').selectOption('name');
  await page.getByLabel('Vista de alumnos').getByRole('button',{name:'Filas'}).click();
  await page.getByText('Marlen Demo').first().waitFor();
  await page.screenshot({path:path.join(out,'por-alumno-filas-desktop.png'),fullPage:true});
  const tableRows=await page.locator('tbody tr').count();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  if(tableRows!==2||overflow) throw new Error(`Vista filas: registros=${tableRows}, overflow=${overflow}`);
  await page.getByLabel('Vista de alumnos').getByRole('button',{name:'Tarjetas'}).click();
  await page.getByPlaceholder(/Últimas/).fill('1');
  const cards=await page.locator('[data-testid="registered-individual-card"]').count();
  if(cards!==2) throw new Error(`Se esperaba 2 alumnos activos con límite individual, encontrados ${cards}`);
  await page.getByLabel('Vista de alumnos').getByRole('button',{name:'Filas'}).click();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(out,'por-alumno-filas-movil.png'),fullPage:true});
  const mobileOverflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  if(mobileOverflow) throw new Error('La vista filas desborda horizontalmente en m?vil.');
  await page.setViewportSize({width:1440,height:1000});
  await page.reload();
  await page.getByRole('tab',{name:/Por Alumno/}).click();
  if(await page.getByLabel('Vista de alumnos').getByRole('button',{name:'Filas'}).getAttribute('aria-pressed')!=='true') throw new Error('La preferencia de filas no persistió tras recargar.');
  await page.getByLabel(/Últimos resultados por alumno/).fill('');
  await page.getByLabel(/mode/i).selectOption('exam').catch(async()=>{
   await page.locator('select').filter({has:page.locator('option[value="exam"]')}).selectOption('exam');
  });
  if(!(await page.getByText(/pruebas oficiales, mostrados por separado/i).count())) throw new Error('No aparece aviso de separación para pruebas.');
  if(await page.locator('tbody tr').count()!==1) throw new Error('La tabla de pruebas mezcló resultados de partidas.');
  await page.screenshot({path:path.join(out,'por-alumno-pruebas-separadas.png'),fullPage:true});
  if(errors.length) throw new Error(`Errores UI: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ok:true,tableRows,activeStudentCards:cards,rememberedView:'filas',examRows:1,overflow,errors,screenshots:out},null,2));
 } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
