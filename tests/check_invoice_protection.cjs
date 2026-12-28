const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../public/gio-invoices-pro.js'),'utf8');
const fields={}; const el=id=>fields[id]??={value:'',innerHTML:'',style:{},scrollIntoView(){},querySelector(){return null},options:[]};
const draft={id:'draft1',nummer:'FAC-2026-0008',klant:'Voorbeeld',project:'P',status:'Concept',datum:'2026-12-28',vervaldatum:'2027-01-11',regels:[{omschrijving:'Arbeid',aantal:1,prijs:100,btw:21}],historie:[]};
const final={...structuredClone(draft),id:'sent1',nummer:'FAC-2026-0009',status:'Verzonden'};
const legacy=[{factuurnummer:'F2026-001',project:'P',status:'Concept',datum:'2026-12-01',totaal:250,open:100},{factuurnummer:'F2026-002',project:'P',status:'Concept',datum:'2026-12-02',totaal:400,open:400}];
const data={facturen:[...structuredClone(legacy),structuredClone(draft),structuredClone(final)],klantBetalingen:[],klanten:[{naam:'Voorbeeld'}],projecten:[{naam:'P'}],offertes:[]};
const formControls=[{disabled:false},{disabled:false}];el('gioInvoiceForm').querySelectorAll=()=>formControls;
let saves=0, alerts=[], prints=0;
const c={URL,Intl,Math,Date,JSON,String,Number,Array,Map,Set,Object,document:{readyState:'complete',getElementById:el,querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({})},data,setTimeout:()=>{},localStorage:{setItem(){}},alert:msg=>alerts.push(msg),confirm:()=>true,save:()=>{saves++},gioInvoiceTemplate:{compile:()=>{prints++;return ''},show(){}},gioPrintInvoice:()=>{}};
c.window=c;vm.createContext(c);vm.runInContext(src,c);
const original=JSON.stringify(data.facturen);
c.gioDeleteInvoice('undefined');
assert.equal(JSON.stringify(data.facturen),original,'a legacy row without ID must never delete multiple historical invoices');
assert.equal(saves,0);
c.gioEditInvoice('undefined');c.gioPrintInvoice('undefined');c.gioOpenPayment('undefined');
assert.equal(prints,0,'legacy summary should not print an incomplete invoice as final');
c.gioRenderInvoices();const html=el('gioInvoiceList').innerHTML;
for(const v of ['F2026-001','F2026-002','250,00','400,00','100,00'])assert(html.includes(v),`historical values must remain visible: ${v}`);
assert(!html.includes("gioDeleteInvoice('undefined')"),'no destructive button for legacy');
c.gioEditInvoice('sent1');assert(formControls.every(x=>x.disabled),'locked invoice controls disabled');c.gioDeleteInvoice('sent1');
assert.equal(JSON.stringify(data.facturen),original,'sent invoice must not be changed/deleted');
assert.equal(saves,0);
// An already-open form becomes stale if status changes on another device.
c.gioEditInvoice('draft1');assert(formControls.every(x=>!x.disabled),'ordinary concept controls enabled');el('gioInvoiceIntro').value='changed';data.facturen.find(x=>x.id==='draft1').status='Verzonden';const stale=JSON.stringify(data.facturen);c.gioSaveInvoice();assert.equal(JSON.stringify(data.facturen),stale);assert.equal(saves,0);
// A separately stored payment locks the invoice even if its status was never updated.
data.facturen.find(x=>x.id==='draft1').status='Concept';data.klantBetalingen.push({factuurId:'draft1',bedrag:30});c.gioDeleteInvoice('draft1');assert.equal(data.facturen.length,4);assert.equal(saves,0);
data.klantBetalingen=[];c.gioEditInvoice('draft1');el('gioInvoiceIntro').value='new description';c.gioSaveInvoice();assert.equal(data.facturen.find(x=>x.id==='draft1').omschrijving,'new description');assert.equal(saves,1);
c.gioDeleteInvoice('draft1');assert.equal(data.facturen.length,3);assert.equal(saves,2);
// Ambiguous IDs must not select or remove any records.
data.facturen.push({...structuredClone(final),status:'Concept'});const duplicate=JSON.stringify(data.facturen);c.gioDeleteInvoice('sent1');c.gioEditInvoice('sent1');c.gioPrintInvoice('sent1');assert.equal(JSON.stringify(data.facturen),duplicate);assert.equal(saves,2);assert.equal(prints,0);
console.log('PASS: historical invoices protected and amounts preserved; sent, paid and stale forms locked; duplicate IDs blocked; ordinary drafts editable/deletable.');
