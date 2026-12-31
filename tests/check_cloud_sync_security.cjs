const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const owner='11111111-1111-4111-8111-111111111111';
const auth='https://loginproject.supabase.co', master='https://masterproject.supabase.co';
const revision='2026-12-22T11:00:00.123456+00:00';
const lost={datum:'2026-07-14',bedrag:5,bonNaam:'FICTIEF-VERLOREN.pdf',bon:''};
const secondLost={...lost,bedrag:10};
const attached={...lost,bon:'data:application/pdf;base64,JVBERg=='};
const payload={klanten:[{naam:'Test'}],projecten:[],uren:[],offertes:[],facturen:[],planning:[],uitgaven:[],materiaal:[],vrijedagen:[],kmRegistraties:[],klantBetalingen:[]};
const req=(method='GET',body,token='owner',query='')=>new Request('https://example.test/api/gio-sync'+query,{method,headers:token?{Authorization:'Bearer '+token,'Content-Type':'application/json'}:{},...(body?{body:JSON.stringify(body)}:{})});
function config(){Object.assign(process.env,{GIO_SYNC_OWNER_ID:owner,NEXT_PUBLIC_SUPABASE_URL:auth,NEXT_PUBLIC_SUPABASE_ANON_KEY:'test-public',SUPABASE_URL:master,SUPABASE_SECRET_KEY:'sb_secret_mock',GIO_SYNC_ALLOW_WRITES:'true',VERCEL_ENV:'production'})}
let calls=[],row,writeRows,writeStatus;
function mock(current={device_key:'gio-master',updated_at:revision,payload}){row=current;writeRows=null;writeStatus=200;calls=[];global.fetch=async (url,opts={})=>{
  calls.push({url,opts});
  if(url===auth+'/auth/v1/user') {
    assert.equal(opts.headers.apikey,'test-public');
    return opts.headers.Authorization==='Bearer owner'?Response.json({id:owner}):opts.headers.Authorization==='Bearer wrong'?Response.json({id:'another-user'}):Response.json({}, {status:401});
  }
  assert.ok(url.startsWith(master+'/rest/v1/gio_sync_state?'));
  assert.equal(opts.headers.apikey,'sb_secret_mock');assert.equal(opts.headers.Authorization,undefined);
  if(!opts.method||opts.method==='GET')return Response.json(row?[row]:[]);
  if(writeStatus!==200)return Response.json({}, {status:writeStatus});
  return Response.json(writeRows??[{device_key:'gio-master',...JSON.parse(opts.body)}]);
}}
test('server auth, no-store, read-only preview, strict atomic revisions and diagnostics',async()=>{
 const route=await import('../app/api/gio-sync/route.js');
 const diagnostic=await import('../app/api/gio-sync-test/route.js');
 config();mock();
 let r=await route.GET(req('GET',null,''));assert.equal(r.status,401);assert.equal(calls.length,0);
 r=await route.POST(req('POST',{payload},''));assert.equal(r.status,401);assert.equal(calls.length,0);
 r=await diagnostic.GET(req('GET',null,''));assert.equal(r.status,401);
 r=await route.GET(req('GET',null,'wrong'));assert.equal(r.status,403);assert.equal(calls.length,1);
 r=await route.GET(req('GET',null,'bad'));assert.equal(r.status,401);
 delete process.env.GIO_SYNC_OWNER_ID;r=await route.GET(req());assert.equal(r.status,503);config();
 mock();r=await route.GET(req('GET',null,'owner','?device_key=other'));assert.equal(r.status,400);assert.equal(calls.length,1);
 mock();r=await route.GET(req());assert.equal(r.status,200);assert.equal((await r.json()).row.updated_at,revision);assert.match(r.headers.get('cache-control'),/no-store/);
 mock();process.env.VERCEL_ENV='preview';r=await route.POST(req('POST',{payload,base_updated_at:revision}));assert.equal(r.status,403);assert.equal(calls.length,1);
 r=await diagnostic.GET(req());assert.equal(r.status,200);assert.equal((await r.json()).readOnly,true);assert.ok(calls.every(c=>!c.opts.method||c.opts.method==='GET'));
 config();
 for(const body of [{payload},{payload,base_updated_at:'old'},{payload,base_updated_at:revision,force:true},{payload,base_updated_at:'2026-12-22T11:00:00.123Z'}]){
   mock();r=await route.POST(req('POST',body));assert.equal(r.status,409);assert.ok(calls.every(c=>!c.opts.method||c.opts.method==='GET'));
 }
 mock();r=await route.POST(req('POST',{payload:{}}));assert.equal(r.status,400);
 mock();r=await route.POST(req('POST',{payload,base_updated_at:revision}));assert.equal(r.status,200);assert.equal(calls.at(-1).opts.method,'PATCH');assert.ok(calls.at(-1).url.includes('updated_at=eq.'+encodeURIComponent(revision)));
 mock();writeRows=[];r=await route.POST(req('POST',{payload,base_updated_at:revision}));assert.equal(r.status,409);
 mock(null);r=await route.POST(req('POST',{payload,base_updated_at:null}));assert.equal(r.status,200);assert.equal(calls.at(-1).opts.method,'POST');assert.ok(!calls.at(-1).opts.headers.Prefer.includes('merge'));
 mock(null);writeStatus=409;r=await route.POST(req('POST',{payload,base_updated_at:null}));assert.equal(r.status,409);
 mock();delete process.env.GIO_SYNC_ALLOW_WRITES;r=await route.POST(req('POST',{payload,base_updated_at:revision}));assert.equal(r.status,403);assert.equal(calls.length,1);
});
test('server permits historical missing attachments, but rejects newly missing ones without a write',async()=>{
 const route=await import('../app/api/gio-sync/route.js');
 config();
 const old={...payload,materiaal:[lost,attached]};
 const send=async(next)=>{mock({device_key:'gio-master',updated_at:revision,payload:old});return route.POST(req('POST',{payload:next,base_updated_at:revision}))};
 let r=await send({...old,uren:[{uren:2}]});assert.equal(r.status,200,'known absent receipt should not block an unrelated new hour');
 r=await send({...old,materiaal:[secondLost,attached]});assert.equal(r.status,409,'same name and count is not evidence that a different booking is known missing');assert.equal((await r.json()).protectedAttachments,true);assert.ok(calls.every(c=>!c.opts.method||c.opts.method==='GET'));
 r=await send({...old,materiaal:[lost,lost]});assert.equal(r.status,409,'extra identical missing occurrence must not be accepted');
 r=await send({...old,materiaal:[attached,attached]});assert.equal(r.status,200,'restoring an original is allowed');
});
test('client checks token, never auto-pulls, backs up explicit pull, never writes preview',async()=>{
 const local=new Map(),network=[], timers=[];
 const localData={...structuredClone(payload),klanten:[{naam:'Lokale test'}]};
 let accept=false, session=null, failStore=false, incoming=payload, prior=null, legacySaves=0, incomingRevision=revision;
 const status={textContent:'',className:''};
 const mockDoc={getElementById:id=>id==='gioCloudState'?status:null,readyState:'loading',addEventListener:()=>{}};
 const box={document:mockDoc,data:localData,navigator:{onLine:true,userAgent:'test'},localStorage:{getItem:k=>local.get(k)||null,setItem:(k,v)=>{if(failStore&&k==='gioCloudLocalSnapshotV027')throw Error('quota');local.set(k,v)},removeItem:k=>local.delete(k)},confirm:()=>accept,fetch:async(url,opts)=>{network.push({url,opts});return Response.json(url.includes('gio-sync-test')?{ok:true,hasMaster:true,readOnly:true}:{configured:true,row:{updated_at:incomingRevision,payload:incoming},readOnly:true})},save:()=>{legacySaves++},gioRestoreCloudSnapshot:async(p,guard)=>{
 if(failStore||!guard()||!box.gioCloudCanApplyRemoteSnapshot())throw Error('fixture transaction failure');
 prior=structuredClone(localData);Object.keys(localData).forEach(k=>delete localData[k]);Object.assign(localData,structuredClone(p));
 local.set('gioCloudSyncMetaV027',JSON.stringify({protocol:3,token:'fixture',blocked:true,dirty:true,localHash:null}));local.set('gioCloudPendingV027','1');return true;
 },render:()=>{},validCloudSession:async()=>session,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout:()=>{},setInterval:()=>{},addEventListener:()=>{},console,Date,JSON,Math,Response,crypto:require('node:crypto').webcrypto,TextEncoder,Uint8Array};
 box.window=box;vm.createContext(box);
 let src=fs.readFileSync(require('node:path').join(__dirname,'../public/gio-cloud-sync-pro.js'),'utf8');
 src=src.replace(/\}\)\(\);\s*$/,'window.__test={pull,push,patchSave,pending};})();');
 vm.runInContext(src,box);
 await box.gioCloudReadCheck();assert.equal(network.length,0);
 session={access_token:'test-session'};
 await box.__test.pull(true);assert.equal(network.length,0);
 await box.gioCloudPull();assert.equal(localData.klanten[0].naam,'Lokale test');assert.equal(network.at(-1).opts.headers.Authorization,'Bearer test-session');
 // The user can open a restore preview while token acquisition is in flight.
 let release;box.validCloudSession=()=>new Promise(r=>release=r);
 const beforeNetwork=network.length,waiting=box.gioCloudPull();
 while(!release)await new Promise(r=>setImmediate(r));
 box.gioSafeMasterPreviewActive007=()=>true;release(session);
 assert.equal(await waiting,false);assert.equal(network.length,beforeNetwork);assert.equal(localData.klanten[0].naam,'Lokale test');
 delete box.gioSafeMasterPreviewActive007;box.validCloudSession=async()=>session;
 accept=true;failStore=true;assert.equal(await box.gioCloudPull(),false);assert.equal(localData.klanten[0].naam,'Lokale test');
 failStore=false;box.__test.patchSave();
 incoming={uren:[],klanten:[],projecten:[]};assert.equal(await box.gioCloudPull(),false);assert.equal(localData.klanten[0].naam,'Lokale test');
 incoming=payload;assert.equal(await box.gioCloudPull(),true);assert.equal(localData.klanten[0].naam,'Test');assert.equal(prior.klanten[0].naam,'Lokale test');assert.equal(legacySaves,0);
 assert.equal(box.__test.pending(),false);assert.equal(timers.length,0);
 // A manual pull with explicit confirmation establishes an acknowledged missing receipt.
 incoming={...payload,materiaal:[lost,attached]}; incomingRevision='2026-12-22T11:01:00Z';
 assert.equal(await box.gioCloudPull(),true);
 incoming={...incoming,uren:[{uren:3}]}; incomingRevision='2026-12-22T11:02:00Z';
 assert.equal(await box.__test.pull(true),true,'known absent receipt must not block unrelated automatic updates');
 assert.equal(localData.uren[0].uren,3);assert.equal(localData.materiaal[1].bon,attached.bon);assert.match(status.textContent,/1 benoemde bijlage\(n\) zonder inhoud/);
 // Same filename and same missing count, but a different booking: must stop.
 const beforeMissing=JSON.stringify(localData);
 incoming={...incoming,materiaal:[secondLost,attached]};incomingRevision='2026-12-22T11:03:00Z';
 assert.equal(await box.__test.pull(true),false,'new missing booking must block automatic pull');
 assert.equal(JSON.stringify(localData),beforeMissing);
 // A corrected snapshot can be accepted explicitly; once the receipt is restored,
 // another absence of that receipt cannot silently reuse the historical exception.
 incoming={...incoming,materiaal:[attached,attached]};incomingRevision='2026-12-22T11:04:00Z';
 assert.equal(await box.gioCloudPull(),true);
 incoming={...incoming,materiaal:[lost,attached]};incomingRevision='2026-12-22T11:05:00Z';
 assert.equal(await box.__test.pull(true),false);assert.equal(localData.materiaal[0].bon,attached.bon);
 // Re-arm for original preview/no-write assertions.
 incoming={...incoming,materiaal:[attached,attached]};incomingRevision='2026-12-22T11:06:00Z';
 assert.equal(await box.gioCloudPull(),true);
 box.save();assert.equal(box.__test.pending(),true);assert.equal(timers.length,0);
 assert.equal(await box.gioCloudPush(),false);assert.equal(await box.gioCloudForcePush(),false);
 assert.ok(network.every(x=>x.opts.method==='GET'));
});
