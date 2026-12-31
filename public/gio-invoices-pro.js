
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=v=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(+v||0);
function ensure(){
  if(!window.data)return false;
  if(!Array.isArray(data.facturen))data.facturen=[];
  if(!Array.isArray(data.klantBetalingen))data.klantBetalingen=[];
  if(!Array.isArray(data.offertes))data.offertes=[];
  if(!Array.isArray(data.projecten))data.projecten=[];
  if(!Array.isArray(data.klanten))data.klanten=[];
  return true;
}
function uid(){return Math.random().toString(36).slice(2,8).toUpperCase()+Date.now().toString(36).slice(-4).toUpperCase()}
// Older project invoices are summary records, not editable PRO invoices. Never turn
// an absent or duplicate identifier into a selectable record (including 'undefined').
function validInvoiceId(id){return id!=null&&String(id).trim()!==''&&!['undefined','null'].includes(String(id).trim().toLowerCase())}
function invoiceById(id){if(!validInvoiceId(id))return null;const matches=(data.facturen||[]).filter(x=>validInvoiceId(x.id)&&String(x.id)===String(id));return matches.length===1?matches[0]:null}
function invoiceNumber(inv){return String(inv.nummer||inv.factuurnummer||'')}
function detailed(inv){return !!inv&&validInvoiceId(inv.id)&&!!invoiceById(inv.id)&&Array.isArray(inv.regels)&&!!invoiceNumber(inv)}
function legacySummary(inv){return !validInvoiceId(inv.id)||!Array.isArray(inv.regels)}
function isLocked(inv){return String(inv.status||'').trim().toLowerCase()!=='concept'||(data.klantBetalingen||[]).some(p=>validInvoiceId(p.factuurId)&&String(p.factuurId)===String(inv.id))}
const PROTECTED='Dit factuurrecord is alleen-lezen. Definitieve facturen kunnen niet worden gewijzigd of verwijderd.';
function usableInvoice(id){const inv=invoiceById(id);if(!detailed(inv)){alert('Historisch of niet-uniek factuurrecord: de oorspronkelijke gegevens blijven behouden.');return null;}return inv;}

