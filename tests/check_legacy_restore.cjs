'use strict';
// Isolated UI integration: no real account, storage or cloud connection.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');
const lists=['uren','klanten','facturen','offertes','planning','uitgaven','materiaal','projecten','vrijedagen','kmRegistraties','klantBetalingen'];
function data(label){const d=Object.fromEntries(lists.map(k=>[k,[]]));d.klanten.push({naam:label});d.projecten.push({naam:label});d.uren.push({uren:1,klant:label,project:label});d.materiaal.push({project:label,pdfNaam:'FICTIEF.pdf',pdf:'data:application/pdf;base64,QQ=='});return d}
const current=data('FICTIEF HUIDIG'),file=data('FICTIEF BESTAND'),local=data('FICTIEF LOKALE BACK-UP');
const wrapper=d=>({exportedAt:'2026-12-29T20:00:00.000Z',version:'MOBILE DEV 016',counts:{klanten:999},data:d});
const snapshot={id:'123',createdAt:'2026-12-29T20:00:00.000Z',reason:'FICTIEF lokaal',version:'MOBILE DEV 016',counts:{klanten:999},data:local};
function fixture(loadSafe=true,answer=()=>false){
 const fields=new Map(),values=new Map([['gioAutoBackupsV016',JSON.stringify([snapshot])]]),alerts=[],confirms=[],restores=[];let writes=0,reloads=0,regular=0;
 function field(id){if(!fields.has(id))fields.set(id,{innerHTML:'',textContent:'',style:{},dataset:{},clicks:0,scrolls:0,click(){this.clicks++},scrollIntoView(){this.scrolls++},querySelectorAll(){return[]}});return fields.get(id)}
 const c={data:structuredClone(current),document:{readyState:'complete',getElementById:field},localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>{writes++;values.set(k,String(v))}},location:{reload(){reloads++}},save(){regular++},setTimeout(){},Date,JSON,Math,Array,Object,String,Number,alert:m=>alerts.push(m),confirm:m=>{confirms.push(m);return answer(m,confirms.length)},gioRestoreLocalSnapshot:async d=>{restores.push(structuredClone(d));return true}};
 c.window=c;vm.createContext(c);vm.runInContext(src('gio-data-guard.js'),c);
 if(loadSafe)vm.runInContext(src('gio-safe-master-import-007.js'),c);
 return {c,field,alerts,confirms,restores,values,get writes(){return writes},get reloads(){return reloads},get regular(){return regular}};
}
function event(name,input){return {target:{files:[{name,text:()=>Promise.resolve(JSON.stringify(input))}]}}}
function idle(f){assert.equal(f.writes,0,'preview/cancel must not write storage');assert.equal(f.regular,0,'legacy ordinary save must never be called');assert.deepEqual(JSON.parse(JSON.stringify(f.c.data)),current);assert.equal(f.restores.length,0)}
(async()=>{
 let f=fixture(false);
 assert.equal(f.c.gioGuardRestoreFileClick(),false);assert.equal(f.c.gioGuardPreviewBackup('123'),false);
 assert.equal(f.c.gioGuardConfirmRestore(),false);assert.equal(f.c.gioGuardReadRestoreFile(event('unknown.json',file)),false);
 assert.match(f.alerts[0],/MASTER-import wordt nog geladen/);idle(f);
 f=fixture();assert.equal(f.c.gioGuardRestoreFileClick(),true);assert.equal(f.field('gioGuardRestoreFile').clicks,1);
 for(const input of [{uren:[]},wrapper({uren:[]}),{...file,data:local},{uren:[],data:file}]){
  await f.c.gioGuardReadRestoreFile(event('FICTIEF-ongeldig.json',input));
  assert.equal(f.field('gioMasterCheck006').dataset.state,'invalid');
  assert.doesNotMatch(f.field('gioMasterCheck006').innerHTML,/gioSafeMasterRestore007\(\)/);
  await f.c.gioGuardConfirmRestore();idle(f);
 }
 const missing=structuredClone(file);missing.materiaal[0].pdf='';
 await f.c.gioGuardReadRestoreFile(event('FICTIEF-onvolledig.json',wrapper(missing)));
 assert.match(f.field('gioMasterCheck006').innerHTML,/ONVOLLEDIG: 1/);
 await f.c.gioGuardConfirmRestore();assert.match(f.confirms.at(-1),/ONVOLLEDIG/);idle(f);
 f.c.gioGuardCancelRestore();assert.equal(f.field('gioMasterCheck006').dataset.state,'idle');
 await f.c.gioGuardConfirmRestore();idle(f);
 // Old wrapped export and snapshot counts are treated as hints, not authority.
 f=fixture(true,()=>true);await f.c.gioGuardReadRestoreFile(event('FICTIEF-oude-export.json',wrapper(file)));
 assert.match(f.field('gioMasterCheck006').innerHTML,/4 records gevonden/);assert.doesNotMatch(f.field('gioMasterCheck006').innerHTML,/999/);idle(f);
 await f.c.gioGuardConfirmRestore();assert.equal(f.confirms.length,1);assert.deepEqual(f.restores[0],file);assert.equal(f.regular,0);assert.equal(f.reloads,1);
 // Local snapshot preview uses exactly the same renderer and confirmation.
 f=fixture(true,()=>true);assert.equal(f.c.gioGuardPreviewBackup('123'),true);
 assert.match(f.field('gioMasterCheck006').innerHTML,/Lokale back-up van/);assert.match(f.field('gioMasterCheck006').innerHTML,/4 records gevonden/);idle(f);
 await f.c.gioGuardConfirmRestore();assert.deepEqual(f.restores[0],local);assert.equal(f.regular,0);
 // A later input or cancellation invalidates an earlier asynchronous file read.
 f=fixture(true,()=>true);let resolve;
 const slow=f.c.gioGuardReadRestoreFile({target:{files:[{name:'FICTIEF-traag.json',text:()=>new Promise(r=>resolve=r)}]}});
 assert.equal(f.field('gioMasterCheck006').dataset.state,'reading');
 f.c.gioGuardPreviewBackup('123');resolve(JSON.stringify(wrapper(file)));await slow;
 assert.match(f.field('gioMasterCheck006').innerHTML,/Lokale back-up van/);
 await f.c.gioGuardConfirmRestore();assert.deepEqual(f.restores[0],local);
 f=fixture(true,()=>true);let resolve2;
 const slow2=f.c.gioGuardReadRestoreFile({target:{files:[{name:'FICTIEF-traag2.json',text:()=>new Promise(r=>resolve2=r)}]}});
 f.c.gioGuardCancelRestore();resolve2(JSON.stringify(file));await slow2;await f.c.gioGuardConfirmRestore();idle(f);
 // Preview retains an independent copy of the validated object.
 f=fixture(true,()=>true);const mutable=structuredClone(local);f.c.gioSafeMasterPreview007(mutable,'FICTIEF');
 mutable.klanten[0].naam='GEWIJZIGD NA CONTROLE';
 await f.c.gioSafeMasterRestore007();assert.deepEqual(f.restores[0],local);
 // Old Export file input and migrations use the shared preview.
 const planner=src('planner.html'),legacy=planner.slice(planner.indexOf('function backupJSON(){'),planner.indexOf('function resetAlles(){'));
 f=fixture(true,()=>true);vm.runInContext(legacy,f.c);
 const ev=event('FICTIEF-export.json',wrapper(file));await f.c.importJSON(ev);assert.equal(ev.target.value,'');assert.equal(f.c.gioSafeMasterPreviewActive007(),true);idle(f);
 f.c.gioSafeMasterCancel007();assert.equal(f.c.gioSafeMasterPreviewActive007(),false);idle(f);
 f.values.set('gioTestBetaald',JSON.stringify(current));assert.equal(f.c.migreerOudeData(),false);assert.match(f.field('gioMasterCheck006').innerHTML,/Geen oude herstelkopie/);idle(f);
 f.values.set('gioTestDesktop',JSON.stringify(wrapper(file)));f.values.set('gioPlannerDesktop','invalid');f.values.set('gioTestDesktop_v14',JSON.stringify(wrapper(local)));
 assert.equal(f.c.migreerOudeData(),true);assert.match(f.field('gioMasterCheck006').innerHTML,/gioTestDesktop_v14/);assert.match(f.field('gioMasterCheck006').innerHTML,/gioPlannerDesktop/);assert.equal(f.c.gioSafeMasterPreviewActive007(),true);idle(f);
 assert.equal(f.c.gioSafeMasterSourceChoose007(1),true);assert.match(f.field('gioMasterCheck006').innerHTML,/v14/);idle(f);
 await f.c.gioSafeMasterRestore007();assert.deepEqual(f.restores[0],local);assert.equal(f.regular,0);
 f=fixture(false);vm.runInContext(legacy,f.c);f.c.backupJSON();f.c.migreerOudeData();f.c.importJSON(event('test.json',file));idle(f);assert.equal(f.alerts.length,3);
 let flags=[];f.c.gioSafeBackupExport008=master=>{flags.push(master);return true};assert.equal(f.c.backupJSON(),true);assert.equal(f.c.gioGuardDownloadAll(),true);assert.deepEqual(flags,[false,true]);
 // Saved menu callbacks cannot erase data after the test reset is removed.
 const reset=planner.slice(planner.indexOf('function resetAlles(){'),planner.indexOf('let gioStorageRefreshTimer'));
 f=fixture(true,()=>true);vm.runInContext(reset,f.c);assert.equal(f.c.resetAlles(),false);idle(f);assert.match(f.alerts[0],/uitgeschakeld/);assert.doesNotMatch(planner,/onclick="resetAlles\(\)"/);
 console.log('PASS: both legacy routes fail closed, strict schema and ambiguity checks, old wrappers, actual counts, missing attachment consent, cancel, shared restore entry, late file race and immutable preview.');
})().catch(err=>{console.error(err);process.exit(1)});
