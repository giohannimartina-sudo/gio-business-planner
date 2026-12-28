const assert=require('node:assert/strict');
const owner='11111111-1111-4111-8111-111111111111';
const auth='https://testlogin.supabase.co', master='https://testmaster.supabase.co';
const revision='2026-12-28T07:00:00.123456+00:00';
const legacy={factuurnummer:'F2026-001',project:'P',status:'Concept',totaal:250,open:100};
const final={id:'f',nummer:'FAC-2026-0008',status:'Verzonden',regels:[{omschrijving:'Arbeid',aantal:1,prijs:100,btw:21}],historie:[{actie:'Verzonden'}]};
const paid={id:'p',nummer:'FAC-2026-0009',status:'Concept',regels:[{omschrijving:'Arbeid',aantal:1,prijs:110,btw:21}],historie:[]};
const draft={id:'d',nummer:'FAC-2026-0010',status:'Concept',regels:[]};
const payment={id:'pay',factuurId:'p',bedrag:30};
const payload={klanten:[],projecten:[],uren:[],facturen:[legacy,legacy,final,paid,draft],klantBetalingen:[payment]};
Object.assign(process.env,{GIO_SYNC_OWNER_ID:owner,NEXT_PUBLIC_SUPABASE_URL:auth,NEXT_PUBLIC_SUPABASE_ANON_KEY:'test-public',SUPABASE_URL:master,SUPABASE_SECRET_KEY:'sb_secret_mock',GIO_SYNC_ALLOW_WRITES:'true',VERCEL_ENV:'production'});
let writes=0,base=payload;
global.fetch=async (url,opt={})=>{
 if(url===auth+'/auth/v1/user')return Response.json({id:owner});
 assert.ok(url.startsWith(master+'/rest/v1/gio_sync_state?'));
 if(!opt.method||opt.method==='GET')return Response.json([{device_key:'gio-master',updated_at:revision,payload:base}]);
 writes++;return Response.json([{device_key:'gio-master',...JSON.parse(opt.body)}]);
};
(async()=>{
 const {POST}=await import('../app/api/gio-sync/route.js');
 const send=async p=>POST(new Request('https://example.test/api/gio-sync',{method:'POST',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({payload:p,base_updated_at:revision})}));
 async function denied(change,label){const next=structuredClone(base);change(next);const before=writes,r=await send(next);assert.equal(r.status,409,label);assert.equal((await r.json()).protectedInvoices,true,label);assert.equal(writes,before,'no database write: '+label)}
 await denied(p=>p.facturen.splice(0,1),'one of two identical historical summaries cannot disappear');
 await denied(p=>p.facturen[0].open=0,'legacy original amount cannot change');
 await denied(p=>p.facturen=p.facturen.filter(x=>x.id!=='f'),'final invoice cannot disappear');
 await denied(p=>p.facturen.find(x=>x.id==='f').regels[0].prijs=999,'final invoice price cannot change');
 await denied(p=>p.facturen.find(x=>x.id==='f').status='Concept','final status cannot be reverted');
 await denied(p=>p.facturen.find(x=>x.id==='f').historie=[],'historical audit entries cannot disappear');
 await denied(p=>p.facturen.push(structuredClone(final)),'final invoice cannot gain duplicate ID');
 await denied(p=>p.facturen.find(x=>x.id==='p').regels[0].prijs=0,'paid draft cannot be changed');
 await denied(p=>p.klantBetalingen=[],'linked recorded payment cannot disappear');
 await denied(p=>p.klantBetalingen[0].bedrag=10,'linked recorded payment cannot be changed');
 const next=structuredClone(base);next.facturen=next.facturen.filter(x=>x.id!=='d').reverse();next.uren.push({uren:1});next.facturen.find(x=>x.id==='f').historie.unshift({actie:'Betaling geregistreerd'});next.klantBetalingen.push({id:'pay2',factuurId:'f',bedrag:20});
 const r=await send(next);assert.equal(r.status,200,'legitimate draft deletion, new work hour, history and payment append must remain possible');assert.equal(writes,1);
 console.log('PASS: protected legacy/final/paid invoice records and linked payments cannot be altered or removed via cloud sync; ordinary work and append operations pass.');
})().catch(err=>{console.error(err);process.exit(1)});
