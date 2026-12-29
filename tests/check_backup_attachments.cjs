const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const EXPORT_HISTORY='gioBackupExportHistoryV008',LEGACY_BACKUPS='gioAutoBackupsV016';
const src=fs.readFileSync(path.join(__dirname,'../public/gio-backup-fix-008.js'),'utf8');
const large='data:application/pdf;base64,'+'A'.repeat(60000);
const base={klanten:[{naam:'FICTIEF'}],projecten:[{naam:'Test'}],uren:[],materiaal:[{datum:'2026-12-28',project:'Test',pdfNaam:'fictieve-bon.pdf',pdf:large}],uitgaven:[],facturen:[],offertes:[],planning:[],vrijedagen:[],kmRegistraties:[],klantBetalingen:[]};
const compact=structuredClone(base);compact.materiaal[0].pdf='';
function fixture(data,idb,prompt=()=>true,oldHistory=null,newHistory=null){
 const buttons=['Back-up nu','Complete export','Gegevens controleren'].map(textContent=>({textContent,closest:()=>({appendChild(){}})}));
 const section={textContent:'Stabiliteit & Back-up PRO',querySelectorAll:s=>s==='button'?buttons:[]};
 const status={textContent:'',innerHTML:''}; const history={innerHTML:''}; const values=new Map([['gioTestBetaald',JSON.stringify(compact)]]);const files=[];const messages=[];const confirms=[];
 if(oldHistory!==null)values.set(LEGACY_BACKUPS,oldHistory);if(newHistory!==null)values.set(EXPORT_HISTORY,newHistory);
 const c={data:structuredClone(data),gioLoadIndexedDB:async()=>structuredClone(idb),document:{querySelectorAll:()=>[section],getElementById:id=>id==='gioBackupHistory008'?history:id==='gioBackupStatus008'?status:{},createElement:()=>({click(){},remove(){}}),body:{appendChild(){}},head:{appendChild(){}}},localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,String(v))},Blob:class{constructor(parts){this.parts=parts}},URL:{createObjectURL:blob=>{files.push(JSON.parse(blob.parts[0]));return 'blob:fake'},revokeObjectURL(){}},setTimeout:()=>0,Date,JSON,Math,Array,Object,Map,Set,String,Number,alert:m=>messages.push(m),confirm:m=>{confirms.push(m);return prompt(m)}};
 c.window=c;vm.createContext(c);vm.runInContext(src,c);
 return{c,buttons,values,files,messages,confirms,status,history};
}
(async()=>{
 let f=fixture(base,base);await f.buttons[1].onclick();assert.equal(f.files.length,1);assert.equal(f.files[0].materiaal[0].pdf,large,'complete export must read full in-memory document bytes, not compact browser cache');assert.equal(f.values.get('gioTestBetaald'),JSON.stringify(compact),'export must not alter existing local data');
 f=fixture(compact,base);await f.buttons[1].onclick();assert.equal(f.files[0].materiaal[0].pdf,large,'matching full local snapshot can supplement missing attachment after confirmation');assert.ok(f.confirms.length);assert.equal(f.c.data.materiaal[0].pdf,'','recovery export must not mutate active administration');
 const unrelated=structuredClone(base);unrelated.materiaal[0].project='Different';f=fixture(compact,unrelated,()=>false);await f.buttons[1].onclick();assert.equal(f.files.length,0,'unsafe stale snapshot and declined incomplete export must not create backup');assert.ok(!f.values.has('gioLastMasterExport'));
 f=fixture(compact,unrelated,()=>true);await f.buttons[1].onclick();assert.equal(f.files.length,1);assert.equal(f.files[0].materiaal[0].pdf,'','unmatched snapshot must never inject a different record');assert.ok(!f.values.has('gioLastMasterExport'),'incomplete master export must not be marked complete');
 f=fixture(compact,base,()=>false);await f.buttons[1].onclick();assert.equal(f.files.length,0,'declined recovery stops without exporting silently');
 const two=structuredClone(compact);two.materiaal.push({...two.materiaal[0],pdfNaam:'another.pdf',pdf:'data:application/pdf;base64,NEW'});const old=structuredClone(base);old.materiaal.push({...two.materiaal[1],pdf:'data:application/pdf;base64,OLD'});f=fixture(two,old,()=>true);await f.buttons[1].onclick();assert.equal(f.files[0].materiaal[0].pdf,'','reject stored version if any newer active attachment differs');assert.equal(f.files[0].materiaal[1].pdf,'data:application/pdf;base64,NEW');
 f=fixture(compact,base);f.c.gioLoadIndexedDB=async()=>{f.c.data.uren.push({uren:1});return base};await f.buttons[1].onclick();assert.equal(f.files.length,0,'do not export stale snapshot after a concurrent edit');
 f=fixture(base,base,()=>true);f.c.gioLocalStorageWait=async()=>false;await f.buttons[1].onclick();assert.equal(f.files.length,1);assert.ok(!f.values.has('gioLastMasterExport'),'unconfirmed browser storage may not mark export complete');assert.match(f.status.textContent,/opslag niet bevestigd/);
 // A PRO receipt is an embedded file, unlike the old material receipt-number field.
 const pro=structuredClone(base);pro.materiaal.push({project:'Test',bonNaam:'PRO-bon.pdf',bon:large});pro.uitgaven.push({bonNaam:'PRO-foto.png',bon:'data:image/png;base64,ABCD'});pro.materiaal.push({bon:'RA-FICTIEF',oms:'old receipt number, no file'});
 f=fixture(pro,pro);f.buttons[2].onclick();assert.match(f.status.innerHTML,/✅/);await f.buttons[1].onclick();assert.equal(f.confirms.length,0);assert.ok(f.values.has('gioLastMasterExport'));assert.equal(f.files[0].materiaal[1].bon,large);assert.equal(JSON.parse(f.values.get(EXPORT_HISTORY))[0].complete,true);
 const missingPro=structuredClone(pro);missingPro.materiaal[1].bon='';
 f=fixture(missingPro,missingPro,()=>false);f.buttons[2].onclick();assert.match(f.status.innerHTML,/1 bijlage\(n\) zonder inhoud/,'missing named PRO receipt must be flagged during data check');await f.buttons[1].onclick();assert.equal(f.files.length,0,'declining incomplete PRO export must stop download');assert.ok(!f.values.has('gioLastMasterExport'));assert.match(f.confirms[0],/ONVOLLEDIGE/);
 f=fixture(missingPro,missingPro);f.values.set('gioLastMasterExport','previous-success');await f.buttons[1].onclick();let h=JSON.parse(f.values.get(EXPORT_HISTORY))[0];assert.equal(h.complete,false);assert.equal(h.missingAttachments,1);assert.match(h.file,/MASTER_ONVOLLEDIG_/);assert.equal(f.values.get('gioLastMasterExport'),'previous-success');assert.equal(f.files[0].materiaal[1].bon,'');assert.match(f.status.textContent,/Onvolledige reservekopie/);
 f=fixture(missingPro,missingPro);await f.buttons[0].onclick();h=JSON.parse(f.values.get(EXPORT_HISTORY))[0];assert.equal(h.master,false);assert.match(h.file,/PRO_ONVOLLEDIG_/);assert.equal(h.complete,false);
 f=fixture(missingPro,pro);await f.buttons[1].onclick();assert.match(f.confirms[0],/exact passende/);assert.equal(f.files[0].materiaal[1].bon,large);assert.equal(f.c.data.materiaal[1].bon,'');assert.ok(f.values.has('gioLastMasterExport'));
 const mixed=structuredClone(pro);mixed.materiaal[0].pdf='';mixed.materiaal[1].bon=' ';mixed.uitgaven[0].bon='data:image/png;base64,';mixed.projecten[0].pdfNaam='oud-project.pdf';mixed.projecten[0].pdf=null;mixed.materiaal.push({pdfNaam:'old.pdf',pdf:'',bonNaam:'new.pdf',bon:'RA-FICTIEF'});
 f=fixture(mixed,mixed);f.buttons[2].onclick();assert.match(f.status.innerHTML,/6 bijlage\(n\) zonder inhoud/,'each missing named field counts, including both schemas in a single row');await f.buttons[1].onclick();h=JSON.parse(f.values.get(EXPORT_HISTORY))[0];assert.equal(h.missingAttachments,6);assert.equal(h.complete,false);assert.equal(f.values.has('gioLastMasterExport'),false);
 console.log('PASS: full-memory export, both attachment schemas, missing-content warnings, incomplete filenames and history, exact matching recovery with approval, no active data mutation.');
 // The old export entry points use the same structural checks.
 const badSchema=structuredClone(base);delete badSchema.offertes;
 f=fixture(badSchema,badSchema,()=>false);assert.equal(await f.c.gioSafeBackupExport008(true),undefined);assert.equal(f.files.length,0);assert.match(f.confirms[0],/offertes/);
 f=fixture(badSchema,badSchema,()=>true);let result=await f.c.gioSafeBackupExport008(true);assert.equal(result.complete,false);assert.match(result.file,/ONVOLLEDIG/);assert.ok(!f.values.has('gioLastMasterExport'));
 f=fixture(base,base);result=await f.c.gioSafeBackupExport008(false);assert.equal(result.complete,true);assert.match(f.messages[0],/Back-up gemaakt/);assert.ok(!f.values.has('gioLastMasterExport'));
 // Older versions interleaved full auto snapshots and export metadata in one
 // browser key. Preserve the existing bytes and render only the relevant kind.
 const auto={id:'123456789',createdAt:'2026-12-29T20:12:21.000Z',reason:'FICTIEF automatische back-up',version:'MOBILE DEV 016',counts:{projecten:1,klanten:1},data:structuredClone(base)};
 const meta={at:'2026-12-29T20:13:00.000Z',records:3,file:'FICTIEF-oude-export.json',counts:{projecten:1},master:true,complete:true};
 const bad={note:'FICTIEF onbekend',data:{original:'niet wijzigen'}};
 const safeFilename={...meta,at:'2026-12-29T20:13:01.000Z',file:'<img src=x onerror=alert(1)>.json'};
 const legacy=JSON.stringify([auto,meta,bad,null,safeFilename]);
 f=fixture(base,base,()=>true,legacy);
 assert.match(f.history.innerHTML,/FICTIEF-oude-export.json/);
 assert.doesNotMatch(f.history.innerHTML,/Invalid Date|undefined|automatische back-up|<img src=x/);
 assert.match(f.history.innerHTML,/&lt;img/);
 await f.buttons[1].onclick();
 assert.equal(f.values.get(LEGACY_BACKUPS),legacy,'new export may not rewrite mixed legacy key');
 assert.equal(JSON.parse(f.values.get(EXPORT_HISTORY)).length,1);
 assert.match(f.history.innerHTML,/FICTIEF-oude-export.json/);
 assert.doesNotMatch(f.history.innerHTML,/Invalid Date|undefined/);
 f=fixture(base,base,()=>true,'{"not":"an array"}');
 await f.buttons[1].onclick();assert.equal(f.values.get(LEGACY_BACKUPS),'{"not":"an array"}');assert.match(f.history.innerHTML,/niet leesbaar/);
 f=fixture(base,base,()=>true,legacy,'not JSON');
 await f.buttons[1].onclick();assert.equal(f.values.get(EXPORT_HISTORY),'not JSON');assert.equal(f.values.get(LEGACY_BACKUPS),legacy);assert.equal(f.files.length,1);assert.match(f.messages[0],/historie/);
 const guardSrc=fs.readFileSync(path.join(__dirname,'../public/gio-data-guard.js'),'utf8');
 function guardFixture(raw){
  const values=new Map([[LEGACY_BACKUPS,raw]]),fields={},downloads=[],messages=[];
  const g={data:structuredClone(base),document:{readyState:'complete',getElementById:id=>fields[id]??={innerHTML:'',textContent:'',className:'',style:{}},createElement:()=>({click(){}})},localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))},Blob:class{constructor(parts){this.parts=parts}},URL:{createObjectURL:blob=>{downloads.push(JSON.parse(blob.parts[0]));return 'blob:fake'},revokeObjectURL(){}},alert:m=>messages.push(m),confirm:()=>true,setTimeout:()=>0,Date,JSON,Math,Array,Object,String,Number};
  g.window=g;vm.createContext(g);vm.runInContext(guardSrc,g);g.gioGuardInit();return {g,values,fields,downloads,messages};
 }
 let g=guardFixture(legacy);
 assert.equal(g.g.gioGuardGetBackups().length,1);
 assert.equal(g.values.get(LEGACY_BACKUPS),legacy,'opening guard only reads');
 assert.match(g.fields.gioGuardBackups.innerHTML,/FICTIEF automatische back-up/);
 assert.match(g.fields.gioGuardBackups.innerHTML,/niet-herkende/);
 assert.doesNotMatch(g.fields.gioGuardBackups.innerHTML,/Invalid Date|undefined|FICTIEF-oude-export.json/);
 g.g.gioGuardDownloadBackup(auto.id);assert.deepEqual(g.downloads[0],auto,'old embedded PDF and full snapshot remain downloadable');
 g.g.gioGuardBackupNow();let rows=JSON.parse(g.values.get(LEGACY_BACKUPS));
 assert.equal(g.g.gioGuardGetBackups().length,2);
 for(const original of [auto,meta,bad,null,safeFilename])assert.ok(rows.some(x=>JSON.stringify(x)===JSON.stringify(original)),'automatic save preserves legacy entries');
 g.g.gioGuardDeleteBackup(auto.id);rows=JSON.parse(g.values.get(LEGACY_BACKUPS));assert.equal(g.g.gioGuardGetBackups().length,1);
 for(const original of [meta,bad,null,safeFilename])assert.ok(rows.some(x=>JSON.stringify(x)===JSON.stringify(original)),'deleting a real snapshot must not delete unrelated metadata');
 g=guardFixture('{"not":"an array"}');assert.match(g.fields.gioGuardBackups.innerHTML,/niet leesbaar/);g.g.gioGuardBackupNow();assert.equal(g.values.get(LEGACY_BACKUPS),'{"not":"an array"}');assert.match(g.messages[0],/niet worden opgeslagen/);
 console.log('PASS: mixed legacy histories separated, old automatic snapshot exact download, export-only history, invalid dates removed, unknown data retained, no overwrite of malformed storage.');
 // Readiness and final-test screens must not mistake an export history row
 // for a restorable automatic snapshot.
 g=guardFixture(JSON.stringify([meta]));
 g.values.set('gioTestBetaald',JSON.stringify(base));
 g.g.gioCloudReadCheck=async()=>({ok:true,readOnly:true,hasMaster:false});
 g.g.fetch=async()=>({ok:false,json:async()=>({error:'fixture offline'})});
 for(const name of ['gio-live-readiness-pro.js','gio-final-live-test-005.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../public',name),'utf8'),g.g);
 await g.g.gioLiveReadyRefresh();await g.g.gioFinalLiveRun();
 assert.match(g.fields.gioLiveChecks.innerHTML,/Nog geen back-up/);
 assert.match(g.fields.gioFinalTestResults.innerHTML,/Maak nog een lokale backup/);
 g.values.set(LEGACY_BACKUPS,JSON.stringify([meta,auto]));
 await g.g.gioLiveReadyRefresh();await g.g.gioFinalLiveRun();
 assert.doesNotMatch(g.fields.gioLiveChecks.innerHTML,/Invalid Date|Nog geen back-up/);
 assert.match(g.fields.gioFinalTestResults.innerHTML,/1 backup\(s\)/);
 console.log('PASS: readiness and final test count only actual automatic snapshots, not export metadata.');


})().catch(err=>{console.error(err);process.exit(1)});
