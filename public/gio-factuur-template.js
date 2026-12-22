/* G MARTINA factuursjabloon — uitsluitend documenten, geen app-stijlen. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>Number.isFinite(Number(v))?Number(v):0;
const eur=v=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n(v));
const qty=v=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:4}).format(n(v));
const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?v.split('-').reverse().join('-'):String(v||'—');
const logo=new URL('/gio-factuur-martina.png',location.href).href;
const terms=[
['Betalingstermijn','Betaling dient plaats te vinden binnen de op de factuur vermelde termijn. Als geen andere termijn is overeengekomen, geldt de voorgestelde termijn van 14 dagen na factuurdatum.'],
['Betalingswijze','Maak het verschuldigde bedrag over naar het op de factuur vermelde IBAN, onder vermelding van het factuurnummer. Reeds ontvangen voorschotten worden verrekend.'],
['Meerwerk en materialen','Meerwerk, aanvullende materialen en overige kosten worden in rekening gebracht overeenkomstig de gemaakte afspraken. Indien van toepassing worden deze afzonderlijk gespecificeerd.'],
['Vragen en correcties','Neem bij vragen of onjuistheden contact op met Martina vakwerk en techniek. Correcties worden waar nodig verwerkt via een aangepaste conceptfactuur of creditfactuur.'],
['Te late betaling','Bij overschrijding van de betalingstermijn kunnen wettelijke rente en wettelijk toegestane incassokosten verschuldigd zijn. Voor consumenten geldt onder meer de wettelijk vereiste kosteloze veertiendagenaanmaning voordat incassokosten in rekening worden gebracht.'],
['Toepasselijkheid','Deze bijlage geeft de betalingsafspraken weer. Algemene voorwaarden gelden voor zover deze rechtsgeldig zijn overeengekomen en tijdig beschikbaar zijn gesteld. Dwingende wettelijke rechten van de klant blijven onverkort van toepassing.']
];
const css=`
@page{size:A4 portrait;margin:17mm 17mm 15mm}
*{box-sizing:border-box}
html{background:white;color:#171717;font-family:Arial,Helvetica,sans-serif;font-size:10pt;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0}
.sheet{max-width:176mm;margin:auto;overflow-wrap:anywhere}
.head{display:grid;grid-template-columns:minmax(0,58fr) minmax(0,42fr);border-bottom:1.6pt solid #bc8919;padding-bottom:5mm;margin-bottom:10mm;align-items:start}
.logo{width:73mm;max-width:100%;height:auto;display:block}
.head h1{font-size:25pt;line-height:1.15;letter-spacing:1pt;margin:1mm 0 5mm}
.number{font-size:10pt;letter-spacing:.3pt}
.info{display:grid;grid-template-columns:minmax(0,58fr) minmax(0,42fr);gap:2mm;margin:0 0 9mm}
.info h2{font-size:10pt;letter-spacing:.35pt;margin:0}
p{margin:0 0 3mm;orphans:2;widows:2}.intro{white-space:pre-wrap;margin-bottom:5mm;overflow-wrap:anywhere}.quote-title{font-size:13pt;margin:0 0 2mm;break-after:avoid}.scope{font-size:9pt;margin-bottom:4mm}.scope p{margin:0 0 1mm}.description{white-space:pre-wrap;overflow-wrap:anywhere}.materials h3{font-size:10pt;margin:0 0 1mm;break-after:avoid}.materials ul{margin:0 0 4mm;padding-left:4mm}.materials li{overflow-wrap:anywhere;break-inside:avoid}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 6mm}
th{text-align:left;background:#181818;color:white;padding:2.7mm 2mm;font-size:10pt}
td{padding:2.5mm 2mm;border-bottom:.5pt solid #ccc;vertical-align:top}
.num{text-align:right;font-variant-numeric:tabular-nums}
thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}tr.long-row{break-inside:auto;page-break-inside:auto}td,th{overflow-wrap:anywhere}td.num{white-space:normal}
.totals{margin-top:5mm;margin-bottom:8mm;break-inside:avoid}.total-row{display:flex;justify-content:space-between;gap:6mm;padding:2.4mm 2mm}
.paid{color:#16803c}.grand{display:grid;grid-template-columns:minmax(0,55fr) minmax(0,45fr);align-items:center;padding:3mm 2mm;border-top:1.4pt solid #bc8919;background:#f0f0f0;gap:0;margin-top:3mm}
.grand strong{color:#bc1717;font-size:24pt;text-align:right;line-height:1.1}.grand b{font-size:12pt;letter-spacing:.3pt}
.footer{border-top:1.3pt solid #bc8919;margin-top:7mm;padding-top:3mm;font-size:8.5pt;break-inside:avoid}
.details{margin:5mm 0}.details h3{margin:5mm 0 2mm}.details table{font-size:8.5pt}.details th,.details td{padding:1.5mm;font-size:8.5pt}
.terms{break-before:page}.terms .head{margin-bottom:5mm}.terms .logo{width:68mm}.terms h1{font-size:21pt;line-height:1.2;margin:0 0 2mm}
.terms .subtitle{font-size:8.5pt;color:#666;margin-bottom:5mm}.terms h2{font-size:11pt;margin:0 0 1mm}.terms section{break-inside:avoid;margin-bottom:3.3mm}.terms section p{margin:0}
@media screen{body{padding:16px}.sheet{margin:0 auto 24px}.terms{border-top:1px dashed #bbb;padding-top:24px}}
@media screen and (max-width:480px){body{padding:9px;font-size:9pt}.head h1{font-size:19pt}.info{gap:4mm}.grand strong{font-size:18pt}th,td{padding:2mm 1mm;font-size:8.5pt}}
@media print{body{padding:0}.sheet{max-width:none;width:100%;margin:0}.head{margin-bottom:6mm;padding-bottom:3mm}.logo{width:63mm}.info{margin-bottom:5mm}.intro{margin-bottom:3mm}th{padding:2mm 1.8mm}td{padding:1.75mm 1.8mm}.totals{margin-top:3mm;margin-bottom:5mm}.total-row{padding:1.55mm 2mm}.grand{padding:2.5mm 2mm}.grand strong{font-size:22pt}.footer{margin-top:4mm}.terms{border:0;padding:0;break-before:page;page-break-before:always}.terms .logo{width:58mm}.print-control{display:none!important}}
`;
function compile(inv,context={},options={}){
 const lines=Array.isArray(inv.regels)?inv.regels:[], rates=new Map();
 const mixedRates=new Set(lines.map(x=>n(x.btw))).size>1;
 let subtotal=0,vat=0;
 const rows=lines.map(l=>{
   const base=n(l.aantal)*n(l.prijs),rate=n(l.btw),tax=base*rate/100;
   subtotal+=base;vat+=tax;rates.set(rate,(rates.get(rate)||0)+tax);
   return '<tr'+(String(l.omschrijving||'').length>700?' class="long-row"':'')+'><td class="description">'+esc(l.omschrijving)+(options.showRate||mixedRates?' <small>('+qty(rate)+'% btw)</small>':'')+'</td><td class="num">'+qty(l.aantal)+(l.eenheid?' '+esc(l.eenheid):'')+'</td><td class="num">'+eur(l.prijs)+'</td><td class="num">'+eur(base)+'</td></tr>';
 }).join('');
 const total=subtotal+vat;
 const paid=options.paid!==undefined?n(options.paid):(inv.id==null?0:(context.klantBetalingen||[]).filter(p=>p.factuurId!=null&&String(p.factuurId)===String(inv.id)).reduce((s,p)=>s+n(p.bedrag),0));
 const remainder=total-paid;
 const k=options.client||(context.klanten||[]).find(k=>k.naam===inv.klant)||{}, p=context.companyProfile||{};
 const missing=['address','city','kvk','btw','iban'].filter(key=>!String(p[key]||'').trim());
 const company=['Martina vakwerk en techniek',[p.address,p.city].filter(Boolean).join(', '),p.kvk&&'KvK: '+p.kvk,p.btw&&'BTW: '+p.btw,p.iban&&'IBAN: '+p.iban,p.email,p.phone].filter(Boolean).map(esc).join(' | ');
 const draft=options.draft||inv.status==='Concept'||missing.length||!inv.klant||!inv.datum||!inv.nummer;
 const quote=inv.offerteSnapshot||{};
 const oldOffer=!quote.nummer&&inv.offerteId?(context.offertes||[]).find(o=>String(o.id||('legacy:'+o.nr))===String(inv.offerteId)):null;
 const quoteNumber=quote.nummer||oldOffer?.nummer||oldOffer?.nr||'';
 const specs=Array.isArray(quote.materialen)?quote.materialen.filter(m=>m.omschrijving):[];
 const logoTag='<img class="logo" src="'+esc(options.logo||logo)+'" alt="G Martina — Vakwerk en Techniek">';
 return '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Factuur '+esc(inv.nummer)+'</title><style>'+css+'</style></head><body>'+
 '<main class="sheet"><header class="head">'+logoTag+'<div><h1>FACTUUR</h1><div class="number">'+esc(inv.nummer||'—')+(draft?' · CONCEPT':'')+'</div></div></header>'+
 '<div class="info"><div><h2>FACTUUR AAN</h2>'+esc(inv.klant||'—')+'<br>'+[k.adres,[k.postcode,k.plaats].filter(Boolean).join(' ')].filter(Boolean).map(esc).join('<br>')+(k.adres||k.plaats?'<br>':'')+'Project: '+esc(inv.project||'—')+'</div><div><h2>FACTUURGEGEVENS</h2>Factuurdatum: '+esc(date(inv.datum))+'<br>Vervaldatum: '+esc(date(inv.vervaldatum))+(quoteNumber?'<br>Offerte: '+esc(quoteNumber):'')+'</div></div>'+
 (quote.titel?'<h2 class="quote-title">'+esc(quote.titel)+'</h2>':'')+
 ((quote.werklocatie||quote.werkduur)?'<div class="scope">'+(quote.werklocatie?'<p><b>Werklocatie:</b> '+esc(quote.werklocatie)+'</p>':'')+(quote.werkduur?'<p><b>Werkduur:</b> '+esc(quote.werkduur)+'</p>':'')+'</div>':'')+
 (inv.omschrijving?'<p class="intro">'+esc(inv.omschrijving)+'</p>':'')+
 '<table><colgroup><col style="width:48%"><col style="width:14%"><col style="width:18%"><col style="width:20%"></colgroup><thead><tr><th>Omschrijving</th><th class="num">Aantal</th><th class="num">Tarief</th><th class="num">Bedrag</th></tr></thead><tbody>'+rows+'</tbody></table>'+
 (specs.length?'<div class="materials"><h3>Materiaalspecificatie volgens offerte</h3><ul>'+specs.map(m=>'<li>'+esc(m.omschrijving)+(m.hoeveelheid?' — '+esc(m.hoeveelheid):'')+'</li>').join('')+'</ul></div>':'')+
 '<div class="totals"><div class="total-row"><span>Subtotaal excl. BTW</span><span>'+eur(subtotal)+'</span></div>'+
 [...rates.entries()].sort((a,b)=>a[0]-b[0]).map(([rate,tax])=>'<div class="total-row"><span>BTW '+qty(rate)+'%</span><span>'+eur(tax)+'</span></div>').join('')+
 '<div class="total-row"><b>Totaal incl. BTW</b><b>'+eur(total)+'</b></div><div class="total-row"><span>Reeds ontvangen</span><span class="paid">'+eur(paid)+'</span></div>'+
 '<div class="grand"><b>'+(remainder<0?'TE VEEL ONTVANGEN':'NOG TE BETALEN')+'</b><strong>'+eur(Math.abs(remainder))+'</strong></div></div>'+
 '<p>Bedankt voor uw vertrouwen en de prettige samenwerking.</p><footer class="footer">'+company+(missing.length?'<br>Bedrijfsgegevens nog niet volledig ingevuld.':'')+(draft?'<br>Concept — geen definitieve factuur.':'')+'</footer></main>'+
 '<main class="sheet terms"><header class="head">'+logoTag+'</header><h1>Betalings- en factuurvoorwaarden</h1><p class="subtitle">Martina vakwerk en techniek | Conceptversie 1.0</p>'+
 terms.map(([title,body],i)=>'<section><h2>'+(i+1)+'. '+esc(title)+'</h2><p>'+esc(body)+'</p></section>').join('')+
 (inv.voorwaarden?'<section><h2>Specifieke betalingsafspraak</h2><p class="intro">'+esc(inv.voorwaarden)+'</p></section>':'')+
 '<footer class="footer">Concept ter goedkeuring - geen definitief juridisch getoetste algemene voorwaarden.</footer></main>'+
 (options.details?'<main class="sheet terms details"><h1>Factuurspecificatie</h1>'+options.details+'</main>':'')+'</body></html>';
}
function show(doc){
 const win=window.open('','_blank');
 if(!win){alert('Sta pop-ups toe om de factuur als PDF te bewaren.');return;}
 win.document.open();win.document.write(doc);win.document.close();
 const button=win.document.createElement('button');button.type='button';button.className='print-control';button.textContent='Print / opslaan als PDF';button.style.cssText='display:block;margin:0 auto 16px;padding:12px 18px;font:inherit;cursor:pointer';button.onclick=()=>win.print();win.document.body.prepend(button);
 // Wait for the supplied logo and document layout before enabling printing.
 const ready=Promise.all(Array.from(win.document.images).map(img=>img.decode().catch(()=>{})));
 ready.then(()=>{if(!win.closed){win.focus();win.print();}});
}
window.gioInvoiceTemplate={compile,show,logo};
})();
