const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../public/gio-backup-fix-008.js'),'utf8');
const large='data:application/pdf;base64,'+'A'.repeat(60000);
const base={klanten:[{naam:'FICTIEF'}],projecten:[{naam:'Test'}],uren:[],materiaal:[{datum:'2026-12-28',project:'Test',pdfNaam:'fictieve-bon.pdf',pdf:large}],uitgaven:[],facturen:[]};
const compact=structuredClone(base);compact.materiaal[0].pdf='';
function fixture(data,idb,prompt=()=>true){
 const buttons=['Back-up nu','Complete export','Gegevens controleren'].map(textContent=>({textContent,closest:()=>({appendChild(){}})}));
 const section={textContent:'Stabiliteit & Back-up PRO',querySelectorAll:s=>s==='button'?buttons:[]};
 const status={textContent:'',innerHTML:''}; const history={innerHTML:''}; const values=new Map([['gioTestBetaald',JSON.stringify(compact)]]);const files=[];const messages=[];const confirms=[];
 const c={data:structuredClone(data),gioLoadIndexedDB:async()=>structuredClone(idb),document:{querySelectorAll:()=>[section],getElementById:id=>id==='gioBackupHistory008'?history:id==='gioBackupStatus008'?status:{},createElement:()=>({click(){},remove(){}}),body:{appendChild(){}},head:{appendChild(){}}},localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,String(v))},Blob:class{constructor(parts){this.parts=parts}},URL:{createObjectURL:blob=>{files.push(JSON.parse(blob.parts[0]));return 'blob:fake'},revokeObjectURL(){}},setTimeout:()=>0,Date,JSON,Math,Array,Object,Map,Set,String,Number,alert:m=>messages.push(m),confirm:m=>{confirms.push(m);return prompt(m)}};
 c.window=c;vm.createContext(c);vm.runInContext(src,c);
 return{c,buttons,values,files,messages,confirms,status};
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
 console.log('PASS: full-memory export, exact matching local recovery with approval, incomplete export warning, stale record rejection, no active data mutation.');
})().catch(err=>{console.error(err);process.exit(1)});
