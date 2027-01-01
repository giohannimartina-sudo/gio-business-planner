'use strict';
// Real browser integration test. No production URL, cloud credentials, or real records.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const zlib=require('node:zlib');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');

const root=path.resolve(__dirname,'../..');
const publicRoot=path.join(root,'public');
const source=fs.readFileSync(path.join(root,'app/page.jsx'),'utf8');
const start=source.indexOf('const enhancePlanner = useCallback(');
assert.ok(start>=0,'Planner iframe loader not found');
const loaderStart=start+'const enhancePlanner = useCallback('.length;
const loaderEnd=source.indexOf('}, []);',loaderStart);
assert.ok(loaderEnd>loaderStart,'Planner iframe loader end not found');
const loader=source.slice(loaderStart,loaderEnd+1);
new Function('return ('+loader+')'); // parse unchanged application loader
const shell='<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GIO CI</title><body style="margin:0"><script src="/__test-shell.js"></script><iframe title="GIO Business Planner PRO" src="/planner.html" onload="enhancePlanner(event)" style="width:100%;height:100vh;border:0;display:block"></iframe></body></html>';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};
const apiAttempts=[];
const server=http.createServer((req,res)=>{
 let pathname;
 try{pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)}catch{res.writeHead(400).end();return}
 // An explicit guard at the server: no cloud APIs are ever executed.
 if(pathname.startsWith('/api/')){
  apiAttempts.push({method:req.method,path:pathname});
  res.writeHead(401,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error:'CI: cloud is uitgeschakeld',readOnly:true}));return;
 }
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return}
 // The actual iframe loader is extracted unchanged from app/page.jsx.
 // Only the Next.js wrapper and cloud API endpoints are replaced by this loopback harness.
 const headers={'Cache-Control':'no-store','Content-Security-Policy':"connect-src 'self'"};
 if(pathname==='/'){res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8'}).end(shell);return}
 if(pathname==='/__test-shell.js'){res.writeHead(200,{...headers,'Content-Type':'text/javascript; charset=utf-8'}).end('const enhancePlanner = '+loader+';');return}
 const file=path.resolve(publicRoot,'.'+pathname);
 if(!file.startsWith(publicRoot+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 res.writeHead(200,{...headers,'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});

// Independently generated, valid non-sensitive binary fixtures (>50,000 data-URI characters).
function samplePdf(repeats=1000){
 const stream='BT /F1 14 Tf 50 760 Td (FICTIEVE TESTBON - NIET BOEKEN) Tj ET\n'+('% fixture '+ 'x'.repeat(100)+'\n').repeat(repeats);
 const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];
 let s='%PDF-1.4\n',offsets=[0];
 for(const [i,p] of parts.entries()){offsets.push(Buffer.byteLength(s));s+=(i+1)+' 0 obj\n'+p+'\nendobj\n'}
 const xref=Buffer.byteLength(s);
 s+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(s);
}
function crc32(buf){let c=0xffffffff;for(const byte of buf){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function chunk(type,bytes){const name=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(bytes.length);crc.writeUInt32BE(crc32(Buffer.concat([name,bytes])));return Buffer.concat([len,name,bytes,crc])}
function samplePng(){
 const w=256,h=192,ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;const raw=Buffer.alloc(h*(1+w*3));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=y*(1+w*3)+1+x*3;raw[i]=(x*17+y*13)&255;raw[i+1]=(x+y*5)&255;raw[i+2]=(x^y)&255}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw,{level:0})),chunk('IEND',Buffer.alloc(0))]);
}
const pdf=samplePdf(),png=samplePng();
const filePdf={name:'FICTIEF-testbon.pdf',mimeType:'application/pdf',buffer:pdf};
const filePng={name:'FICTIEF-testfoto.png',mimeType:'image/png',buffer:png};
const dataPdf='data:application/pdf;base64,'+pdf.toString('base64');
const dataPng='data:image/png;base64,'+png.toString('base64');
assert.ok(dataPdf.length>50000&&dataPng.length>50000,'fixtures must exercise compaction');

const modes=[{name:'desktop',viewport:{width:1440,height:900}},{name:'mobiel',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}];
const failures=[];
const passed=[];
let transferBackup=null;
function pass(mode,step){const msg=mode+' | '+step;passed.push(msg);console.log('PASS',msg)}
async function contextFor(profile,mode,origin){
 const context=await chromium.launchPersistentContext(profile,{headless:true,...(process.env.GIO_CHROMIUM_EXECUTABLE?{executablePath:process.env.GIO_CHROMIUM_EXECUTABLE}:{}),acceptDownloads:true,viewport:mode.viewport,isMobile:!!mode.isMobile,hasTouch:!!mode.hasTouch,deviceScaleFactor:mode.deviceScaleFactor||1,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']});
 // All requests beyond the isolated loopback origin are blocked. No cloud login or live server.
 await context.route('**/*',route=>{
  const u=route.request().url();
  return u.startsWith(origin+'/')||u.startsWith('data:')||u.startsWith('blob:')?route.continue():route.abort();
 });
 // Test-only diagnostic: log the exact call chain when an app storage
 // warning is displayed. The original setter still handles every write.
 await context.addInitScript(()=>{
  const desc=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
  if(!desc?.set||!desc.configurable)return;
  Object.defineProperty(Node.prototype,'textContent',{...desc,set(value){
   if(this.id==='gioLocalStorageWarning'&&typeof value==='string'&&value.includes('Opslaan niet bevestigd'))console.warn('GIO_CI_STORAGE_GUARD',new Error('early save').stack);
   return desc.set.call(this,value);
  }});
 });
 return context;
}
function attachDiagnostics(page,mode){
 const errors=[];const dialogs=[];let acceptIncomplete=false,acceptRestore=false,acceptCloudPull=false;
 page.on('pageerror',error=>{const message=String(error.stack||error.message).slice(0,1500);errors.push(message);console.error('GIO_CI_PAGE_ERROR',mode,message)});
 page.on('console',message=>{if(message.text().includes('GIO_CI_STORAGE_GUARD'))console.warn(mode,message.text().slice(0,3000))});
 page.on('dialog',async dialog=>{
  dialogs.push({type:dialog.type(),message:dialog.message().slice(0,250)});
  try{if(dialog.type()==='confirm'&&((acceptIncomplete&&/ONVOLLEDIG/i.test(dialog.message()))||(acceptRestore&&/Herstel de gecontroleerde MASTER-backup lokaal/i.test(dialog.message()))||(acceptCloudPull&&/Cloudversie van .*ophalen/i.test(dialog.message()))))await dialog.accept();else await dialog.dismiss()}catch{}
 });
 return {errors,dialogs,allowIncomplete:()=>{acceptIncomplete=true},disallowIncomplete:()=>{acceptIncomplete=false},allowRestore:()=>{acceptRestore=true},disallowRestore:()=>{acceptRestore=false},allowCloudPull:()=>{acceptCloudPull=true},disallowCloudPull:()=>{acceptCloudPull=false},mode};
}
async function ready(page){
 await page.locator('iframe').waitFor({state:'attached',timeout:15000});
 const locator=page.frameLocator('iframe');
 await locator.locator('#gioBackupStatus008').waitFor({state:'attached',timeout:30000});
 const frame=page.frames().find(f=>f.url().endsWith('/planner.html'));
 assert.ok(frame,'planner frame not loaded');
 const status=await frame.evaluate(async()=>({ok:await window.gioLocalStorageWait(),warning:document.getElementById('gioLocalStorageWarning')?.textContent||''}));
 assert.ok(status.ok,'Browseropslag niet gereed: '+status.warning);
 return frame;
}
async function openSection(frame,id,heading,init){
 // Use the application's own navigation functions for both viewport sizes.
 await frame.evaluate(({id,heading,init})=>{
  if(typeof window.gioApprovedGo==='function')window.gioApprovedGo(id);
  else {
   const buttons=[...document.querySelectorAll('aside nav button')];
   const button=buttons.find(b=>b.textContent.includes(heading))||buttons[0];
   window.show(id,button);
  }
  if(init)window[init]?.();
 },{id,heading,init});
 await frame.locator('#'+id).waitFor({state:'visible',timeout:8000});
}
async function storageReady(frame){
 const s=await frame.evaluate(async()=>({ok:await window.gioLocalStorageWait(),message:document.getElementById('gioLocalStorageWarning')?.textContent||''}));
 assert.ok(s.ok,'Volledige opslag niet bevestigd: '+s.message);
}
async function seed(frame,mode){
 // This fixture invokes the real local save API, not an IndexedDB mock.
 assert.equal(await frame.evaluate(mode=>{
  const d=window.data;
  d.klanten.push({klantNr:'FICTIEF-CI',naam:'FICTIEF KLANT'});
  d.projecten.push({projectNr:'FICTIEF-CI',naam:'FICTIEF PROJECT',klant:'FICTIEF KLANT',status:'In uitvoering',archived:false});
  d.uren.push({datum:'2026-12-29',klant:'FICTIEF KLANT',project:'FICTIEF PROJECT',start:'09:00',einde:'10:00',uren:1,tarief:35,bedrag:35,notitie:mode});
  return window.save()!==false
 },mode),true);
 await storageReady(frame);
}
async function addMaterial(frame,file,description){
 await openSection(frame,'materialenpro2','Materialen & Deelbetaling PRO','gioMaterialsInit');
 await frame.locator('#materialenpro2 button[onclick="gioMatNew()"]').click();
 // A PRO material record without an explicitly selected project is not a project receipt.
 await frame.locator('#gioMatProject').selectOption('FICTIEF PROJECT');
 await frame.locator('#gioMatClient').selectOption('FICTIEF KLANT');
 await frame.locator('#gioMatSupplier').fill('FICTIEF LEVERANCIER');
 await frame.locator('#gioMatDescription').fill(description);
 await frame.locator('#gioMatAmount').fill('12.34');
 if(file){
  await frame.locator('#gioMatReceipt').setInputFiles(file);
  await frame.waitForFunction(()=>document.querySelector('#gioMatReceiptPreview')?.textContent.includes('FICTIEF-testbon.pdf')||!!document.querySelector('#gioMatReceiptPreview img')?.src.startsWith('data:image/'),null,{timeout:10000});
 }
 await frame.locator('#gioMatForm button[onclick="gioMatSave()"]').click();
 await storageReady(frame);
 assert.ok(await frame.evaluate(description=>window.data.materiaal.some(x=>x.oms===description&&x.project==='FICTIEF PROJECT'&&x.klant==='FICTIEF KLANT'),description),'PRO material must be booked on the selected project');
}
async function addPhoto(frame){
 await openSection(frame,'uitgavenpro2','Uitgaven & Investeringen PRO','gioExpensesInit');
 await frame.locator('#uitgavenpro2 button[onclick="gioExpenseNew()"]').click();
 await frame.locator('#gioExpenseSupplier').fill('FICTIEF LEVERANCIER FOTO');
 await frame.locator('#gioExpenseDescription').fill('FICTIEVE FOTO');
 await frame.locator('#gioExpenseAmount').fill('5.67');
 await frame.locator('#gioExpenseReceipt').setInputFiles(filePng);
 await frame.waitForFunction(()=>document.querySelector('#gioExpenseReceiptPreview img')?.src.startsWith('data:image/png'),null,{timeout:10000});
 await frame.locator('#gioExpenseForm button[onclick="gioExpenseSave()"]').click();
 await storageReady(frame);
}
async function addLegacyPdf(frame){
 // Old records use pdf/pdfNaam, while the actual current PRO forms use
 // bon/bonNaam. Seed one old-shape record through the real save API.
 assert.equal(await frame.evaluate(({bytes,name})=>{
  window.data.materiaal.push({datum:'2026-12-29',project:'FICTIEF PROJECT',lev:'FICTIEF LEGACY',oms:'FICTIEF PDF OUD',bedrag:2.34,pdf:bytes,pdfNaam:name,foto:'',bon:'FICTIEF-NR'});
  return window.save()!==false
 },{bytes:dataPdf,name:filePdf.name}),true);
 await storageReady(frame);
}
function verifyRecords(d,label){
 const mat=d.materiaal.find(x=>(x.omschrijving||x.oms)==='FICTIEVE PDF');
 const photo=d.uitgaven.find(x=>x.omschrijving==='FICTIEVE FOTO');
 const legacy=d.materiaal.find(x=>x.oms==='FICTIEF PDF OUD');
 assert.ok(mat?.bon===dataPdf&&mat.bonNaam===filePdf.name,label+' PRO PDF bytes/name missing');
 assert.ok(photo?.bon===dataPng&&photo.bonNaam===filePng.name,label+' PRO photo bytes/name missing');
 assert.ok(legacy?.pdf===dataPdf&&legacy.pdfNaam===filePdf.name,label+' legacy PDF bytes/name missing');
 assert.ok(d.projecten.some(x=>x.naam==='FICTIEF PROJECT')&&d.uren.some(x=>x.klant==='FICTIEF KLANT'&&x.uren===1),label+' other administration missing');
}
async function verifySaved(frame,label){
 const info=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),compact:JSON.parse(localStorage.getItem('gioTestBetaald'))}));
 verifyRecords(info.active,label+' active');
 verifyRecords(info.full,label+' IndexedDB');
 assert.equal(info.compact.materiaal.find(x=>(x.omschrijving||x.oms)==='FICTIEVE PDF')?.bon,'',label+' compact PDF must not contain large bytes');
 assert.equal(info.compact.uitgaven.find(x=>x.omschrijving==='FICTIEVE FOTO')?.bon,'',label+' compact photo must not contain large bytes');
}
async function exportJson(frame,page){
 await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');
 const downloadPromise=page.waitForEvent('download',{timeout:15000});
 await frame.locator('#dataguardpro').getByRole('button',{name:/Complete export/}).click();
 const dl=await downloadPromise;
 const p=await dl.path();
 assert.ok(p,'No browser download file');
 return {name:dl.suggestedFilename(),data:JSON.parse(fs.readFileSync(p,'utf8'))};
}
async function preparePage(context,origin,mode){
 const page=context.pages()[0]||await context.newPage();
 const diagnostics=attachDiagnostics(page,mode);
 await page.goto(origin+'/',{waitUntil:'load',timeout:20000});
 let frame=await ready(page);
 if(await frame.locator('#loginScreen').isVisible()){
  // The planner's local demo PIN is part of the HTML. Never sign into cloud.
  await frame.locator('#loginPin').fill('1234');
  await frame.locator('#loginScreen button').click();
  await frame.locator('#loginScreen').waitFor({state:'hidden',timeout:5000});
  await storageReady(frame);
 }
 return {page,frame,diagnostics};
}
async function runMode(mode,origin,dir){
 const profile=path.join(dir,mode.name);let context,page,frame,diagnostics,step='initialisatie';
 try{
  context=await contextFor(profile,mode,origin);
  ({page,frame,diagnostics}=await preparePage(context,origin,mode.name));
  const size=await frame.evaluate(()=>({w:innerWidth,mobile:matchMedia('(max-width:800px)').matches}));
  assert.equal(size.mobile,!!mode.isMobile);
  if(mode.isMobile){
   step='mobiele zichtbare PRO-menu, wolkje en snelmenu';
   const records=()=>frame.evaluate(()=>JSON.stringify(['uren','klanten','facturen','offertes','planning','uitgaven','materiaal','projecten','vrijedagen','kmRegistraties','klantBetalingen'].map(k=>window.data[k])));
   const before=await records();
   const more=frame.locator('#gioBottomDock [data-mobile-page="__more"]');const menu=frame.locator('#gioOverlayBody');
   await more.waitFor({state:'visible',timeout:8000});
   await more.click();await menu.waitFor({state:'visible',timeout:8000});
   const secure=menu.getByRole('button',{name:'Cloud Sync & Data PRO'});const guard=menu.getByRole('button',{name:'Stabiliteit & Back-up'});
   assert.equal(await secure.count(),1,'Mobiele menu moet precies één veilige cloudtegel tonen');
   assert.equal(await guard.count(),1,'Mobiele menu moet precies één PRO-back-uptegel tonen');
   await secure.click();await frame.locator('#cloudpro2').waitFor({state:'visible',timeout:8000});assert.equal(await frame.locator('#cloud').isVisible(),false);
   await more.click();await guard.click();await frame.locator('#dataguardpro').waitFor({state:'visible',timeout:8000});
   await frame.locator('#gioMobileTop .gioCloudMini').click();await frame.locator('#cloudpro2').waitFor({state:'visible',timeout:8000});assert.equal(await frame.locator('#cloud').isVisible(),false);
   await frame.locator('#gioMobileFab').click();await secure.click();await frame.locator('#cloudpro2').waitFor({state:'visible',timeout:8000});assert.equal(await frame.locator('#cloud').isVisible(),false);
   await more.click();await menu.getByRole('button',{name:'Back-up / Export'}).click();await frame.locator('#export').waitFor({state:'visible',timeout:8000});
   await frame.locator('#gioBottomDock [data-mobile-page="dashboard"]').click();await frame.locator('#dashboard').waitFor({state:'visible',timeout:8000});
   assert.equal(await records(),before,'Navigeren mag geen administratieve gegevens veranderen');pass(mode.name,step);
  }
  else await frame.locator('aside nav').waitFor({state:'visible',timeout:8000});
  pass(mode.name,'weergave en navigatiescherm');
  step='fictief project en uren';await seed(frame,mode.name);pass(mode.name,step);
  step='grote PDF/foto via formulier';await addMaterial(frame,filePdf,'FICTIEVE PDF');await addPhoto(frame);await addLegacyPdf(frame);await verifySaved(frame,'eerste opslag');pass(mode.name,step);
  step='projectdetails bonnen en project-CSV';
  await openSection(frame,'projecten','Projecten');
  await frame.evaluate(()=>window.renderProjecten());
  await frame.locator('#projectDetailSelect').selectOption('FICTIEF PROJECT');
  const projectBox=frame.locator('#projectDetailsBox');
  const materialTable=projectBox.locator('table').nth(1);
  assert.ok(!(await materialTable.innerText()).includes('data:application/pdf'));
  assert.ok((await materialTable.innerText()).includes('FICTIEF-NR'));
  assert.ok((await materialTable.innerText()).includes('FICTIEF LEVERANCIER'));
  assert.ok(!(await materialTable.innerText()).includes('undefined'));
  assert.equal(await materialTable.getByRole('button',{name:'PDF downloaden'}).count(),2);
  assert.ok((await materialTable.evaluate(el=>el.scrollWidth))<3000,'receipt bytes must not stretch the project table');
  for(const button of await materialTable.getByRole('button',{name:'PDF downloaden'}).all()){
   const [attachment]=await Promise.all([page.waitForEvent('download'),button.click()]);
   assert.equal(createHash('sha256').update(fs.readFileSync(await attachment.path())).digest('hex'),createHash('sha256').update(pdf).digest('hex'));
  }
  const [projectCsv]=await Promise.all([page.waitForEvent('download'),projectBox.getByRole('button',{name:'Project export voor factuur'}).click()]);
  const csv=fs.readFileSync(await projectCsv.path(),'utf8');
  assert.ok(!csv.includes('data:application/pdf')&&csv.includes('FICTIEF-NR')&&csv.includes(filePdf.name)&&csv.includes('FICTIEF LEVERANCIER'));
  await verifySaved(frame,'projectweergave en export wijzigen data niet');
  pass(mode.name,step);
  step='export met echte download';const exported=await exportJson(frame,page);verifyRecords(exported.data,'download');assert.ok(!exported.name.includes('ONVOLLEDIG'),'complete fixture export marked incomplete');if(mode.name==='desktop')transferBackup=exported.data;pass(mode.name,step);
  step='online herladen/serviceworker cache';await frame.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload({waitUntil:'load',timeout:20000});frame=await ready(page);await verifySaved(frame,'online herladen');pass(mode.name,step);
  // Wait for the app's own service worker, not a test network substitute.
  await frame.waitForFunction(async()=>!!navigator.serviceWorker.controller&&!!(await caches.match(new URL('/planner.html',location.origin)))&&!!(await caches.match(new URL('/',location.origin))),null,{timeout:15000});
  step='browserproces sluiten en openen';await context.close();context=await contextFor(profile,mode,origin);({page,frame,diagnostics}=await preparePage(context,origin,mode.name));await verifySaved(frame,'browserherstart');pass(mode.name,step);
  step='offline herladen';await context.setOffline(true);await page.reload({waitUntil:'load',timeout:20000});frame=await ready(page);assert.equal(await frame.evaluate(()=>navigator.onLine),false,'browser not offline');await verifySaved(frame,'offline herladen');pass(mode.name,step);
  step='offline nieuwe boeking bewaren';await addMaterial(frame,null,'FICTIEF OFFLINE EXTRA');await page.reload({waitUntil:'load',timeout:20000});frame=await ready(page);await verifySaved(frame,'offline extra');assert.ok(await frame.evaluate(()=>window.data.materiaal.some(x=>x.oms==='FICTIEF OFFLINE EXTRA')),'new offline booking lost');pass(mode.name,step);
  step='offline export';const offline=await exportJson(frame,page);verifyRecords(offline.data,'offline download');assert.ok(offline.data.materiaal.some(x=>x.oms==='FICTIEF OFFLINE EXTRA'));assert.ok(!offline.name.includes('ONVOLLEDIG'));pass(mode.name,step);
 }catch(e){failures.push(mode.name+' | '+step+' | '+e.message);console.error('FAIL',mode.name,step,e.message);if(diagnostics)console.error('Page errors:',diagnostics.errors.slice(-5),'Dialogs:',diagnostics.dialogs.slice(-5));}
 finally{if(context)await context.close().catch(()=>{})}
}
async function missingNameCase(origin,dir){
 // An independent negative case: a named attachment with zero bytes must never be
 // labelled a complete MASTER export (including the newer PRO bonNaam field).
 let context;
 try{
  context=await contextFor(path.join(dir,'missing'),modes[0],origin);
  const {page,frame,diagnostics}=await preparePage(context,origin,'ontbrekende bon');
  await seed(frame,'ontbrekende bon');
  await frame.evaluate(()=>{window.data.materiaal.push({id:'FICTIEF-MISSING',datum:'2026-12-29',project:'FICTIEF PROJECT',lev:'FICTIEF',oms:'FICTIEF ONTBREKEND',omschrijving:'FICTIEF ONTBREKEND',bedrag:1,bonNaam:'FICTIEF-MISSING.pdf',bon:'',historie:[],doorberekenen:true,kostenType:'Projectmateriaal'});window.save()});
  await storageReady(frame);
  await openSection(frame,'projecten','Projecten');
  await frame.evaluate(()=>window.renderProjecten());
  await frame.locator('#projectDetailSelect').selectOption('FICTIEF PROJECT');
  const cell=frame.locator('#projectDetailsBox table').nth(1).locator('tbody td').nth(3);
  assert.match(await cell.innerText(),/Ontbreekt/);
  assert.equal(await cell.getByRole('button').count(),0);
  assert.equal(await cell.locator('span').getAttribute('title'),'FICTIEF-MISSING.pdf');
  pass('negatief','project toont benoemde ontbrekende bon zonder onbruikbare downloadknop');
  diagnostics.allowIncomplete();
  const exported=await exportJson(frame,page);
  assert.ok(exported.name.includes('ONVOLLEDIG'),'Een PRO bon met bestandsnaam maar zonder inhoud wordt gemarkeerd als complete MASTER-export');
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioLastMasterExport')),null,'Onvolledige export mag geen succesvolle MASTER markeren');
  pass('negatief','ontbrekende PRO-bijlage niet als compleet markeren');
 }catch(e){failures.push('negatief | ontbrekende PRO-bijlage | '+e.message);console.error('FAIL negatief',e.message)}
 finally{if(context)await context.close().catch(()=>{})}
}
// Read the actual browser persistence before and after import preview/cancellation.
// Compare digests rather than dumping attachment contents on a failing assertion.
async function fingerprint(frame){
 const d=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),cache:localStorage.getItem('gioTestBetaald'),legacy:localStorage.getItem('gioBusinessPlannerData'),revision:localStorage.getItem('gioFullSnapshotRevisionV1'),updated:localStorage.getItem('gioPlannerLastUpdate')}));
 return createHash('sha256').update(JSON.stringify(d)).digest('hex');
}
async function importPreview(frame,name,data,inputId='gioMasterFile006'){
 const status=frame.locator('#gioMasterCheck006'),input=frame.locator('#'+inputId);
 await input.setInputFiles([]);
 await input.setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await frame.waitForFunction(name=>{const box=document.getElementById('gioMasterCheck006');return ['ready','invalid'].includes(box?.dataset.state)&&box.textContent.includes(name)},name,{timeout:10000});
 return status;
}
const restoreButton='#gioMasterCheck006 button[onclick="gioSafeMasterRestore007()"]';
function restoreFail(step,msg){failures.push('herstel | '+step+' | '+msg);console.error('FAIL herstel',step,msg)}
async function restoreCase(origin,dir){
 let context,page,frame,diagnostics,step='initialisatie';
 try{
  assert.ok(transferBackup,'No real desktop export available for device-to-device restore');
  context=await contextFor(path.join(dir,'restore-mobile'),modes[1],origin);
  ({page,frame,diagnostics}=await preparePage(context,origin,'herstel mobiel'));
  await seed(frame,'lokale administratie vóór herstel');
  await frame.evaluate(()=>{window.data.projecten.push({naam:'FICTIEF LOKAAL VOOR HERSTEL',klant:'FICTIEF KLANT',status:'In uitvoering'});window.save()});await storageReady(frame);
  await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');
  await frame.locator('#gioMasterFile006').waitFor({state:'attached',timeout:8000});
  const before=await fingerprint(frame);
  step='ongeldige en onvolledige JSON';
  let status=await importPreview(frame,'FICTIEF-ongeldig.json',{onbekend:[]});
  assert.equal(await frame.locator(restoreButton).count(),0,'unrecognized schema must not offer restore');assert.equal(await fingerprint(frame),before);pass('herstel','ongeldig bestand geweigerd zonder gewijzigde opslag');
  await importPreview(frame,'FICTIEF-lege-uren.json',{uren:[]});
  if(await frame.locator(restoreButton).count())restoreFail('gedeeltelijke JSON','een bestand met uitsluitend een lege urenlijst biedt herstel aan van de hele administratie');else pass('herstel','gedeeltelijk bestand zonder administratie afgewezen');
  assert.equal(await fingerprint(frame),before,'preview of partial JSON changed storage');await frame.evaluate(()=>window.gioSafeMasterCancel007());
  const incomplete=structuredClone(transferBackup);const missing=incomplete.materiaal.find(x=>(x.omschrijving||x.oms)==='FICTIEVE PDF');missing.bon='';
  status=await importPreview(frame,'FICTIEF-deelbestand.json',incomplete);const txt=await status.innerText();
  if(!/onvolledig|ontbrekende bijlage|bijlage.*zonder inhoud/i.test(txt))restoreFail('ontbrekende bijlage','importvoorvertoning waarschuwt niet voor een benoemde maar ontbrekende PRO-bon');else pass('herstel','onvolledige bijlage expliciet gemeld');
  assert.equal(await fingerprint(frame),before,'preview of incomplete attachment altered data');
  const incompleteDeclined=page.waitForEvent('dialog',{predicate:d=>d.type()==='confirm'&&/ONVOLLEDIG/i.test(d.message()),timeout:10000});
  await frame.locator(restoreButton).click();await incompleteDeclined;
  assert.equal(await fingerprint(frame),before,'declining missing attachment loss must preserve local administration');pass('herstel','afzonderlijke waarschuwing voor ontbrekende bijlage kan worden geweigerd');
  await frame.evaluate(()=>window.gioSafeMasterCancel007());
  step='echte desktop-export controleren en annuleren';
  status=await importPreview(frame,'FICTIEF-desktop-export.json',transferBackup);assert.equal(await frame.locator(restoreButton).count(),1);assert.equal(await fingerprint(frame),before,'preview changed active data');
  await status.locator('button[onclick="gioSafeMasterCancel007()"]').click();assert.equal(await fingerprint(frame),before,'cancel altered prior administration');
  await importPreview(frame,'FICTIEF-desktop-export-opnieuw.json',transferBackup);
  const declined=page.waitForEvent('dialog',{predicate:d=>d.type()==='confirm',timeout:10000});await frame.locator(restoreButton).click();await declined;assert.equal(await fingerprint(frame),before,'declined restore altered prior administration');pass('herstel','desktop-export gecontroleerd; annuleren en geweigerde bevestiging bewaren lokale gegevens');
  step='geforceerde cachefout tijdens herstel';
  await frame.evaluate(()=>{
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(key==='gioBusinessPlannerData'){Storage.prototype.setItem=original;throw new DOMException('FICTIEVE quota-fout','QuotaExceededError')}return original.call(this,key,value)};
  });
  const failureAlert=page.waitForEvent('dialog',{predicate:d=>d.type()==='alert'&&/Herstel gestopt/i.test(d.message()),timeout:15000});
  diagnostics.allowRestore();await frame.locator(restoreButton).click();const failure=await failureAlert;diagnostics.disallowRestore();
  assert.match(failure.message(),/behouden/i);assert.equal(await fingerprint(frame),before,'partial browser cache write was not rolled back');
  assert.equal(await frame.evaluate(()=>window.gioLocalStorageWait()),true);pass('herstel','echte browser: geforceerde cachefout halverwege herstel laat de oude administratie intact');
  step='bevestigd herstel desktop naar mobiel';
  diagnostics.allowRestore();await Promise.all([frame.waitForNavigation({waitUntil:'load',timeout:20000}),frame.locator(restoreButton).click()]);diagnostics.disallowRestore();frame=await ready(page);
  const restored=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB()}));verifyRecords(restored.active,'restore mobile memory');verifyRecords(restored.full,'restore mobile IndexedDB');assert.ok(!restored.active.projecten.some(x=>x.naam==='FICTIEF LOKAAL VOOR HERSTEL'),'confirmed replace did not replace previous fixture');pass('herstel','desktop-export op apart mobiel browserprofiel hersteld met exacte PDF/foto en uren');
  const rollback=await frame.evaluate(async()=>({previous:(await window.gioReadPreviousMasterRestore())?.data,blocked:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').blocked,pending:localStorage.getItem('gioCloudPendingV027')}));
  assert.ok(rollback.previous?.projecten.some(x=>x.naam==='FICTIEF LOKAAL VOOR HERSTEL'),'previous full snapshot not available');
  assert.equal(rollback.blocked,true);assert.equal(rollback.pending,'1');pass('herstel','vorige lokale versie volledig bewaard en automatische cloudsync gepauzeerd');
  step='na herstel opslaan en herladen';await addMaterial(frame,null,'FICTIEF NA HERSTEL');await page.reload({waitUntil:'load',timeout:20000});frame=await ready(page);await verifySaved(frame,'after restore and new save');assert.ok(await frame.evaluate(()=>window.data.materiaal.some(x=>x.oms==='FICTIEF NA HERSTEL')));pass('herstel','na herstel nieuwe boeking bewaren en opnieuw herladen inclusief alle bijlagen');
  // An import that is larger than two copies of the localStorage quota must not
  // bypass the compact cache protocol. A failed operation must preserve prior data.
  step='grote MASTER-import en foutafhandeling';
  const big=structuredClone(transferBackup);const legacy=big.materiaal.find(x=>x.pdfNaam===filePdf.name);assert.ok(legacy);
  const bigPdf=samplePdf(24000);legacy.pdf='data:application/pdf;base64,'+bigPdf.toString('base64');
  const size=Buffer.byteLength(JSON.stringify(big));assert.ok(size>2800000&&size<4800000,'quota fixture size '+size);
  await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');const beforeBig=await fingerprint(frame);
  await importPreview(frame,'FICTIEF-grote-master.json',big);assert.equal(await fingerprint(frame),beforeBig,'large preview changed data');
  diagnostics.allowRestore();const n=diagnostics.dialogs.length;
  const nav=frame.waitForNavigation({waitUntil:'load',timeout:20000}).then(()=>true,()=>false);
  await frame.locator(restoreButton).click();
  for(let i=0;i<200&&!diagnostics.dialogs.slice(n).some(d=>d.type==='alert');i++)await new Promise(r=>setTimeout(r,50));
  diagnostics.disallowRestore();const result=diagnostics.dialogs.slice(n).find(d=>d.type==='alert');
  assert.ok(result,'large import did not produce a result');
  if(!/correct hersteld/i.test(result.message)){
   const unchanged=await fingerprint(frame)===beforeBig;restoreFail(step,'grote import niet gelukt; eerdere opslag '+(unchanged?'ongeschonden':'DEELS GEWIJZIGD')+'; '+result.message);return;
  }
  assert.ok(await nav,'successful large import did not reload');frame=await ready(page);
  const values=await frame.evaluate(async()=>({active:window.data.materiaal.find(x=>x.pdfNaam==='FICTIEF-testbon.pdf')?.pdf,stored:(await window.gioLoadIndexedDB())?.materiaal.find(x=>x.pdfNaam==='FICTIEF-testbon.pdf')?.pdf,cache:JSON.parse(localStorage.getItem('gioTestBetaald')).materiaal.find(x=>x.pdfNaam==='FICTIEF-testbon.pdf')?.pdf}));
  assert.ok(values.active===legacy.pdf&&values.stored===legacy.pdf,'large original bytes lost');assert.equal(values.cache,'','large cache must stay compact');pass('herstel','grote PDF boven dubbele cachequota volledig hersteld in IndexedDB');
 }catch(e){restoreFail(step,e.message);if(diagnostics)console.error('Restore diagnostics:',JSON.stringify(diagnostics.dialogs.slice(-5)));}
 finally{if(context)await context.close().catch(()=>{})}
}
// A profile with the exact two old record schemas in one key recreates
// the owner's screenshot. Real browser checks preserve its payload & download.
async function historyCase(origin,dir){
 let context,step='initialisatie';
 try{
  context=await contextFor(path.join(dir,'mixed-history'),modes[0],origin);
  let {page,frame}=await preparePage(context,origin,'gemengde back-uphistorie');
  await seed(frame,'FICTIEF BACK-UPHISTORIE');
  step='oude gemengde opslag voorbereiden';
  const original=await frame.evaluate(({bytes,name})=>{
   const d=JSON.parse(JSON.stringify(window.data));d.materiaal.push({project:'FICTIEF PROJECT',pdfNaam:name,pdf:bytes});
   const auto={id:'1700000000000',createdAt:'2026-12-29T19:00:00.000Z',reason:'FICTIEF OUDE AUTOMATISCHE BACK-UP',version:'MOBILE DEV 016',counts:{projecten:1,klanten:1},data:d};
   const meta={at:'2026-12-29T19:05:00.000Z',records:3,file:'FICTIEF-oude-export.json',counts:{projecten:1},master:true,complete:true};
   const unknown={note:'FICTIEF oude onbekende rij'};
   const raw=JSON.stringify([auto,meta,unknown]);
   localStorage.setItem('gioAutoBackupsV016',raw);localStorage.setItem('gioLastAutoBackup',new Date().toISOString());
   return {auto,raw};
  },{bytes:dataPdf,name:filePdf.name});
  await page.reload({waitUntil:'load',timeout:20000});frame=await ready(page);
  await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');
  const autos=frame.locator('#gioGuardBackups'),exports=frame.locator('#gioBackupHistory008');
  assert.match(await autos.innerText(),/FICTIEF OUDE AUTOMATISCHE BACK-UP/);
  assert.match(await autos.innerText(),/niet-herkende/);
  assert.doesNotMatch(await autos.innerText(),/Invalid Date|undefined|FICTIEF-oude-export/);
  assert.match(await exports.innerText(),/FICTIEF-oude-export.json/);
  assert.doesNotMatch(await exports.innerText(),/Invalid Date|undefined|FICTIEF OUDE AUTOMATISCHE/);
  assert.equal(await frame.evaluate(()=>window.gioGuardGetBackups().length),1);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioAutoBackupsV016')),original.raw);
  pass('back-uphistorie','gemengde oude historie toont twee juiste lijsten zonder gegevenswijziging');
  step='originele automatische back-up downloaden';
  const dlPromise=page.waitForEvent('download',{timeout:15000});
  await autos.locator('button[title="Lokale back-up downloaden"]').click();
  const dl=await dlPromise;assert.deepEqual(JSON.parse(fs.readFileSync(await dl.path(),'utf8')),original.auto);
  pass('back-uphistorie','oude lokale back-up met originele PDF-byte-inhoud daadwerkelijk gedownload');
  step='nieuwe export en herladen';
  await exportJson(frame,page);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioAutoBackupsV016')),original.raw,'new export changed historical snapshots');
  const newHist=await frame.evaluate(()=>JSON.parse(localStorage.getItem('gioBackupExportHistoryV008')));
  assert.equal(newHist.length,1);assert.equal(newHist[0].complete,true);
  await page.reload({waitUntil:'load',timeout:20000});frame=await ready(page);
  await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');
  assert.equal(await frame.locator('#gioBackupHistory008 .gioBRow').count(),2);
  assert.equal(await frame.locator('#gioGuardBackups .gioGuardRow').count(),1);
  assert.doesNotMatch(await frame.locator('#gioBackupHistory008').innerText(),/Invalid Date|undefined/);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioAutoBackupsV016')),original.raw);
  pass('back-uphistorie','nieuwe export in eigen sleutel, oude inhoud en beide lijsten blijven correct na herladen');
 }catch(e){failures.push('back-uphistorie | '+step+' | '+e.message);console.error('FAIL back-uphistorie',step,e.message)}
 finally{if(context)await context.close().catch(()=>{})}
}
// All three restore entry points must share the same validation, preview,
// confirmation, full-byte transaction and cloud pause. Test the older UI
// without touching the actual customer profile or any external API.
async function legacyRestoreCase(origin,dir){
 let context,step='initialisatie';
 try{
  assert.ok(transferBackup,'No real desktop export fixture');
  context=await contextFor(path.join(dir,'legacy-restore'),modes[1],origin);
  let {page,frame,diagnostics}=await preparePage(context,origin,'oud herstel');
  await seed(frame,'FICTIEF VOOR OUD HERSTEL');
  await frame.evaluate(()=>{window.data.projecten.push({naam:'FICTIEF VOOR OUD HERSTEL',klant:'FICTIEF KLANT',status:'In uitvoering'});window.save()});await storageReady(frame);
  const local=structuredClone(transferBackup);
  local.projecten.push({naam:'FICTIEF UIT OUDE LOKALE BACK-UP',klant:'FICTIEF KLANT',status:'In uitvoering'});
  const auto={id:'1234567890',createdAt:'2026-12-29T19:00:00.000Z',reason:'FICTIEF lokale back-up',version:'MOBILE DEV 016',counts:{klanten:999,projecten:999},data:local};
  const oldRaw=JSON.stringify([auto]);
  await frame.evaluate(raw=>{localStorage.setItem('gioAutoBackupsV016',raw);localStorage.setItem('gioLastAutoBackup',new Date().toISOString())},oldRaw);
  await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');
  const before=await fingerprint(frame);
  step='oude bestandsknop en deelbestand';
  const chooserPromise=page.waitForEvent('filechooser',{timeout:15000});
  await frame.locator('#dataguardpro').getByRole('button',{name:/Herstellen uit bestand/}).click();
  const chooser=await chooserPromise;
  await chooser.setFiles({name:'FICTIEF-oud-deelbestand.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({data:{uren:[]}}))});
  await frame.waitForFunction(()=>document.getElementById('gioMasterCheck006')?.dataset.state==='invalid',null,{timeout:10000});
  assert.equal(await frame.locator(restoreButton).count(),0);assert.equal(await fingerprint(frame),before);
  pass('oud herstel','oude bestandsknop opent de veilige controle; deelbestand geweigerd zonder gegevenswijziging');
  step='oude onvolledige export met ontbrekende bijlage';
  const incomplete=structuredClone(transferBackup);incomplete.materiaal.find(x=>(x.omschrijving||x.oms)==='FICTIEVE PDF').bon='';
  await importPreview(frame,'FICTIEF-oude-onvolledige-export.json',{data:incomplete,counts:{klanten:999}},'gioGuardRestoreFile');
  assert.match(await frame.locator('#gioMasterCheck006').innerText(),/ONVOLLEDIG: 1/);
  const declined=page.waitForEvent('dialog',{predicate:d=>d.type()==='confirm'&&/ONVOLLEDIG/i.test(d.message()),timeout:10000});
  await frame.locator(restoreButton).click();await declined;assert.equal(await fingerprint(frame),before);
  pass('oud herstel','ontbrekende bijlage in oude export vereist aparte toestemming en kan worden geweigerd');
  step='lokale snapshot preview en annuleren';
  const eye=frame.locator('#gioGuardBackups button[title="Back-up bekijken"]');
  await eye.click();
  const preview=await frame.locator('#gioMasterCheck006').innerText();
  assert.match(preview,/Lokale back-up van/);assert.doesNotMatch(preview,/999/);
  assert.equal(await fingerprint(frame),before);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterCancel007()"]').click();
  assert.equal(await fingerprint(frame),before);
  pass('oud herstel','lokale snapshot gebruikt werkelijke aantallen en veilige preview; annuleren bewaart gegevens');
  step='oude complete export herstellen';
  const wrapped={exportedAt:'2026-12-29T19:10:00.000Z',version:'MOBILE DEV 016',counts:{klanten:999},data:transferBackup};
  await importPreview(frame,'FICTIEF-oude-complete-export.json',wrapped,'gioGuardRestoreFile');
  assert.doesNotMatch(await frame.locator('#gioMasterCheck006').innerText(),/999/);
  diagnostics.allowRestore();await Promise.all([frame.waitForNavigation({waitUntil:'load',timeout:20000}),frame.locator(restoreButton).click()]);diagnostics.disallowRestore();
  frame=await ready(page);
  let r=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),prior:(await window.gioReadPreviousMasterRestore())?.data,blocked:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').blocked,raw:localStorage.getItem('gioAutoBackupsV016')}));
  verifyRecords(r.active,'old file current');verifyRecords(r.full,'old file full');
  assert.ok(r.prior.projecten.some(x=>x.naam==='FICTIEF VOOR OUD HERSTEL'));assert.equal(r.blocked,true);assert.equal(r.raw,oldRaw);
  pass('oud herstel','oude verpakte complete export hersteld met exacte bijlagen, vorige versie en geblokkeerde cloudsync');
  step='lokale snapshot geforceerde cachefout en retry';
  await openSection(frame,'dataguardpro','Stabiliteit & Back-up','gioGuardInit');
  await frame.locator('#gioGuardBackups button[title="Back-up bekijken"]').click();
  const beforeFault=await fingerprint(frame);
  await frame.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='gioBusinessPlannerData'){Storage.prototype.setItem=original;throw new DOMException('FICTIEVE quota-fout','QuotaExceededError')}return original.call(this,key,value)}});
  const failureAlert=page.waitForEvent('dialog',{predicate:d=>d.type()==='alert'&&/Herstel gestopt/i.test(d.message()),timeout:15000});
  diagnostics.allowRestore();await frame.locator(restoreButton).click();const failure=await failureAlert;diagnostics.disallowRestore();
  assert.match(failure.message(),/behouden/);assert.equal(await fingerprint(frame),beforeFault);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioAutoBackupsV016')),oldRaw);
  pass('oud herstel','geforceerde cachefout via lokale snapshot rolt terug en bewaart complete eerdere administratie');
  diagnostics.allowRestore();await Promise.all([frame.waitForNavigation({waitUntil:'load',timeout:20000}),frame.locator(restoreButton).click()]);diagnostics.disallowRestore();
  frame=await ready(page);r=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),prior:(await window.gioReadPreviousMasterRestore())?.data,blocked:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').blocked,raw:localStorage.getItem('gioAutoBackupsV016')}));
  verifyRecords(r.active,'old local snapshot active');verifyRecords(r.full,'old local snapshot full');verifyRecords(r.prior,'old local snapshot previous');
  assert.ok(r.active.projecten.some(x=>x.naam==='FICTIEF UIT OUDE LOKALE BACK-UP'));assert.ok(!r.prior.projecten.some(x=>x.naam==='FICTIEF UIT OUDE LOKALE BACK-UP'));assert.equal(r.blocked,true);assert.equal(r.raw,oldRaw);
  pass('oud herstel','lokale snapshot succesvol hersteld na retry; oude historie en vorige volledige PDF-versie behouden');
  step='Export: oude JSON-knop, veilige preview en annuleren';
  const afterOld=await fingerprint(frame);
  await openSection(frame,'export','Back-up / Export');
  await frame.locator('#export input[type=file]').setInputFiles({name:'FICTIEF-oude-export-knop.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(wrapped))});
  await frame.locator('#gioMasterCheck006').waitFor({state:'visible',timeout:10000});
  await frame.waitForFunction(()=>document.getElementById('gioMasterCheck006')?.dataset.state==='ready',null,{timeout:10000});
  assert.equal(await fingerprint(frame),afterOld);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterCancel007()"]').click();
  assert.equal(await fingerprint(frame),afterOld);
  pass('oud herstel','Export-bestandsknop navigeert naar zichtbare veilige preview, annuleren bewaart gegevens');
  step='Export: oude migratiebronnen en keuze';
  await frame.evaluate(({wrapped,local})=>{
   localStorage.setItem('gioTestDesktop',JSON.stringify(wrapped));
   localStorage.setItem('gioPlannerDesktop','FICTIEF ONGELDIG');
   localStorage.setItem('gioTestDesktop_v14',JSON.stringify({data:local}));
  },{wrapped,local});
  await openSection(frame,'export','Back-up / Export');
  await frame.locator('#export button[onclick="migreerOudeData()"]').click();
  await frame.locator('#gioMasterCheck006').waitFor({state:'visible'});
  assert.match(await frame.locator('#gioMasterCheck006').innerText(),/gioPlannerDesktop/);
  assert.equal(await frame.locator('#gioMasterCheck006 button[onclick^="gioSafeMasterSourceChoose007"]').count(),2);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterSourceChoose007(1)"]').click();
  assert.match(await frame.locator('#gioMasterCheck006').innerText(),/gioTestDesktop_v14/);
  assert.equal(await frame.evaluate(()=>window.gioSafeMasterPreviewActive007()),true);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterCancel007()"]').click();
  assert.equal(await frame.evaluate(()=>window.gioSafeMasterPreviewActive007()),false);
  assert.equal(await fingerprint(frame),afterOld);
  pass('oud herstel','oude migratie toont afzonderlijke bronnen, weigert corrupte bron en wacht op keuze');
  step='Cloud: lokale herstelkopieën kiezen';
  await frame.evaluate(({wrapped,local})=>{
   localStorage.setItem('gioCloudLocalSnapshotV027',JSON.stringify({at:'2026-12-29T19:11:00Z',data:wrapped.data}));
   localStorage.setItem('gioCloudAutoSnapshotV030',JSON.stringify({at:'2026-12-29T19:12:00Z',data:local}));
  },{wrapped,local});
  await openSection(frame,'cloudpro2','Cloud Sync & Data PRO');
  const beforeCloud=await frame.evaluate(()=>localStorage.getItem('gioCloudSyncMetaV027'));
  await frame.locator('#cloudpro2 button[onclick="gioCloudRestore()"]').click();
  await frame.locator('#gioMasterCheck006').waitFor({state:'visible',timeout:10000});
  assert.equal(await frame.locator('#gioMasterCheck006 button[onclick^="gioSafeMasterSourceChoose007"]').count(),2);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterSourceChoose007(0)"]').click();
  assert.match(await frame.locator('#gioMasterCheck006').innerText(),/vóór cloudwijziging/);
  assert.equal(await fingerprint(frame),afterOld);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioCloudSyncMetaV027')),beforeCloud);
  assert.equal(await frame.evaluate(()=>window.gioCloudSyncNow()),false);
  diagnostics.allowRestore();await Promise.all([frame.waitForNavigation({waitUntil:'load',timeout:20000}),frame.locator(restoreButton).click()]);diagnostics.disallowRestore();
  frame=await ready(page);
  r=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),prior:(await window.gioReadPreviousMasterRestore())?.data,blocked:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').blocked}));
  verifyRecords(r.active,'old cloud restore active');verifyRecords(r.full,'old cloud restore full');verifyRecords(r.prior,'old cloud restore prior');
  assert.ok(!r.active.projecten.some(x=>x.naam==='FICTIEF UIT OUDE LOKALE BACK-UP'));assert.ok(r.prior.projecten.some(x=>x.naam==='FICTIEF UIT OUDE LOKALE BACK-UP'));assert.equal(r.blocked,true);
  pass('oud herstel','Cloud lokale herstelknop gebruikt expliciete bronkeuze en veilig herstel met eerdere versie');
  step='Export en Live Readiness: volledige download';
  async function oldDownload(id,selector,label){
   await openSection(frame,id,label);
   const dp=page.waitForEvent('download',{timeout:15000});
   await frame.locator(selector).click();
   const dl=await dp;return {name:dl.suggestedFilename(),data:JSON.parse(fs.readFileSync(await dl.path(),'utf8'))};
  }
  const oldExport=await oldDownload('export','#export button[onclick="backupJSON()"]','Back-up / Export');
  verifyRecords(oldExport.data,'old export download');assert.ok(!oldExport.name.includes('ONVOLLEDIG'));
  const readyExport=await oldDownload('livereadypro','#livereadypro button[onclick="gioLiveMasterBackup()"]','Live Readiness');
  verifyRecords(readyExport.data,'old readiness download');assert.ok(readyExport.name.includes('MASTER_'));assert.ok(!readyExport.name.includes('ONVOLLEDIG'));
  const lastMaster=await frame.evaluate(()=>localStorage.getItem('gioLastMasterExport'));assert.ok(lastMaster);
  pass('oud herstel','beide oudere exportknoppen downloaden volledige PDF- en fotobijlagen');
  step='Live Readiness: onvolledige download';
  await frame.evaluate(()=>{window.data.materiaal.push({id:'FICTIEF-OLD-MISSING',omschrijving:'FICTIEF ONTBREKEND',bonNaam:'test.pdf',bon:''});window.save()});await storageReady(frame);
  diagnostics.allowIncomplete();const missingExport=await oldDownload('livereadypro','#livereadypro button[onclick="gioLiveMasterBackup()"]','Live Readiness');diagnostics.disallowIncomplete();
  assert.ok(missingExport.name.includes('ONVOLLEDIG'));assert.equal(await frame.evaluate(()=>localStorage.getItem('gioLastMasterExport')),lastMaster);
  pass('oud herstel','onvolledige oude MASTER-export krijgt ONVOLLEDIG en wijzigt tijdstip laatste volledige MASTER niet');
 }catch(e){failures.push('oud herstel | '+step+' | '+e.message);console.error('FAIL oud herstel',step,e.message)}
 finally{if(context)await context.close().catch(()=>{})}
}
async function cloudPullCase(origin,dir){
 let context,step='initialisatie';
 try{
  assert.ok(transferBackup,'No real desktop export fixture');
  context=await contextFor(path.join(dir,'cloud-pull'),modes[0],origin);
  const {page,frame,diagnostics}=await preparePage(context,origin,'cloud ophalen');
  const current=structuredClone(transferBackup);
  current.projecten.push({...transferBackup.projecten[0],projectNr:'FICTIEF-CLOUD-LOCAL',naam:'FICTIEF LOKAAL VOOR CLOUD',archived:false});
  await frame.evaluate(d=>{window.data=d;window.save()},current);await storageReady(frame);
  step='oude resetknop';
  await openSection(frame,'export','Back-up / Export');
  assert.equal(await frame.locator('#export button[onclick="resetAlles()"]').count(),0);
  const original=await fingerprint(frame);
  assert.equal(await frame.evaluate(()=>window.resetAlles()),false);
  assert.equal(await fingerprint(frame),original);
  pass('cloud ophalen','oude resetknop verwijderd en achterliggende functie kan administratie niet wissen');
  // Explicit local-only network fixture: no real login/credentials or cloud.
  let response={updated_at:'2026-12-29T20:01:00Z',payload:{uren:[],klanten:[],projecten:[]}};
  const cloudCalls=[];
  await page.route(origin+'/api/gio-sync?*',async route=>{
   cloudCalls.push(route.request().method());
   if(route.request().method()!=='GET')return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'CI blocks writes'})});
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({row:response,readOnly:true})});
  });
  await page.route(origin+'/api/gio-sync-test',async route=>{
   cloudCalls.push(route.request().method());return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,hasMaster:true,readOnly:true})});
  });
  await frame.evaluate(()=>{window.validCloudSession=async()=>({access_token:'FICTIEF-LOKALE-CI'});});
  await openSection(frame,'cloudpro2','Cloud Sync & Data PRO');
  step='gedeeltelijke cloudversie';
  diagnostics.allowCloudPull();
  assert.equal(await frame.evaluate(()=>window.gioCloudPull()),false);
  assert.match(await frame.locator('#gioCloudState').innerText(),/Onvolledige cloudgegevens/);
  assert.equal(await fingerprint(frame),original);assert.equal(await frame.evaluate(()=>window.gioReadPreviousCloudRestore()),null);
  pass('cloud ophalen','gedeeltelijke cloudversie geweigerd vóór herstel, lokale administratie en opslag intact');
  step='ontbrekende PDF en annuleren';
  const missing=structuredClone(transferBackup);missing.materiaal.find(x=>(x.omschrijving||x.oms)==='FICTIEVE PDF').bon='';
  response={...response,payload:missing};
  assert.equal(await frame.evaluate(()=>window.gioCloudPull()),false);
  assert.equal(await fingerprint(frame),original);assert.ok(diagnostics.dialogs.some(x=>x.type==='confirm'&&/ONVOLLEDIG/.test(x.message)));
  pass('cloud ophalen','ontbrekende bijlage vereist aparte toestemming; weigering behoudt volledige eerdere data');
  step='cachefout en rollback';
  const remote=structuredClone(transferBackup);
  remote.projecten.push({...transferBackup.projecten[0],projectNr:'FICTIEF-CLOUD-NEW',naam:'FICTIEF CLOUD NIEUW',archived:false});
  response={...response,payload:remote};
  const journalBefore=await frame.evaluate(()=>localStorage.getItem('gioCloudSyncMetaV027'));
  await frame.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='gioBusinessPlannerData'){Storage.prototype.setItem=original;throw new DOMException('FICTIEVE quota-fout','QuotaExceededError')}return original.call(this,key,value)}});
  assert.equal(await frame.evaluate(()=>window.gioCloudPull()),false);
  assert.match(await frame.locator('#gioCloudState').innerText(),/behouden/);
  assert.equal(await fingerprint(frame),original);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioCloudSyncMetaV027')),journalBefore);
  assert.equal(await frame.evaluate(()=>window.gioReadPreviousCloudRestore()),null);
  pass('cloud ophalen','geforceerde cachefout in echte cloud-ophaalroute rolt terug zonder wijziging syncjournal');
  step='geslaagd expliciet ophalen';
  assert.equal(await frame.evaluate(()=>window.gioCloudPull()),true);
  diagnostics.disallowCloudPull();
  let r=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),prior:(await window.gioReadPreviousCloudRestore())?.data,manualPrior:await window.gioReadPreviousMasterRestore(),meta:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}')}));
  verifyRecords(r.active,'cloud pull active');verifyRecords(r.full,'cloud pull full');verifyRecords(r.prior,'cloud pull prior');
  assert.ok(r.active.projecten.some(x=>x.naam==='FICTIEF CLOUD NIEUW'));assert.ok(r.prior.projecten.some(x=>x.naam==='FICTIEF LOKAAL VOOR CLOUD'));assert.equal(r.manualPrior,null);
  assert.equal(r.meta.blocked,false);assert.equal(r.meta.lastRemote,response.updated_at);
  assert.equal(await frame.evaluate(()=>localStorage.getItem('gioCloudLocalSnapshotV027')),null);
  pass('cloud ophalen','expliciet ophalen via echte IndexedDB-transactie met volledige eerdere lokale versie, intacte bijlagen en bevestigde revisie');
  step='nieuwe cloud-herstelbron zichtbaar';
  await frame.locator('#cloudpro2 button[onclick="gioCloudRestore()"]').click();
  await frame.locator('#gioMasterCheck006').waitFor({state:'visible',timeout:10000});
  assert.match(await frame.locator('#gioMasterCheck006').innerText(),/Laatste volledige lokale versie/);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterSourceChoose007(0)"]').click();
  assert.match(await frame.locator('#gioMasterCheck006').innerText(),/Laatste volledige lokale versie/);
  await frame.locator('#gioMasterCheck006 button[onclick="gioSafeMasterCancel007()"]').click();
  pass('cloud ophalen','nieuwe volledige IndexedDB-herstelkopie te kiezen via bestaande veilige Cloud-herstelknop');
  step='automatisch ophalen na gesynchroniseerde versie';
  const automatic=structuredClone(remote);automatic.projecten.push({...transferBackup.projecten[0],projectNr:'FICTIEF-CLOUD-AUTO',naam:'FICTIEF AUTOMATISCH',archived:false});
  response={updated_at:'2026-12-29T20:02:00Z',payload:automatic};
  await openSection(frame,'cloudpro2','Cloud Sync & Data PRO');
  await frame.evaluate(()=>{document.activeElement?.blur?.();window.dispatchEvent(new Event('focus'))});
  await frame.waitForFunction(()=>window.data.projecten.some(x=>x.naam==='FICTIEF AUTOMATISCH')&&JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').lastRemote==='2026-12-29T20:02:00Z',null,{timeout:15000});
  r=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),prior:(await window.gioReadPreviousCloudRestore())?.data,meta:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}')}));
  verifyRecords(r.active,'automatic active');verifyRecords(r.full,'automatic full');verifyRecords(r.prior,'automatic prior');assert.ok(r.prior.projecten.some(x=>x.naam==='FICTIEF CLOUD NIEUW'));assert.equal(r.meta.blocked,false);
  pass('cloud ophalen','automatisch ophalen via dezelfde veilige transactie met intacte bijlagen en vorige versie');
  step='automatische onvolledige cloudversie geblokkeerd';
  const afterAuto=await fingerprint(frame);response={updated_at:'2026-12-29T20:03:00Z',payload:missing};
  await frame.evaluate(()=>{document.activeElement?.blur?.();window.dispatchEvent(new Event('focus'))});
  await frame.waitForFunction(()=>JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').blocked===true,null,{timeout:15000});
  // Sync metadata is intentionally blocked; fingerprint measures actual records/storage, not metadata.
  assert.equal(await fingerprint(frame),afterAuto);assert.match(await frame.locator('#gioCloudState').innerText(),/bijlage.*zonder inhoud/);
  assert.ok(cloudCalls.length>=5);assert.ok(cloudCalls.every(x=>x==='GET'));
  pass('cloud ophalen','automatisch ophalen met ontbrekende bijlage geblokkeerd; uitsluitend fictieve GET-verzoeken');
  step='bekende historische bon en automatisch ophalen';
  const known=structuredClone(automatic);
  known.materiaal.push({datum:'2026-07-14',oms:'FICTIEF OUDE VERLOREN BON',bedrag:5,bonNaam:'FICTIEF-verloren.pdf',bon:''});
  response={updated_at:'2026-12-29T20:04:00Z',payload:known};
  diagnostics.allowIncomplete();diagnostics.allowCloudPull();
  assert.equal(await frame.evaluate(()=>window.gioCloudPull()),true);
  diagnostics.disallowIncomplete();diagnostics.disallowCloudPull();
  const next=structuredClone(known);next.uren.push({datum:'2026-12-29',klant:'FICTIEF KLANT',project:'FICTIEF PROJECT',uren:2,bedrag:70});
  response={updated_at:'2026-12-29T20:05:00Z',payload:next};
  await frame.evaluate(()=>{document.activeElement?.blur?.();window.dispatchEvent(new Event('focus'))});
  await frame.waitForFunction(()=>JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').lastRemote==='2026-12-29T20:05:00Z',null,{timeout:15000});
  r=await frame.evaluate(async()=>({active:window.data,full:await window.gioLoadIndexedDB(),meta:JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}')}));
  verifyRecords(r.active,'known missing active');verifyRecords(r.full,'known missing IndexedDB');
  assert.equal(r.full.materiaal.find(x=>x.oms==='FICTIEF OUDE VERLOREN BON')?.bon,'');
  assert.equal(r.full.uren.length,next.uren.length);assert.equal(r.meta.blocked,false);
  assert.match(await frame.locator('#gioCloudState').innerText(),/1 benoemde bijlage.*zonder inhoud/);
  pass('cloud ophalen','bekende ontbrekende bon blijft gemeld; nieuwe uren arriveren automatisch met andere bestanden intact');
  step='andere ontbrekende bon met zelfde naam en aantal';
  const replacedMissing=structuredClone(next);replacedMissing.materiaal.find(x=>x.oms==='FICTIEF OUDE VERLOREN BON').bedrag=10;
  response={updated_at:'2026-12-29T20:06:00Z',payload:replacedMissing};
  const knownFingerprint=await fingerprint(frame);
  await frame.evaluate(()=>{document.activeElement?.blur?.();window.dispatchEvent(new Event('focus'))});
  await frame.waitForFunction(()=>JSON.parse(localStorage.getItem('gioCloudSyncMetaV027')||'{}').blocked===true,null,{timeout:15000});
  assert.equal(await fingerprint(frame),knownFingerprint);assert.match(await frame.locator('#gioCloudState').innerText(),/bijlage.*zonder inhoud/);
  assert.ok(cloudCalls.every(x=>x==='GET'));
  pass('cloud ophalen','zelfde bestandsnaam/aantal, andere boekingsinhoud: automatische vervanging geblokkeerd');

 }catch(e){failures.push('cloud ophalen | '+step+' | '+e.message);console.error('FAIL cloud ophalen',step,e.message)}
 finally{if(context)await context.close().catch(()=>{})}
}
// Independent layout fixture: no real account, no existing browser profile or ledger.
// Opening the original planner document directly must have the same approved layout,
// even before the shell's asynchronous enhancements can run.
async function startupAgendaCase(mode,origin,dir){
 let context;
 try{
  context=await contextFor(path.join(dir,'agenda-startup-'+mode.name),mode,origin);
  const page=context.pages()[0]||await context.newPage();
  attachDiagnostics(page,'agenda startup '+mode.name);
  await page.goto(origin+'/planner.html',{waitUntil:'domcontentloaded',timeout:20000});
  await page.waitForFunction(()=>typeof window.gioApprovedAgendaRender==='function',{},{timeout:4000});
  if(await page.locator('#loginScreen').isVisible()){
   await page.locator('#loginPin').fill('1234');
   await page.locator('#loginScreen button').click();
   await page.locator('#loginScreen').waitFor({state:'hidden',timeout:5000});
  }
  await storageReady(page);
  await openSection(page,'dashboard','Dashboard');
  const cal=page.locator('#gioDashboardAgenda');
  // Wait beyond RC's 100/120ms decoration timers; the original failure was a later DOM overwrite.
  await page.waitForTimeout(400);
  assert.equal(await cal.locator('.gvWeekDate').count(),7,'first standalone view uses approved UI');
  assert.equal(await cal.locator('.gioAgendaDay').count(),0,'legacy white cards never show');
  const old=await page.evaluate(()=>JSON.stringify(window.data.planning));
  await page.locator('#gioAgendaMode').selectOption('maand');
  await page.waitForTimeout(400);
  const days=await page.evaluate(()=>{let d=new Date();return new Date(d.getFullYear(),d.getMonth()+1,0).getDate()});
  assert.equal(await cal.locator('.gvTable tbody tr').count(),days,'Maand contains each calendar date');
  assert.equal(await cal.locator('.gioAgendaDay').count(),0);
  const contrast=await cal.locator('.gvEmpty').first().evaluate(el=>{
   if(!el.isConnected)throw Error('Calendar entry disappeared during the contrast check');
   const lum=v=>{const rgb=v.match(/[\d.]+/g);if(!rgb||rgb.length<3)throw Error('No readable computed CSS color: '+v);const a=rgb.slice(0,3).map(n=>Number(n)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*a[0]+.7152*a[1]+.0722*a[2]};
   let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
   const t=lum(getComputedStyle(el).color),b=lum(getComputedStyle(bg).backgroundColor);return (Math.max(t,b)+.05)/(Math.min(t,b)+.05);
  });
  assert.ok(contrast>=4.5,'empty-calendar text needs adequate contrast: '+contrast);
  await cal.locator('[data-gv="next"]').click();await cal.locator('[data-gv="today"]').click();
  await page.waitForTimeout(400);
  assert.equal(await cal.locator('.gvTable tbody tr').count(),days,'month view survives later navigation/decoration');
  assert.equal(await cal.locator('.gioAgendaDay').count(),0,'legacy renderer cannot return on later navigation');
  assert.equal(await page.evaluate(()=>JSON.stringify(window.data.planning)),old,'startup view and navigation do not change planning');
  pass(mode.name,'directe pagina: goedgekeurde kalender direct, maandkeuze, tekstcontrast en planningsdata intact');
 }catch(e){failures.push('agenda startup '+mode.name+' | '+e.message);console.error('FAIL agenda startup',mode.name,e.message)}
 finally{if(context)await context.close().catch(()=>{})}
}
async function layoutCase(mode,origin,dir){
 let context,step='initialisatie layout';
 try{
  context=await contextFor(path.join(dir,'layout-'+mode.name),mode,origin);
  const {frame}=await preparePage(context,origin,'layout '+mode.name);
  await seed(frame,'layout '+mode.name);
  const dates=await frame.evaluate(()=>{
   const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   const now=new Date(),date=iso(now),before=new Date(now),after=new Date(now),old=new Date(now);
   before.setDate(now.getDate()-1);after.setDate(now.getDate()+1);old.setDate(now.getDate()-20);
   return {date,before:iso(before),after:iso(after),old:iso(old),days:new Date(now.getFullYear(),now.getMonth()+1,0,12).getDate()};
  });
  await frame.evaluate(d=>{
   const base={klant:'FICTIEF KLANT',project:'FICTIEF PROJECT',medewerkerIds:[],historie:[],status:'Gepland'};
   window.data.planning.push(
    {...base,id:'FICTIEF-LAYOUT-RANGE',project:'FICTIEF MEERDAAGS',datum:d.before,startdatum:d.before,einddatum:d.after,starttijd:'08:15'},
    {...base,id:'FICTIEF-LAYOUT-LEGACY',project:'FICTIEF LEGACY',datum:d.date,startdatum:d.date,einddatum:d.date,tijd:'11:00',status:'Gereed'},
    {...base,id:'FICTIEF-LAYOUT-OLD',project:'FICTIEF VORIGE',datum:d.old,startdatum:d.old,einddatum:d.old,tijd:'14:00'}
   );
   window.data.facturen.push(
    {factuurnummer:'FICTIEF-OUD-POS',project:'FICTIEF PROJECT',datum:d.date,totaal:300,open:90,status:'Verzonden'},
    {factuurnummer:'FICTIEF-OUD-NEG',project:'FICTIEF PROJECT',datum:d.date,totaal:100,open:-20,status:'Betaald'},
    {id:'FICTIEF-PRO',nummer:'FICTIEF-NIEUW',klant:'FICTIEF KLANT',datum:d.date,regels:[{omschrijving:'FICTIEF',aantal:1,prijs:100,btw:21}],status:'Verzonden'}
   );
   window.data.klantBetalingen.push({id:'FICTIEF-PROJECTPAY',project:'FICTIEF PROJECT',bedrag:300,datum:d.date},{id:'FICTIEF-LINKEDPAY',factuurId:'FICTIEF-PRO',bedrag:21,datum:d.date},{id:'FICTIEF-OTHERPAY',factuurId:'ANDERE',bedrag:800,datum:d.date});
   window.data.dashboardSettings={period:'maand',maandDoel:1000};window.save();
  },dates);
  await storageReady(frame);
  const captured=async()=>frame.evaluate(async()=>{
   const select=d=>JSON.stringify(Object.fromEntries(['planning','uren','materiaal','projecten','klanten','facturen','klantBetalingen','uitgaven'].map(k=>[k,d[k]])));
   return {active:select(window.data),full:select(await window.gioLoadIndexedDB())};
  });
  const original=await captured();
  assert.equal(original.active,original.full);
  step='dashboard bedragen en meerdaagse planning';
  await openSection(frame,'dashboard','Dashboard');
  await frame.waitForFunction(()=>typeof window.gioInvoiceReadTotals==='function'&&!!document.getElementById('gioDashKpis'),null,{timeout:15000});
  await frame.evaluate(()=>window.gioRenderDashboardPro());
  await frame.locator('#gioDashboardPro').waitFor({state:'visible',timeout:10000});
  const kpi=await frame.locator('#gioDashKpis').innerText();
  assert.match(kpi,/521,00/);assert.match(kpi,/170,00/);
  const invoices=await frame.locator('#gioDashOpen').innerText();
  assert.match(invoices,/FICTIEF-OUD-POS/);assert.match(invoices,/FICTIEF-OUD-NEG/);assert.match(invoices,/Negatief saldo/);
  const plans=await frame.locator('#gioDashPlanning').innerText();
  assert.match(plans,/FICTIEF MEERDAAGS/);assert.match(plans,/08:15/);assert.match(plans,/FICTIEF LEGACY/);assert.doesNotMatch(plans,/FICTIEF VORIGE/);
  pass(mode.name,'dashboard: historische en PRO-bedragen, negatief saldo en doorlopende dagplanning');
  step='weekkalender en navigatie';
  await frame.locator('#gioDashboardAgenda .gvWeekList').waitFor({state:'visible',timeout:18000});
  const calendar=frame.locator('#gioDashboardAgenda');
  assert.equal(await calendar.locator('.gvWeekDate').count(),7);
  assert.match(await calendar.innerText(),/FICTIEF MEERDAAGS/);
  // Actual controls, not calls to hidden app state.
  await calendar.locator('[data-gv="next"]').click();
  await calendar.locator('[data-gv="prev"]').click();
  await calendar.locator('[data-gv="today"]').click();
  assert.match(await calendar.innerText(),/FICTIEF LEGACY/);
  const width=()=>calendar.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));
  if(mode.isMobile){const w=await width();assert.ok(w.width>0&&w.scroll<=w.width+2,JSON.stringify(w)+' week calendar spills on mobile');}
  pass(mode.name,'weekkalender: zeven dagen, vorige/volgende/vandaag en leesbare viewport');
  step='maandkalender';
  await frame.locator('#gioAgendaMode').selectOption('maand');
  await calendar.locator('.gvTable').waitFor({state:'visible',timeout:10000});
  assert.equal(await calendar.locator('tbody tr').count(),dates.days);
  const cell=calendar.locator('td.gvActiveDay[data-date="'+dates.date+'"]');
  assert.match(await cell.innerText(),/FICTIEF MEERDAAGS/);assert.match(await cell.innerText(),/FICTIEF LEGACY/);
  if(mode.isMobile){
   const w=await width();assert.ok(w.width>0&&w.scroll<=w.width+2,JSON.stringify(w)+' month calendar spills on mobile');
   assert.ok(await calendar.locator('.gvMobileWeekday').first().isVisible(),'mobile date weekday must be visible');
  }else{
   assert.equal(await calendar.locator('thead th').count(),8);
   assert.ok(await calendar.locator('thead').isVisible(),'desktop approved weekday columns retained');
   assert.equal(await calendar.locator('.gvMobileWeekday').first().isVisible(),false);
  }
  await calendar.locator('[data-gv="next"]').click();await calendar.locator('[data-gv="today"]').click();
  assert.equal(await calendar.locator('td.gvActiveDay[data-date="'+dates.date+'"]').count(),1);
  pass(mode.name,'maandkalender: huidige maand, volgende/vandaag, behoud desktop- en compacte mobiele indeling');
  step='planning en terug naar dashboard';
  await openSection(frame,'planningpro2','Planning PRO','gioPlanningProInit');
  await frame.locator('#gioPlanTabs').getByRole('button',{name:'Vandaag',exact:true}).click();
  const list=await frame.locator('#gioPlanList').innerText();
  assert.match(list,/FICTIEF MEERDAAGS/);assert.match(list,/FICTIEF LEGACY/);assert.doesNotMatch(list,/FICTIEF VORIGE/);
  await openSection(frame,'dashboard','Dashboard');
  assert.match(await frame.locator('#gioDashPlanning').innerText(),/FICTIEF MEERDAAGS/);
  assert.deepEqual(await captured(),original,'layout/navigation must not alter active or persisted administrative records');
  pass(mode.name,'planningfilter Vandaag, terug naar dashboard en alle geteste records ongewijzigd');
 }catch(e){failures.push('layout '+mode.name+' | '+step+' | '+e.message);console.error('FAIL layout',mode.name,step,e.message);}
 finally{if(context)await context.close().catch(()=>{})}
}
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gio-real-browser-'));
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  const origin='http://127.0.0.1:'+server.address().port;
  console.log('Isolated loopback fixture; no real account, no network cloud. PDF bytes:',pdf.length,'PNG bytes:',png.length);
  for(const mode of modes)await startupAgendaCase(mode,origin,dir);
  if(process.env.GIO_AGENDA_STARTUP_ONLY!=='1'){
  for(const mode of modes)await runMode(mode,origin,dir);
  for(const mode of modes)await layoutCase(mode,origin,dir);
  await missingNameCase(origin,dir);
  await restoreCase(origin,dir);
  await historyCase(origin,dir);
  await legacyRestoreCase(origin,dir);
  await cloudPullCase(origin,dir);
  }
  const writes=apiAttempts.filter(x=>x.method!=='GET'&&x.method!=='HEAD');
  if(writes.length) {failures.push('veiligheid | onbedoelde API-schrijfaanroep '+JSON.stringify(writes));console.error('FAIL: app attempted a write to stub API');}
  else pass('veiligheid','geen API-schrijfaanroepen, alle cloudroutes lokaal geweigerd');
  console.log(JSON.stringify({passed,failures,apiAttempts},null,2));
  if(failures.length)process.exitCode=1;
 }finally{server.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(process.env.GIO_BROWSER_FIXTURE_ONLY==='1'){console.log('PASS local fixture and iframe loader syntax; real Chromium test not executed',{pdfBytes:pdf.length,pngBytes:png.length})}
else main().catch(e=>{console.error(e);process.exitCode=1});
