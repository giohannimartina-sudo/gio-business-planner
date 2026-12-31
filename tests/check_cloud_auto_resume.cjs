const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const os=require('node:os');
const {webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gio-sync-test-'));
const database=path.join(temp,'synthetic.sqlite');
const db = new DatabaseSync(database);
db.exec('PRAGMA journal_mode=WAL; DROP TABLE IF EXISTS sync_state; CREATE TABLE sync_state(device_key TEXT PRIMARY KEY,payload TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL);');
// Synthetic attachment transport fixtures: exact bytes matter, content rendering
// is independently exercised by the real Chromium test using valid PDF/PNG files.
const receipt='data:application/pdf;base64,'+Buffer.alloc(65536,65).toString('base64');
const photo='data:image/png;base64,'+Buffer.alloc(65536,90).toString('base64');
const base = {klanten:[{naam:'FICTIEF A'}],projecten:[{naam:'FICTIEF PROJECT',klant:'FICTIEF A'}],uren:[],materiaal:[{id:'FICTIEF-BON',bonNaam:'FICTIEVE.pdf',bon:receipt},{id:'FICTIEF-HISTORISCH-VERLOREN',pdfNaam:'FICTIEF-HISTORISCH.pdf',pdf:''}],uitgaven:[{id:'FICTIEF-FOTO',bonNaam:'FICTIEVE.png',bon:photo}],medewerkers:[],ritten:[],facturen:[],offertes:[],planning:[],vrijedagen:[],kmRegistraties:[],klantBetalingen:[]};
function attachments(d,label){assert.equal(d.materiaal.find(x=>x.id==='FICTIEF-BON')?.bon,receipt,label+' PDF bytes missing');assert.equal(d.uitgaven.find(x=>x.id==='FICTIEF-FOTO')?.bon,photo,label+' photo bytes missing');assert.equal(d.materiaal.find(x=>x.id==='FICTIEF-HISTORISCH-VERLOREN')?.pdf,'',label+' known absent receipt should remain unchanged');}
const initialRevision = '2026-12-22T10:00:00.123456+00:00';
db.prepare('INSERT INTO sync_state VALUES(?,?,?,?)').run('gio-master',JSON.stringify(base),initialRevision,'testfixture');
const row = () => { const r=db.prepare('SELECT * FROM sync_state WHERE device_key=?').get('gio-master');return r?{...r,payload:JSON.parse(r.payload)}:null; };
const owner='11111111-1111-4111-8111-111111111111';
const auth='https://sandboxauth.supabase.co', master='https://sandboxmaster.supabase.co';
Object.assign(process.env,{GIO_SYNC_OWNER_ID:owner,NEXT_PUBLIC_SUPABASE_URL:auth,NEXT_PUBLIC_SUPABASE_ANON_KEY:'sandbox-public',SUPABASE_URL:master,SUPABASE_SECRET_KEY:'sb_secret_synthetic_never_real',GIO_SYNC_ALLOW_WRITES:'true',VERCEL_ENV:'production'});
let routeCalls=[], fakeDbCalls=[], barrier=null;
const sleep = n=>new Promise(r=>setTimeout(r,n));
// Non-local network requests are not allowed at all. Supabase Auth and PostgREST
// contracts are simulated by the fixture; writes are actual SQLite transactions.
global.fetch = async (input,opts={})=>{
  const u=new URL(String(input)),method=opts.method||'GET';
  if(u.origin===auth&&u.pathname==='/auth/v1/user'){
    assert.equal(opts.headers.apikey,'sandbox-public');
    return opts.headers.Authorization==='Bearer sandbox-owner'?Response.json({id:owner}):Response.json({}, {status:401});
  }
  assert.equal(u.origin,master,'network blocked outside synthetic backend');assert.equal(u.pathname,'/rest/v1/gio_sync_state');assert.equal(opts.headers.apikey,'sb_secret_synthetic_never_real');
  fakeDbCalls.push(method);
  if(method==='GET'){
    const snapshot=row(), selection=u.searchParams.get('select');
    if(barrier&&selection.includes('payload')){
      const b=barrier;
      await new Promise(resolve=>{b.resolve.push(resolve);if(b.resolve.length===2){barrier=null;for(const f of b.resolve)f();}});
    }
    const result = selection==='updated_at' ? (snapshot?{updated_at:snapshot.updated_at}:null) : snapshot;
    return Response.json(result?[result]:[]);
  }
  if(method==='PATCH'){
    const expected=u.searchParams.get('updated_at').slice(3), change=JSON.parse(opts.body);
    const out=db.prepare('UPDATE sync_state SET payload=?,updated_at=?,updated_by=? WHERE device_key=? AND updated_at=?').run(JSON.stringify(change.payload),change.updated_at,change.updated_by,'gio-master',expected);
    return Response.json(out.changes===1?[row()]:[]);
  }
  if(method==='POST'){
    const x=JSON.parse(opts.body);
    try{db.prepare('INSERT INTO sync_state VALUES(?,?,?,?)').run(x.device_key,JSON.stringify(x.payload),x.updated_at,x.updated_by);return Response.json([row()]);}catch(e){if(String(e.message).includes('UNIQUE'))return Response.json({}, {status:409});throw e}
  }
  throw Error('unsupported fake method');
};
(async () => {
 const route = await import(pathToFileURL(root+'/app/api/gio-sync/route.js'));
 const diag = await import(pathToFileURL(root+'/app/api/gio-sync-test/route.js'));
 const server = http.createServer(async(req,res)=>{
  try{
   if(req.url.startsWith('/api/gio-sync')){
    let b='';for await(const s of req)b+=s;
    const m=req.method, r=new Request('http://localhost'+req.url,{method:m,headers:req.headers,...(m==='POST'?{body:b}:{})});
    const result=await(req.url.startsWith('/api/gio-sync-test')?diag.GET(r):route[m](r));routeCalls.push({url:req.url,method:m,status:result.status});
    res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());return;
   }
   res.writeHead(404).end();
  }catch(err){console.error('fixture error:',err.message);res.writeHead(500).end('fixture error')}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const vm=require('node:vm');
 const clientSource=fs.readFileSync(root+'/public/gio-cloud-sync-pro.js','utf8');
 function request(method,path,opts={}){
   return new Promise((resolve,reject)=>{
    const u=new URL(path,url);assert.equal(u.origin,url);
    const headers=opts.headers||{};
    const body=opts.data?JSON.stringify(opts.data):opts.body;
    const r=http.request(u,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{})}},response=>{
      let text='';response.on('data',d=>text+=d);response.on('end',()=>resolve(new Response(text,{status:response.statusCode,headers:response.headers})));
    });r.on('error',reject);r.end(body);
   });
 }
 function createDevice(name, previous=null){
   const store=previous?.store||new Map(), events={}, timers=new Set(), statuses=[];
   const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
   const data=JSON.parse(localStorage.getItem('fixtureData')||'null')||{klanten:[],projecten:[],uren:[],materiaal:[],uitgaven:[],medewerkers:[],ritten:[],facturen:[],offertes:[],planning:[],vrijedagen:[],kmRegistraties:[],klantBetalingen:[]};
   const emptyDoc={readyState:'complete',getElementById:()=>null,querySelector:()=>null};
   const device={
    data,localStorage,document:emptyDoc,navigator:{onLine:true,userAgent:name==='mobile'?'Android':'Desktop'},
    confirm:()=>device.acceptConfirm,prompt:()=>null,acceptConfirm:true,
    validCloudSession:async()=>({access_token:'sandbox-owner'}),
    save:()=>{localStorage.setItem('fixtureData',JSON.stringify(data));localStorage.setItem('gioPlannerLastUpdate',String(Date.now()));},
    // Transaction seam only: actual IndexedDB/rollback is exercised separately
    // by the storage regression and real browser tests.
    gioRestoreCloudSnapshot:async(payload,canApply)=>{
      if(!device.gioCloudCanApplyRemoteSnapshot()||!canApply()||device.failRestore)throw Error('fixture cloud transaction refused');
      const prior=JSON.parse(JSON.stringify(data));
      const revision=String(Date.now())+'-fixture';
      store.set('fixtureCloudPrevious',JSON.stringify({at:new Date().toISOString(),data:prior}));
      Object.keys(data).forEach(k=>delete data[k]);Object.assign(data,JSON.parse(JSON.stringify(payload)));
      store.set('fixtureData',JSON.stringify(data));store.set('gioPlannerLastUpdate',revision);
      store.set('gioCloudSyncMetaV027',JSON.stringify({...JSON.parse(store.get('gioCloudSyncMetaV027')||'{}'),protocol:3,token:revision,blocked:true,dirty:true,localHash:null,lastAction:'cloud-pull-local'}));
      store.set('gioCloudPendingV027','1');return true;
    },
    gioReadPreviousCloudRestore:async()=>JSON.parse(store.get('fixtureCloudPrevious')||'null'),
    render:()=>{},cloudStatusMsg:t=>statuses.push(t),show:()=>{},
    fetch:async(path,opts)=>{if(!device.navigator.onLine)throw Error('offline');return request(opts.method,path,opts);},
    setTimeout:(fn,delay)=>{const t=setTimeout(()=>{timers.delete(t);fn();},Math.max(1,delay*0.02));timers.add(t);return t;},
    clearTimeout:t=>{clearTimeout(t);timers.delete(t);},
    setInterval:(fn,delay)=>{const t=setInterval(fn,Math.max(1,delay*0.02));timers.add(t);return t;},
    addEventListener:(event,fn)=>(events[event]??=[]).push(fn),console,Date,JSON,Math,Response,crypto:webcrypto,TextEncoder,Uint8Array
   };
   device.window=device;
   device.addFixtureProject=name=>{data.projecten.push({naam:name,klant:'FICTIEF A'});device.save();};
   device.setOnline=online=>{device.navigator.onLine=online;for(const f of events[online?'online':'offline']||[])f();};
   device.stop=()=>{for(const t of timers){clearTimeout(t);clearInterval(t);}timers.clear();};
   vm.runInContext(clientSource,vm.createContext(device));
   return {d:device,store,statuses};
 }
 let passed=[],findings=[];
 const pass=x=>{passed.push(x);console.log('PASS:',x)};
 const journal=dev=>JSON.parse(dev.store.get('gioCloudSyncMetaV027')||'{}');
 const pending=dev=>dev.store.get('gioCloudPendingV027')==='1'||journal(dev).dirty===true;
 const projects=dev=>dev.d.data.projecten.map(x=>x.naam);
 const cloudHas=name=>row().payload.projecten.some(x=>x.naam===name);
 async function until(fn,ms=2000){const t=Date.now();while(!await fn()){if(Date.now()-t>ms)throw Error('timed out');await sleep(15)}}
 let A=createDevice('desktop'), B=createDevice('mobile');
 try{
  await sleep(100);
  const noToken=await request('GET','/api/gio-sync');assert.equal(noToken.status,401);pass('unauthenticated client blocked');
  assert.equal(await A.d.gioCloudPull(),true);assert.equal(await B.d.gioCloudPull(),true);
  assert.deepEqual(projects(A),['FICTIEF PROJECT']);assert.deepEqual(projects(B),['FICTIEF PROJECT']);attachments(A.d.data,'initial desktop pull');attachments(B.d.data,'initial mobile pull');
  assert.equal(pending(A),false);assert.equal(pending(B),false);
  assert.equal(fakeDbCalls.filter(x=>x!=='GET').length,0);pass('desktop and mobile retrieve identical fictitious data, no write on pull');
  // Failed/pending local attachment persistence must prevent both directions.
  A.d.gioLocalStorageWait=async()=>false;A.d.gioLocalStorageCanSync=()=>false;
  const guardedRequests=routeCalls.length;assert.equal(await A.d.gioCloudPull(),false);assert.equal(await A.d.gioCloudPush(),false);assert.equal(routeCalls.length,guardedRequests);
  delete A.d.gioLocalStorageWait;delete A.d.gioLocalStorageCanSync;pass('unconfirmed browser storage blocks cloud pull and push');
  const originalJournal=A.store.get('gioCloudSyncMetaV027'),originalLocal=JSON.stringify(A.d.data);
  assert.equal(await A.d.gioCloudRestore(),false);
  let sources;A.d.gioSafeMasterSources007=(descriptors,title)=>{sources=descriptors;assert.match(title,/cloud-herstelkopieën/);return true};
  assert.equal(await A.d.gioCloudRestore(),true);assert.deepEqual(Array.from(sources,x=>x.key),['cloudPullPreviousV1','gioCloudLocalSnapshotV027','gioCloudAutoSnapshotV030']);assert.ok(sources[0].snapshot.data);
  assert.equal(A.store.get('gioCloudSyncMetaV027'),originalJournal);assert.equal(JSON.stringify(A.d.data),originalLocal);
  delete A.d.gioSafeMasterSources007;pass('cloud local restore delegates to validated source chooser without writing data or journal');
  A.d.save();
  await until(()=>!pending(A));await sleep(150);
  assert.equal(fakeDbCalls.filter(x=>x!=='GET').length,0);pass('saving unchanged data does not advance the cloud revision');
  B.d.document.activeElement={tagName:'INPUT'};
  A.d.gioSafeMasterPreviewActive007=()=>true;
  A.d.addFixtureProject('FICTIEF DESKTOP');
  assert.equal(pending(A),true);
  assert.equal(await A.d.gioCloudPush(),false);assert.equal(await A.d.gioCloudPull(),false);
  await sleep(700);assert.ok(!cloudHas('FICTIEF DESKTOP'));
  delete A.d.gioSafeMasterPreviewActive007;pass('manual and automatic push wait during a local restore preview');
  await until(()=>cloudHas('FICTIEF DESKTOP'));await until(()=>!pending(A));attachments(row().payload,'auto write');pass('automatic save after local edit persists to isolated database with intact attachment bytes');
  await sleep(700);
  assert.ok(!projects(B).includes('FICTIEF DESKTOP'));pass('automatic pull is deferred while a form input is focused');
  B.d.document.activeElement=null;
  B.d.gioSafeMasterPreviewActive007=()=>true;
  await sleep(700);assert.ok(!projects(B).includes('FICTIEF DESKTOP'));
  delete B.d.gioSafeMasterPreviewActive007;pass('automatic cloud pull waits during local restore preview');
  // Idle receiver picks up the new revision through its own scheduled tick.
  await until(()=>projects(B).includes('FICTIEF DESKTOP')&&journal(B).localHash&&!journal(B).blocked);
  assert.equal(pending(B),false);attachments(B.d.data,'auto mobile pull');pass('idle mobile automatically receives the desktop revision with intact attachment bytes despite a previously confirmed missing receipt');
  // Simultaneous offline edits on the old base must not be overwritten on reconnect.
  B.d.setOnline(false);B.d.addFixtureProject('FICTIEF MOBIEL CONFLICT');
  await until(()=>JSON.parse(B.store.get('gioCloudSyncMetaV027')).localHash!==null);
  A.d.addFixtureProject('FICTIEF DESKTOP TWEE');
  await until(()=>cloudHas('FICTIEF DESKTOP TWEE'));await until(()=>!pending(A));
  B.d.setOnline(true);
  await until(()=>JSON.parse(B.store.get('gioCloudSyncMetaV027')).blocked===true);
  assert.ok(pending(B));assert.ok(projects(B).includes('FICTIEF MOBIEL CONFLICT'));assert.ok(!cloudHas('FICTIEF MOBIEL CONFLICT'));assert.ok(cloudHas('FICTIEF DESKTOP TWEE'));
  // Conflict survives a full restart without automatic retry or loss of the local edit.
  B.d.stop();B=createDevice('mobile',B);await sleep(1300);
  assert.ok(pending(B));assert.ok(projects(B).includes('FICTIEF MOBIEL CONFLICT'));assert.ok(!cloudHas('FICTIEF MOBIEL CONFLICT'));
  pass('older device cannot overwrite a newer revision; local edit and persistent conflict remain after restart');
  B.d.acceptConfirm=false;assert.equal(await B.d.gioCloudPull(),false);assert.ok(projects(B).includes('FICTIEF MOBIEL CONFLICT'));pass('cancel pull preserves unsent local change');
  B.d.acceptConfirm=true;assert.equal(await B.d.gioCloudPull(),true);
  const backup=JSON.parse(B.store.get('fixtureCloudPrevious')).data.projecten.map(x=>x.naam);
  assert.ok(backup.includes('FICTIEF MOBIEL CONFLICT'));assert.ok(projects(B).includes('FICTIEF DESKTOP'));attachments(JSON.parse(B.store.get('fixtureCloudPrevious')).data,'conflict rescue snapshot');attachments(B.d.data,'post-conflict pull');pass('confirmed pull preserves a local snapshot of unsent changes and attachment bytes');
  A.d.setOnline(false);A.d.addFixtureProject('FICTIEF OFFLINE');
  await sleep(150);assert.equal(cloudHas('FICTIEF OFFLINE'),false);assert.equal(pending(A),true);
  A.d.setOnline(true);await until(()=>cloudHas('FICTIEF OFFLINE'));await until(()=>!pending(A));pass('offline edit stays local and syncs automatically on reconnect in same session');
  A.d.setOnline(false);A.d.addFixtureProject('FICTIEF HERSTART');
  await until(()=>JSON.parse(A.store.get('gioCloudSyncMetaV027')).localHash!==null);
  assert.equal(pending(A),true);A.d.stop();A=createDevice('desktop',A);
  await until(()=>cloudHas('FICTIEF HERSTART'));await until(()=>!pending(A));
  assert.ok(projects(A).includes('FICTIEF HERSTART'));pass('verified offline edit resumes automatically after restart');
  // Untracked or damaged local storage cannot be trusted simply because the
  // journal says that a known revision was synchronized.
  A.d.setOnline(false);A.d.addFixtureProject('FICTIEF GEWACHT');
  await until(()=>JSON.parse(A.store.get('gioCloudSyncMetaV027')).localHash!==null);
  A.d.stop();
  const tampered=JSON.parse(A.store.get('fixtureData'));tampered.projecten.push({naam:'FICTIEF ONBEKEND',klant:'FICTIEF A'});
  A.store.set('fixtureData',JSON.stringify(tampered));A=createDevice('desktop',A);
  await sleep(1400);assert.ok(projects(A).includes('FICTIEF ONBEKEND'));assert.ok(!cloudHas('FICTIEF ONBEKEND'));assert.ok(!cloudHas('FICTIEF GEWACHT'));assert.ok(pending(A));
  pass('untracked local change during restart is never sent or replaced automatically');
  // Pause automatic polling before intentionally racing the HTTP routes.
  A.d.stop();B.d.stop();
  // Two simultaneous API writes from the same revision, force both to read before either conditional update.
  const before=row();barrier={resolve:[]};
  const send=p=>request('POST','/api/gio-sync',{headers:{authorization:'Bearer sandbox-owner'},data:{device_key:'gio-master',base_updated_at:before.updated_at,payload:{...base,projecten:[{naam:p,klant:'FICTIEF A'}]}}});
  const writes=await Promise.all([send('FICTIEF CONCURRENT A'),send('FICTIEF CONCURRENT B')]);
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);assert.equal(row().payload.projecten.length,1);pass('two simultaneous writes: exactly one commits, the other returns conflict');
  // Deployed preview policy remains read-only even with write opt-in.
  const prev=row();process.env.VERCEL_ENV='preview';
  const readonly=await request('POST','/api/gio-sync',{headers:{authorization:'Bearer sandbox-owner'},data:{device_key:'gio-master',base_updated_at:prev.updated_at,payload:base}});
  assert.equal(readonly.status,403);assert.deepEqual(row(),prev);pass('Vercel preview cannot write, including with allow-writes flag');
  // Verify persistence after opening a second real database connection.
  const reopened=new DatabaseSync(database);const persisted=reopened.prepare('SELECT updated_at,payload FROM sync_state WHERE device_key=?').get('gio-master');
  assert.equal(persisted.updated_at,row().updated_at);assert.deepEqual(JSON.parse(persisted.payload),row().payload);attachments(JSON.parse(persisted.payload),'reopened database');reopened.close();pass('committed synthetic data and attachment bytes survive reopening disk database');
  assert.equal(findings.length,0);console.log(JSON.stringify({passed,findings,backend:'SQLite on disk with simulated Supabase REST and auth',network:'loopback only',requests:routeCalls.length,writes:fakeDbCalls.filter(x=>x==='PATCH'||x==='POST').length},null,2));
 }finally{A.d.stop();B.d.stop();await new Promise(r=>server.close(r));db.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