function nextNumber(){
  const y=new Date().getFullYear();
  const nums=data.facturen.map(x=>String(x.nummer||'').match(/(\d+)$/)).filter(Boolean).map(m=>+m[1]);
  return `FAC-${y}-${String((Math.max(0,...nums)+1)).padStart(4,'0')}`;
}
function days(date){if(!date)return null;const a=new Date(date+'T12:00:00'),b=new Date();b.setHours(12,0,0,0);return Math.ceil((a-b)/86400000)}
const DEFAULT_TERMS='Gelieve het factuurbedrag binnen 14 dagen over te maken onder vermelding van het factuurnummer.';
let editId='',lines=[],linkedOfferKey='',offerSnapshot=null,formLocked=false;
function lockForm(locked){formLocked=locked;for(const el of $('gioInvoiceForm')?.querySelectorAll?.('input, select, textarea, button[data-invoice-edit]')||[])el.disabled=locked;}
function offerKey(o){return o.id!=null&&String(o.id)!==''?String(o.id):o.nr?'legacy:'+String(o.nr):''}
function offerNumber(o){return String(o.nummer||o.nr||'')}
function linkedInvoice(key){return (data.facturen||[]).find(i=>String(i.offerteId||'')===key&&String(i.id||'')!==String(editId||''))}
function findOffer(key){const matches=(data.offertes||[]).filter(o=>offerKey(o)===key);return matches.length===1?matches[0]:null}
function selectValue(id,value){const f=$(id);if(!f)return;const v=String(value||'');if(v&&f.options&&![...f.options].some(o=>o.value===v))f.insertAdjacentHTML?.('beforeend','<option value="'+esc(v)+'">'+esc(v)+'</option>');f.value=v}
function buildOfferSnapshot(o){
 if(!o||!offerNumber(o)||!o.klant||!Array.isArray(o.regels)||!o.regels.length)throw Error('De offerte heeft geen complete klant- en regelgegevens.');
 const z=o.zichtbaar||{},hidden=new Map(),output=[];
 for(const raw of o.regels){
  const aantal=Number(raw.aantal),prijs=Number(raw.prijs??raw.tarief),btw=Number(raw.btw);
  if(raw.aantal==null||raw.aantal===''||(raw.prijs??raw.tarief)==null||(raw.prijs??raw.tarief)===''||raw.btw==null||raw.btw===''||!Number.isFinite(aantal)||!Number.isFinite(prijs)||!Number.isFinite(btw)||!String(raw.omschrijving||'').trim())throw Error('Controleer de aantallen, tarieven, btw en omschrijvingen van de offerte.');
  const omschrijving=String(raw.omschrijving),eenheid=String(raw.eenheid||''),lower=omschrijving.toLowerCase(),unit=eenheid.toLowerCase(),categorie=window.gioExtendedOffer?.category(raw)||(['werk','materiaal','reis'].includes(raw.categorie)?raw.categorie:(lower.includes('materiaal')?'materiaal':lower.includes('km')||unit==='km'?'reis':'werk'));
  const hide=z.details===false||(z.uren===false&&(lower.includes('arbeid')||unit==='uur'))||(z.materiaal===false&&categorie==='materiaal')||(z.km===false&&categorie==='reis');
  if(hide)hidden.set(btw,(hidden.get(btw)||0)+aantal*prijs);
  else output.push({omschrijving,aantal,prijs,btw,eenheid,categorie});
 }
 for(const [btw,prijs] of hidden)output.push({omschrijving:'Werkzaamheden volgens offerte',aantal:1,prijs,btw,eenheid:'post'});
 const materialSpecs=z.details!==false&&z.materiaal!==false&&Array.isArray(o.materialen)?o.materialen.map(x=>({omschrijving:String(x.omschrijving||''),hoeveelheid:String(x.hoeveelheid||'')})): [];
 return {regels:output,snapshot:{nummer:offerNumber(o),klant:String(o.klant),project:String(o.project||''),titel:String(o.titel||''),werklocatie:String(o.werklocatie||''),werkduur:String(o.werkduur||''),materialen:materialSpecs,uitgewerkt:o.uitgewerkt?.actief===true&&z.details!==false?{actief:true,werkzaamheden:z.notities!==false&&z.uren!==false?String(o.uitgewerkt.werkzaamheden||''):'',materialen:z.notities!==false&&z.materiaal!==false?String(o.uitgewerkt.materialen||''):''}:null},omschrijving:z.notities===false?'':String(o.inleiding??o.omschrijving??'')};
}
function loadOffer(key,ask=true){
 const o=findOffer(key);
 if(!o){alert('Offerte niet gevonden of het offertenummer is niet uniek.');return false}
 if(linkedInvoice(key)){alert('Er is al een factuur gekoppeld aan deze offerte. Open die factuur om dubbele facturatie te voorkomen.');return false}
 let converted;try{converted=buildOfferSnapshot(o)}catch(e){alert(e.message);return false}
 const hasInput=!!editId||!!linkedOfferKey||!!$('gioInvoiceIntro').value.trim()||lines.some(l=>Number(l.prijs)!==0);
 if(ask&&hasInput&&!confirm('De huidige factuurregels en omschrijving vervangen door de gekozen offerte?'))return false;
 linkedOfferKey=key;offerSnapshot=converted.snapshot;
 selectValue('gioInvoiceOffer',key);selectValue('gioInvoiceClient',o.klant);selectValue('gioInvoiceProject',o.project||'');
 lines=converted.regels;$('gioInvoiceIntro').value=converted.omschrijving;renderLines();return true;
}
window.gioInvoiceOfferChanged=()=>{
 if(formLocked)return;
 const next=$('gioInvoiceOffer').value;
 if(next===linkedOfferKey)return;
 if(!next){if(linkedOfferKey&&!confirm('Offerte loskoppelen? De bestaande factuurregels blijven behouden.')){selectValue('gioInvoiceOffer',linkedOfferKey);return}linkedOfferKey='';offerSnapshot=null;return;}
 if(!loadOffer(next))selectValue('gioInvoiceOffer',linkedOfferKey);
};
window.gioInvoiceFromOfferIndex=index=>{
 ensure();const o=data.offertes[index],key=o&&offerKey(o);if(!key){alert('Sla de offerte eerst op met een uniek offertenummer.');return;}
 const existing=(data.facturen||[]).find(i=>String(i.offerteId||'')===key&&i.id!=null);
 if(!existing){try{if(!findOffer(key))throw Error('Offertenummer niet uniek.');buildOfferSnapshot(o)}catch(e){alert(e.message);return}}
 if(typeof window.gioApprovedGo==='function')window.gioApprovedGo('facturatiepro2');
 else{const page=$('facturatiepro2');if(typeof show==='function'&&page){const button=[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('Facturatie PRO'));if(button)show('facturatiepro2',button);else{document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));page.classList.add('active')}}}
 if(existing){window.gioEditInvoice(existing.id);return}
 window.gioNewInvoice();loadOffer(key,false);
};
function inject(){
 if($('facturatiepro2'))return;
 const main=document.querySelector('main');if(!main)return;
 const s=document.createElement('section');s.id='facturatiepro2';s.className='page';
 s.innerHTML=`
 <div class="card"><h2>🧾 Facturatie PRO</h2>
 <div id="gioInvoiceSummary" class="gioInvoiceSummary"></div>
 <div class="row"><div><label>Zoeken</label><input id="gioInvoiceSearch" oninput="gioRenderInvoices()"></div><div><label>Status</label><select id="gioInvoiceStatusFilter" onchange="gioRenderInvoices()"><option value="">Alle</option><option>Concept</option><option>Verzonden</option><option>Deels betaald</option><option>Betaald</option><option>Te laat</option></select></div></div>
 <button class="btn" onclick="gioNewInvoice()">+ Nieuwe factuur</button><div id="gioInvoiceList"></div></div>

 <div id="gioInvoiceForm" class="card" style="display:none"><h2 id="gioInvoiceFormTitle">Nieuwe factuur</h2>
 <div class="row"><div><label>Factuurnummer</label><input id="gioInvoiceNumber" readonly></div><div><label>Klant</label><select id="gioInvoiceClient"></select></div><div><label>Project</label><select id="gioInvoiceProject"></select></div><div><label>Offerte</label><select id="gioInvoiceOffer" onchange="gioInvoiceOfferChanged()"></select></div><div><label>Factuurdatum</label><input id="gioInvoiceDate" type="date"></div><div><label>Vervaldatum</label><input id="gioInvoiceDue" type="date"></div><div><label>Status</label><select id="gioInvoiceStatus"><option>Concept</option><option>Verzonden</option><option>Deels betaald</option><option>Betaald</option><option>Te laat</option></select></div></div>
 <label>Omschrijving</label><textarea id="gioInvoiceIntro"></textarea>
 <h3>Factuurregels</h3><div id="gioInvoiceLines" class="gioInvoiceLines"></div><button class="btn2" data-invoice-edit onclick="gioAddInvoiceLine()">+ Regel</button>
 <label>Betalingsvoorwaarden</label><textarea id="gioInvoiceTerms">Gelieve het factuurbedrag binnen 14 dagen over te maken onder vermelding van het factuurnummer.</textarea>
 <div class="gioInvoiceActions"><button class="btn" data-invoice-edit onclick="gioSaveInvoice()">💾 Opslaan</button><button class="btn2" onclick="gioPreviewInvoice()">👁 Voorbeeld</button><button class="btn2" onclick="gioCloseInvoiceForm()">Sluiten</button></div></div>

 <div id="gioPaymentPanel" class="card" style="display:none"><h2>💳 Betaling registreren</h2><input id="gioPaymentInvoiceId" type="hidden"><div id="gioPaymentInvoiceInfo"></div><div class="row"><div><label>Datum</label><input id="gioPaymentDate" type="date"></div><div><label>Bedrag</label><input id="gioPaymentAmount" type="number" step="0.01"></div><div><label>Betaalwijze</label><select id="gioPaymentMethod"><option>Bank</option><option>Contant</option><option>Pin</option><option>iDEAL</option><option>Overig</option></select></div><div><label>Referentie</label><input id="gioPaymentReference"></div></div><button class="btn" onclick="gioSavePayment()">Betaling opslaan</button><div id="gioPaymentHistory"></div></div>

 <div id="gioInvoicePrint" class="gioInvoicePaper" style="display:none"></div>`;
 main.appendChild(s);
 const nav=document.querySelector('aside nav');
 if(nav&&!([...nav.querySelectorAll('button')].some(b=>b.textContent.includes('Facturatie PRO')))){const b=document.createElement('button');b.textContent='🧾 Facturatie PRO';b.onclick=()=>{show('facturatiepro2',b);gioInvoicesInit()};nav.appendChild(b)}
}
function fill(){
 $('gioInvoiceClient').innerHTML='<option value="">Kies klant</option>'+data.klanten.map(k=>`<option>${esc(k.naam||'')}</option>`).join('');
 $('gioInvoiceProject').innerHTML='<option value="">Niet gekoppeld</option>'+data.projecten.map(p=>`<option>${esc(p.naam||p.project||'')}</option>`).join('');
 $('gioInvoiceOffer').innerHTML='<option value="">Niet gekoppeld</option>'+data.offertes.filter(o=>offerKey(o)).map(o=>`<option value="${esc(offerKey(o))}">${esc(offerNumber(o))} — ${esc(o.klant)}</option>`).join('');
}
function renderLines(){
 $('gioInvoiceLines').innerHTML=lines.map((l,i)=>`<div class="gioInvoiceLine">
 <div><label>Omschrijving</label><textarea rows="2" style="min-height:44px" oninput="gioInvoiceLineChange(${i},'omschrijving',this.value)">${esc(l.omschrijving)}</textarea></div>
 <div><label>Aantal${l.eenheid?` (${esc(l.eenheid)})`:''}</label><input type="number" step="0.01" value="${l.aantal}" oninput="gioInvoiceLineChange(${i},'aantal',this.value)"></div>
 <div><label>Prijs</label><input type="number" step="0.01" value="${l.prijs}" oninput="gioInvoiceLineChange(${i},'prijs',this.value)"></div>
 <div><label>BTW %</label><input type="number" value="${l.btw}" oninput="gioInvoiceLineChange(${i},'btw',this.value)"></div>
 <button class="del" data-invoice-edit onclick="gioDeleteInvoiceLine(${i})">🗑️</button></div>`).join('');
 lockForm(formLocked);
}
window.gioAddInvoiceLine=()=>{if(formLocked)return;lines.push({omschrijving:'',aantal:1,prijs:0,btw:21});renderLines()}
window.gioDeleteInvoiceLine=i=>{if(formLocked)return;lines.splice(i,1);renderLines()}
window.gioInvoiceLineChange=(i,k,v)=>{if(formLocked)return;lines[i][k]=k==='omschrijving'?v:+v||0}
function totals(inv){
 // The old project invoice stored only inclusive total/open, not the tax lines.
 // Do not fabricate VAT or replace these historical amounts by zero.
 if(legacySummary(inv)&&inv.totaal!=null&&inv.totaal!==''&&Number.isFinite(Number(inv.totaal))){
  const incl=Number(inv.totaal),open=inv.open!=null&&inv.open!==''&&Number.isFinite(Number(inv.open))?Number(inv.open):incl;
  return {excl:null,btw:null,incl,paid:incl-open,open};
 }
 let excl=0,btw=0;
 (inv.regels||[]).forEach(l=>{const base=(+l.aantal||0)*(+l.prijs||0);excl+=base;btw+=base*(+l.btw||0)/100});
 const paid=(data.klantBetalingen||[]).filter(p=>p.factuurId!=null&&inv.id!=null&&String(p.factuurId)===String(inv.id)).reduce((s,p)=>s+(+p.bedrag||0),0);
 return{excl,btw,incl:excl+btw,paid,open:Math.max(0,excl+btw-paid)};
}
// Read-only totals for other views; the calculation and source records are unchanged.
window.gioInvoiceReadTotals=inv=>totals(inv);
function status(inv){
 if(legacySummary(inv))return inv.status||'Historisch';
 const t=totals(inv),d=days(inv.vervaldatum);
 if(t.open<=0&&t.incl>0)return'Betaald';
 if(t.paid>0)return'Deels betaald';
 if(d!==null&&d<0)return'Te laat';
 return inv.status||'Concept';
}
window.gioNewInvoice=()=>{
 ensure();formLocked=false;editId='';linkedOfferKey='';offerSnapshot=null;lines=[{omschrijving:'Arbeid en werkzaamheden',aantal:1,prijs:0,btw:21}];
 fill();$('gioInvoiceFormTitle').textContent='Nieuwe factuur';$('gioInvoiceNumber').value=nextNumber();$('gioInvoiceDate').value=new Date().toISOString().slice(0,10);const d=new Date();d.setDate(d.getDate()+14);$('gioInvoiceDue').value=d.toISOString().slice(0,10);$('gioInvoiceStatus').value='Concept';$('gioInvoiceIntro').value='';$('gioInvoiceTerms').value=DEFAULT_TERMS;selectValue('gioInvoiceOffer','');renderLines();$('gioInvoiceForm').style.display='block';$('gioInvoiceForm').scrollIntoView({behavior:'smooth'})
}
window.gioCloseInvoiceForm=()=>{$('gioInvoiceForm').style.display='none'}
window.gioSaveInvoice=()=>{
 ensure();const klant=$('gioInvoiceClient').value;if(!klant){alert('Kies klant');return}
 const old=editId?usableInvoice(editId):null;
 if(editId&&!old)return;
 if(formLocked||(old&&isLocked(old))){alert(PROTECTED);return;}
 if(linkedOfferKey&&linkedInvoice(linkedOfferKey)){alert('Deze offerte is al aan een andere factuur gekoppeld.');return}
 if(linkedOfferKey&&offerSnapshot){if(offerSnapshot.klant&&offerSnapshot.klant!==klant){alert('De klant wijkt af van de gekoppelde offerte. Koppel de offerte eerst los als dit de bedoeling is.');return}}
 const inv={id:editId||uid(),nummer:$('gioInvoiceNumber').value,klant,project:$('gioInvoiceProject').value,offerteId:linkedOfferKey,offerteSnapshot:offerSnapshot?JSON.parse(JSON.stringify(offerSnapshot)):null,datum:$('gioInvoiceDate').value,vervaldatum:$('gioInvoiceDue').value,status:$('gioInvoiceStatus').value,omschrijving:$('gioInvoiceIntro').value.trim(),regels:JSON.parse(JSON.stringify(lines)),voorwaarden:$('gioInvoiceTerms').value.trim(),historie:[...(old?.historie||[])]};
 inv.historie.unshift({tijd:new Date().toISOString(),actie:old?'Factuur gewijzigd':'Factuur aangemaakt'});
 const i=data.facturen.findIndex(x=>String(x.id)===String(inv.id));i>=0?data.facturen.splice(i,1,inv):data.facturen.unshift(inv);save();gioCloseInvoiceForm();gioRenderInvoices()
}
window.gioRenderInvoices=()=>{
 ensure();const q=($('gioInvoiceSearch')?.value||'').toLowerCase(),sf=$('gioInvoiceStatusFilter')?.value||'';
 const all=data.facturen.map(inv=>({...inv,calcStatus:status(inv)}));
 const rows=all.filter(inv=>(!sf||inv.calcStatus===sf)&&(!q||[invoiceNumber(inv),inv.klant,inv.project].join(' ').toLowerCase().includes(q)));
 const total=all.reduce((s,i)=>s+totals(i).incl,0),paid=all.reduce((s,i)=>s+totals(i).paid,0),open=all.reduce((s,i)=>s+totals(i).open,0),late=all.filter(i=>i.calcStatus==='Te laat').length;
 $('gioInvoiceSummary').innerHTML=`<div><small>Totaal gefactureerd</small><b>${eur(total)}</b></div><div><small>Betaald</small><b>${eur(paid)}</b></div><div><small>Openstaand</small><b>${eur(open)}</b></div><div><small>Te laat</small><b>${late}</b></div>`;
 $('gioInvoiceList').innerHTML=rows.length?rows.map(inv=>{
  const t=totals(inv),st=inv.calcStatus,canUse=detailed(inv),locked=!canUse||isLocked(inv),id=esc(JSON.stringify(String(inv.id)));
  const actions=canUse?`<button onclick="gioEditInvoice(${id})">${locked?'Bekijken':'✏️'}</button><button onclick="gioPrintInvoice(${id})">🖨️ PDF/Print</button><button onclick="gioOpenPayment(${id})">💳 Betaling</button><button onclick="gioSendReminder(${id})">🔔 Herinnering</button>${locked?'':`<button class="del" onclick="gioDeleteInvoice(${id})">🗑️</button>`}`:'';
  const guard=!canUse?'<small>Historisch of niet-uniek record — alleen-lezen</small>':locked?'<small>Definitief / betaald — alleen-lezen</small>':'';
  return `<article class="gioInvoiceCard ${st==='Betaald'?'paid':st==='Te laat'?'overdue':''}"><div><b>${esc(invoiceNumber(inv))} — ${esc(inv.klant||'')}</b><br><small>${esc(inv.project||'')} • ${esc(st)} • vervalt ${esc(inv.vervaldatum||'-')}</small></div><div style="font-size:20px;color:#f4c400;font-weight:900">${eur(t.incl)}</div><div><small>Betaald ${eur(t.paid)} • Open ${eur(t.open)}</small></div>${guard}<div class="gioInvoiceActions">${actions}</div></article>`;
 }).join(''):'<p>Nog geen facturen.</p>';
}
window.gioEditInvoice=id=>{const inv=usableInvoice(id);if(!inv)return;formLocked=isLocked(inv);editId=inv.id;fill();$('gioInvoiceFormTitle').textContent=formLocked?'Factuur bekijken — alleen-lezen':'Factuur bewerken';$('gioInvoiceNumber').value=invoiceNumber(inv);selectValue('gioInvoiceClient',inv.klant);selectValue('gioInvoiceProject',inv.project||'');linkedOfferKey=String(inv.offerteId||'');offerSnapshot=inv.offerteSnapshot?JSON.parse(JSON.stringify(inv.offerteSnapshot)):null;selectValue('gioInvoiceOffer',linkedOfferKey);$('gioInvoiceDate').value=inv.datum||'';$('gioInvoiceDue').value=inv.vervaldatum||'';$('gioInvoiceStatus').value=inv.status||'Concept';$('gioInvoiceIntro').value=inv.omschrijving||'';$('gioInvoiceTerms').value=inv.voorwaarden||'';lines=JSON.parse(JSON.stringify(inv.regels||[]));renderLines();$('gioInvoiceForm').style.display='block';$('gioInvoiceForm').scrollIntoView({behavior:'smooth'})}
window.gioOpenPayment=id=>{const inv=usableInvoice(id);if(!inv)return;const t=totals(inv);$('gioPaymentInvoiceId').value=id;$('gioPaymentDate').value=new Date().toISOString().slice(0,10);$('gioPaymentAmount').value=t.open.toFixed(2);$('gioPaymentInvoiceInfo').innerHTML=`<b>${esc(inv.nummer)} — ${esc(inv.klant)}</b><br>Openstaand: ${eur(t.open)}`;$('gioPaymentPanel').style.display='block';renderPayments(inv);$('gioPaymentPanel').scrollIntoView({behavior:'smooth'})}
function renderPayments(inv){const rows=data.klantBetalingen.filter(p=>p.factuurId!=null&&inv.id!=null&&String(p.factuurId)===String(inv.id));$('gioPaymentHistory').innerHTML='<h3>Betalingen</h3>'+(rows.length?rows.map(p=>`<div class="gioPaymentRow">${esc(p.datum)} • ${eur(p.bedrag)} • ${esc(p.betaalwijze||'')} ${p.referentie?'• '+esc(p.referentie):''}</div>`).join(''):'Nog geen betalingen.')}
window.gioSavePayment=()=>{const id=$('gioPaymentInvoiceId').value,inv=usableInvoice(id);if(!inv)return;const amount=+$('gioPaymentAmount').value||0;if(amount<=0){alert('Vul bedrag in');return}data.klantBetalingen.unshift({id:uid(),factuurId:id,project:inv.project,klant:inv.klant,datum:$('gioPaymentDate').value,bedrag:amount,betaalwijze:$('gioPaymentMethod').value,referentie:$('gioPaymentReference').value.trim()});if(!Array.isArray(inv.historie))inv.historie=[];inv.historie.unshift({tijd:new Date().toISOString(),actie:'Betaling geregistreerd: '+eur(amount)});save();renderPayments(inv);gioRenderInvoices()}
const legacyPrintInvoice=window.gioPrintInvoice;
function printTemplate(inv,draft=false){
 if(!window.gioInvoiceTemplate){alert('Factuursjabloon kon niet laden. Vernieuw de app.');return;}
 window.gioInvoiceTemplate.show(window.gioInvoiceTemplate.compile(inv,data,{draft}));
}
window.gioPrintInvoice=id=>{
 if(id===undefined){legacyPrintInvoice?.();return;}
 const inv=usableInvoice(id);if(!inv)return;
 printTemplate(inv);
}
window.gioPreviewInvoice=()=>{
 if(editId){const inv=usableInvoice(editId);if(!inv)return;if(formLocked||isLocked(inv)){printTemplate(inv);return;}}
 const temp={id:editId||null,nummer:$('gioInvoiceNumber').value,klant:$('gioInvoiceClient').value,project:$('gioInvoiceProject').value,offerteId:linkedOfferKey,offerteSnapshot:offerSnapshot,datum:$('gioInvoiceDate').value,vervaldatum:$('gioInvoiceDue').value,omschrijving:$('gioInvoiceIntro').value,regels:lines,voorwaarden:$('gioInvoiceTerms').value};
 printTemplate(temp,true);
}
window.gioSendReminder=id=>{const inv=usableInvoice(id);if(!inv)return;const k=data.klanten.find(x=>x.naam===inv.klant)||{},t=totals(inv);const subject=`Betalingsherinnering ${inv.nummer}`,body=`Beste ${inv.klant},\n\nVolgens onze administratie staat voor factuur ${inv.nummer} nog ${eur(t.open)} open. De vervaldatum was ${inv.vervaldatum}.\n\nMet vriendelijke groet,\nGIO`;if(k.email)location.href='mailto:'+encodeURIComponent(k.email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);else navigator.clipboard?.writeText(body).then(()=>alert('Herinnering gekopieerd. Geen e-mailadres gevonden.'))}
window.gioDeleteInvoice=id=>{const inv=usableInvoice(id);if(!inv)return;if(isLocked(inv)){alert(PROTECTED);return;}if(!confirm('Conceptfactuur verwijderen?'))return;data.facturen=data.facturen.filter(x=>x!==inv);save();gioRenderInvoices()}
window.gioInvoicesInit=()=>{ensure();const open=$('gioInvoiceForm')?.style.display==='block',client=$('gioInvoiceClient')?.value,project=$('gioInvoiceProject')?.value;fill();if(open){selectValue('gioInvoiceClient',client);selectValue('gioInvoiceProject',project);selectValue('gioInvoiceOffer',linkedOfferKey)}gioRenderInvoices()}
function patchMenus(){const old=window.gioOpenMoreOverlay;window.gioOpenMoreOverlay=function(){old?.();setTimeout(()=>{const g=document.querySelector('#gioOverlayBody .gioOverlayGrid');if(g&&!g.textContent.includes('Facturatie PRO'))g.insertAdjacentHTML('beforeend',`<button onclick="gioApprovedGo('facturatiepro2');gioInvoicesInit()"><i>🧾</i>Facturatie PRO</button>`)},0)}}
function init(){ensure();inject();patchMenus();gioInvoicesInit();document.title='GIO Business Planner PRO — MOBILE DEV 014'}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',()=>setTimeout(init,1000)):setTimeout(init,1000);
})();

