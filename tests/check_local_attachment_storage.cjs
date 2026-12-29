const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../public/planner.html'),'utf8');
const src=html.slice(html.indexOf('// Keep the fast compact cache'),html.indexOf('function login(){'));
const marker='gioFullSnapshotRevisionV1',idbRev='fullDataRevisionV1';
const large='data:application/pdf;base64,'+'A'.repeat(65000);
const large2='data:image/png;base64,'+'B'.repeat(70000);
const base={klanten:[{naam:'FICTIEF'}],projecten:[],uren:[],planning:[],materiaal:[{id:1,pdfNaam:'test.pdf',pdf:large}],leveranciers:[],materialen:[],vrijedagen:[],uitgaven:[],klantBetalingen:[],activeClock:null,voorraad:[{naam:'test',foto:large2}]};
const copy=x=>structuredClone(x);
const compact=copy(base);compact.materiaal[0].pdf='';compact.voorraad[0].foto='';
const tick=ms=>new Promise(r=>setTimeout(r,ms));
function storage(raw=null,full=null,revision=null){
 const local=new Map(),idb=new Map();
 if(raw){local.set('gioTestBetaald',JSON.stringify(raw));local.set('gioBusinessPlannerData',JSON.stringify(raw));local.set('gioPlannerLastUpdate','1')}
 if(full)idb.set('fullData',copy(full));
 if(revision){
  const m=JSON.stringify({revision,updated:'1',compacted:true});
  local.set(marker,m);idb.set(idbRev,m);
 }
 return{local,idb,failRead:false,failWrite:false};
}
function browser(st,confirmAnswer=true){
 const fields=new Map(),messages=[],confirms=[];
 let renderCount=0,reloads=0;
 const doc={getElementById:k=>fields.get(k)||null,createElement:()=>({setAttribute(){},style:{}}),body:{appendChild(x){fields.set(x.id,x)}}};
 // Requests and transaction completion are deliberately asynchronous.
 function transaction(name,mode){
  const tx={error:null};let pending=0,ended=false,timer,changes=new Map();
  const deleted=Symbol('deleted');
  function finish(){clearTimeout(timer);timer=setTimeout(()=>{
   if(ended||pending)return;
   if(st.failCommitOnce&&changes.has('fullData')){st.failCommitOnce=false;return fail()}
   ended=true;for(const [k,v] of changes)v===deleted?st.idb.delete(k):st.idb.set(k,v);
   tx.oncomplete?.();
  },1)}
  function fail(){if(ended)return;ended=true;tx.error=new Error('fixture transaction failure');tx.onabort?.()}
  function request(action){const q={};pending++;setTimeout(()=>{if(ended)return;try{q.result=action();q.onsuccess?.()}catch(e){return fail()}pending--;finish()},2);return q}
  const store={
   get(k){return request(()=>{if(mode==='readonly'&&st.failRead)throw Error('fixture read failure');return copy(st.idb.get(k))})},
   put(v,k){if(mode!=='readwrite')throw Error('readonly');return request(()=>{if(st.failWrite)throw Error('fixture write failure');changes.set(k,copy(v));return k})},
   delete(k){if(mode!=='readwrite')throw Error('readonly');return request(()=>{if(st.failWrite)throw Error('fixture write failure');changes.set(k,deleted)})}
  };
  tx.abort=fail;
  tx.objectStore=()=>store;finish();return tx;
 }
 const db={transaction,close(){}};
 const idb={open(){const q={};setTimeout(()=>{q.result=db;q.onsuccess?.()},2);return q}};
 const c={data:copy(base),document:doc,indexedDB:idb,localStorage:{getItem:k=>st.local.get(k)??null,setItem:(k,v)=>{if(st.failLocalKeyOnce===k){delete st.failLocalKeyOnce;throw Error('fixture cache quota')}st.local.set(k,String(v))},removeItem:k=>st.local.delete(k)},location:{reload(){reloads++}},console,setTimeout,clearTimeout,confirm:m=>{confirms.push(m);return confirmAnswer},render:()=>{renderCount++;},initDates(){},ensureProject(){},currentUser:'',loginScreen:{style:{}},currentUserLabel:{},lastSync:{},Date,Math,JSON,Object,Array,String,Promise};
 c.window=c;vm.createContext(c);vm.runInContext(src,c);
 return {c,confirms,get status(){return fields.get('gioLocalStorageWarning')?.textContent||''},get renders(){return renderCount},get reloads(){return reloads}};
}
async function load(f){f.c.load();return f.c.gioLocalStorageWait()}
(async()=>{
 let st=storage(),f=browser(st);
 assert.equal(await load(f),true);
 assert.equal(f.c.save(),true);assert.equal(await f.c.gioLocalStorageWait(),true);
 assert.equal(JSON.parse(st.local.get('gioTestBetaald')).materiaal[0].pdf,'','fast cache remains compact');
 assert.equal(st.idb.get('fullData').materiaal[0].pdf,large);
 assert.equal(st.idb.get(idbRev),st.local.get(marker),'paired commit');
 f=browser(st);assert.equal(await load(f),true);
 assert.equal(f.c.data.materiaal[0].pdf,large,'restart restores full document');
 assert.equal(f.c.data.voorraad[0].foto,large2,'restart restores other large data URIs');
 assert.equal(f.confirms.length,0,'paired new snapshot does not need legacy confirmation');
 assert.equal(f.c.data.uren.length,0);
 assert.equal(f.renders,2,'render compact and then retained attachments');
 // Edits and two rapid saves must preserve full bytes, newest record wins.
 f.c.data.uren.push({uren:1});assert.equal(f.c.save(),true);
 f.c.data.uren.push({uren:2});assert.equal(f.c.save(),true);
 assert.equal(await f.c.gioLocalStorageWait(),true);
 f=browser(st);assert.equal(await load(f),true);assert.equal(f.c.data.uren.length,2);
 assert.equal(f.c.data.materiaal[0].pdf,large);
 // Deliberate deletion (including same named record) must stay deleted.
 f.c.data.materiaal[0].pdf='';assert.equal(f.c.save(),true);assert.equal(await f.c.gioLocalStorageWait(),true);
 f=browser(st);assert.equal(await load(f),true);assert.equal(f.c.data.materiaal[0].pdf,'');
 assert.equal(f.c.data.voorraad[0].foto,large2);
 // A different tab saves since this tab loaded. Refuse stale save, not just stale attachment.
 let other=browser(st);assert.equal(await load(other),true);
 other.c.data.uren.push({uren:3});assert.equal(other.c.save(),true);assert.equal(await other.c.gioLocalStorageWait(),true);
 assert.equal(f.c.gioLocalStorageCanSync(),false,'stale tab cannot send even before its next save');
 const before=st.local.get('gioTestBetaald');f.c.data.uren.push({uren:4});
 assert.equal(f.c.save(),false);assert.equal(st.local.get('gioTestBetaald'),before);
 assert.equal(await f.c.gioLocalStorageWait(),false);
 // Legacy unpaired content requires approval, never writes to the database.
 st=storage(compact,base);f=browser(st,false);
 assert.equal(await load(f),false);assert.equal(f.c.data.materiaal[0].pdf,'');assert.equal(f.confirms.length,1);assert.equal(f.c.save(),false);
 assert.equal(st.idb.get('fullData').materiaal[0].pdf,large);
 f=browser(st,true);assert.equal(await load(f),true);assert.equal(f.c.data.materiaal[0].pdf,large);
 assert.equal(st.local.has(marker),false);assert.equal(st.idb.has(idbRev),false);assert.equal(f.c.gioLocalStorageCanSync(),false,'recovering an old local attachment does not authorize cloud sync');assert.equal(f.c.save(),true);assert.equal(await f.c.gioLocalStorageWait(),true);assert.equal(f.c.gioLocalStorageCanSync(),true);
 // Existing full bytes imported without compaction are not treated as a conflict.
 st=storage(base,base);f=browser(st);assert.equal(await load(f),true);assert.equal(f.confirms.length,0);
 // Same filename and same compact cache do not authorize a mismatched revision.
 st=storage(compact,base,'current');st.idb.set(idbRev,'stale');f=browser(st);
 assert.equal(await load(f),false);assert.equal(f.c.data.materiaal[0].pdf,'');assert.equal(await f.c.gioLoadIndexedDB(),null);
 assert.equal(f.c.save(),false);assert.equal(st.idb.get(idbRev),'stale');
 // Same revision but another non-attachment field: reject the entire snapshot.
 st=storage(compact,base,'current');st.idb.get('fullData').uren.push({uren:9});f=browser(st);
 assert.equal(await load(f),false);assert.equal(f.c.data.materiaal[0].pdf,'');assert.equal(st.idb.get('fullData').uren.length,1);
 // Cache changes while a read is outstanding; nothing auto-merges.
 st=storage(compact,base,'current');f=browser(st);f.c.load();
 st.local.set('gioPlannerLastUpdate','changed');assert.equal(await f.c.gioLocalStorageWait(),false);
 assert.equal(f.c.data.materiaal[0].pdf,'');
 // A premature edit is not labeled persisted or allowed to destroy stored bytes.
 st=storage(compact,base,'current');f=browser(st);f.c.load();
 f.c.data.uren.push({uren:99});assert.equal(f.c.save(),false);assert.equal(await f.c.gioLocalStorageWait(),false);
 assert.equal(f.c.data.uren.length,1);assert.equal(st.idb.get('fullData').materiaal[0].pdf,large);
 // Failed transaction is visible and cloud stays blocked. Previous full data is intact.
 st=storage(compact,base,'current');f=browser(st);assert.equal(await load(f),true);
 st.failWrite=true;f.c.data.uren.push({uren:8});assert.equal(f.c.save(),true);
 assert.equal(await f.c.gioLocalStorageWait(),false);assert.match(f.status,/mislukt/);
 assert.equal(st.idb.get('fullData').uren.length,0);
 assert.equal(st.idb.get('fullData').materiaal[0].pdf,large);
 // Refresh of the failed save cannot erase the still-open edit.
 f.c.load();assert.equal(f.c.data.uren.length,1);
 st=storage(compact,base,'current');st.failRead=true;f=browser(st);assert.equal(await load(f),false);
 console.log('PASS: full local save, reload, large photos/PDFs, rapid saves, intentional deletion, stale tab, explicit legacy recovery, version mismatch, concurrent cache edit, early save and IDB failures.');
 // MASTER transaction: restore a large exact document and retain the prior data.
 st=storage(compact,base,'current');f=browser(st);assert.equal(await load(f),true);
 const newData=copy(base);newData.uren.push({uren:17});newData.materiaal[0].pdf='data:application/pdf;base64,'+'C'.repeat(3900000);
 const oldActive=copy(f.c.data);
 assert.equal(await f.c.gioRestoreLocalSnapshot(newData),true);
 assert.equal(f.c.data.materiaal[0].pdf,newData.materiaal[0].pdf);
 assert.equal(st.idb.get('fullData').materiaal[0].pdf,newData.materiaal[0].pdf);
 assert.equal(JSON.parse(st.local.get('gioTestBetaald')).materiaal[0].pdf,'');
 assert.equal(st.idb.get(idbRev),st.local.get(marker));
 assert.deepEqual((await f.c.gioReadPreviousMasterRestore()).data,oldActive);
 assert.equal(JSON.parse(st.local.get('gioCloudSyncMetaV027')).blocked,true);
 assert.equal(st.local.get('gioCloudPendingV027'),'1');
 assert.equal(st.idb.has('masterRestoreJournalV1'),false);
 f=browser(st);assert.equal(await load(f),true);assert.equal(f.c.data.materiaal[0].pdf,newData.materiaal[0].pdf);
 // Failure on the second cache write rolls back the first write and marker.
 // Failure after the cache writes but before IDB completes rolls back as well.
 for(const fault of ['failLocalKeyOnce','failCommitOnce','failWrite']){
  st=storage(compact,base,'current');f=browser(st);assert.equal(await load(f),true);
  st.local.set('gioCloudSyncMetaV027',JSON.stringify({protocol:3,token:'original',blocked:false}));
  st.local.set('gioCloudPendingV027','1');
  const oldLocal=Object.fromEntries(st.local),oldIdb=Object.fromEntries(st.idb),oldData=copy(f.c.data);
  st[fault]=fault==='failLocalKeyOnce'?'gioBusinessPlannerData':true;
  await assert.rejects(f.c.gioRestoreLocalSnapshot(newData),/behouden/);
  assert.deepEqual(Object.fromEntries(st.local),oldLocal,fault+' cache');
  assert.deepEqual(Object.fromEntries(st.idb),oldIdb,fault+' IDB');
  assert.deepEqual(copy(f.c.data),oldData,fault+' active');
  assert.equal(await f.c.gioLocalStorageWait(),true);
 }
 // The cloud pull uses the same durable transaction, but stores its own
 // prior snapshot and does not change the last manual MASTER-import timestamp.
 st=storage(compact,base,'current');f=browser(st);assert.equal(await load(f),true);
 assert.equal(await f.c.gioRestoreCloudSnapshot(newData,()=>true).catch(()=>false),false,'unapproved cloud operation rejected');
 f.c.gioCloudCanApplyRemoteSnapshot=()=>true;
 st.local.set('gioLastSafeMasterImport','previous-manual');
 const beforeCloud=copy(f.c.data);
 assert.equal(await f.c.gioRestoreCloudSnapshot(newData,()=>true),true);
 assert.deepEqual((await f.c.gioReadPreviousCloudRestore()).data,beforeCloud);
 assert.equal(await f.c.gioReadPreviousMasterRestore(),null);
 assert.equal(st.local.get('gioLastSafeMasterImport'),'previous-manual');
 assert.equal(JSON.parse(st.local.get('gioCloudSyncMetaV027')).lastAction,'cloud-pull-local');
 assert.equal(JSON.parse(st.local.get('gioCloudSyncMetaV027')).blocked,true);
 assert.equal(st.idb.get('fullData').materiaal[0].pdf,newData.materiaal[0].pdf);
 for(const fault of ['failLocalKeyOnce','failCommitOnce']){
  const oldLocal=Object.fromEntries(st.local),oldIdb=Object.fromEntries(st.idb),oldData=copy(f.c.data);
  st[fault]=fault==='failLocalKeyOnce'?'gioBusinessPlannerData':true;
  await assert.rejects(f.c.gioRestoreCloudSnapshot(base,()=>true),/behouden/);
  assert.deepEqual(Object.fromEntries(st.local),oldLocal);assert.deepEqual(Object.fromEntries(st.idb),oldIdb);assert.deepEqual(copy(f.c.data),oldData);
 }
 let checks=0;await assert.rejects(f.c.gioRestoreCloudSnapshot(base,()=>++checks<3),/behouden/);
 assert.equal(f.c.data.materiaal[0].pdf,newData.materiaal[0].pdf);
 assert.deepEqual((await f.c.gioReadPreviousCloudRestore()).data,beforeCloud);
 console.log('PASS: cloud pull uses independent full previous snapshot, transactional rollback, and stops if local state changes before commit.');
 // Simulate an interrupted transaction with a durable journal and a partly
 // modified cache; fresh startup restores the exact earlier fields, then reloads.
 st=storage(compact,base,'current');f=browser(st);assert.equal(await load(f),true);
 const journalBefore=f.c.gioRestoreFields(),journalAfter={...journalBefore,[marker]:'{"revision":"interrupted","updated":"2","compacted":true}',gioTestBetaald:JSON.stringify({...compact,uren:[{uren:22}]}),gioPlannerLastUpdate:'2'};
 st.idb.set('masterRestoreJournalV1',{id:'interrupted',priorRevision:st.idb.get(idbRev),before:journalBefore,after:journalAfter});
 st.local.set(marker,journalAfter[marker]);st.local.set('gioTestBetaald',journalAfter.gioTestBetaald);
 f=browser(st);assert.equal(await load(f),false);assert.equal(f.reloads,1);
 assert.equal(st.idb.has('masterRestoreJournalV1'),false);
 assert.equal(st.local.get(marker),journalBefore[marker]);assert.equal(st.local.get('gioTestBetaald'),journalBefore.gioTestBetaald);
 f=browser(st);assert.equal(await load(f),true);assert.equal(f.c.data.materiaal[0].pdf,large);assert.equal(f.c.data.uren.length,0);
 // A newer unrelated tab cache must not be overwritten by crash recovery.
 st=storage(compact,base,'current');f=browser(st);assert.equal(await load(f),true);
 const original=f.c.gioRestoreFields();st.idb.set('masterRestoreJournalV1',{id:'stale',priorRevision:st.idb.get(idbRev),before:original,after:{...original,gioPlannerLastUpdate:'3'}});
 st.local.set('gioPlannerLastUpdate','another-tab');
 f=browser(st);assert.equal(await load(f),false);assert.equal(f.reloads,0);
 assert.equal(st.local.get('gioPlannerLastUpdate'),'another-tab');assert.equal(st.idb.has('masterRestoreJournalV1'),true);
 console.log('PASS: MASTER restore large exact bytes, prior copy, cloud blocked, cache quota rollback, IDB commit abort rollback, interrupted journal recovery, unrelated tab protection.');

})().catch(err=>{console.error(err);process.exit(1)});
