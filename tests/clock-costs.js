()=>{
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const d='2026-03-16',p='Schilderwerk',client='Proef';
 const entry={project:p,datum:d,klant:client};
 data.klanten=[{naam:client,klantNr:'K1'},{naam:'Anders',klantNr:'K2'}];
 data.projecten=[{naam:p,klant:client},{naam:'B',klant:client},{naam:'C',klant:'Anders'}];
 data.uren=[{...entry,datum:'2026-03-15',uren:1,bedrag:50}];
 data.materiaal=[{...entry,bedrag:25}];
 data.uitgaven=[{...entry,categorie:'Parkeren',bedrag:17.83,doorberekenen:true},{...entry,bedrag:100,doorberekenen:false}];
 data.kmRegistraties=[{...entry,km:50,tarief:.35,bedrag:17.5,reistijdNormaal:90}];
 data.gioClientTrips=[{...entry,bedrag:17.5}];
 data.activeClock=null;data.activeUur=null;delete data.clockCosts;
 render();gioHoursInit();show('uren',document.querySelector('nav button'));
 uProject.value=p;uDatum.value=d;uKlant.value=client;uTarief.value='50';
 const box=document.querySelector('#uren .gioClockCosts');
 const rows=()=>box.querySelector('[data-rows]').textContent;
 const set=(mode,scope='client')=>{
   const s=box.querySelector('[data-scope]'),m=box.querySelector('[data-mode]');
   s.value=scope;s.onchange();m.value=mode;m.onchange();
   box.querySelector('[aria-label]').value=35;box.querySelector('button').click();
 };
 const Real=Date;
 function at(time){window.Date=class extends Real{constructor(...a){super(...(a.length?a:[d+'T'+time+':00']))}static now(){return new Real(d+'T'+time+':00').getTime()}}}
 try{
   at('08:00');clockIn();at('12:00');pauseClock();at('12:30');pauseClock();at('17:00');clockOut();
   check(rows().includes('425,00')&&rows().includes('Nog open'),rows());
   set('custom');
   check(rows().includes('537,83')&&rows().includes('587,83'),rows());
   saveUren();check(rows().includes('537,83')&&data.uren.at(-1).uren===8.5,rows());
   check(JSON.parse(localStorage.gioTestBetaald).clockCosts.rules[0].rate===35,'opslag');
   data.uitgaven[0].btwBedrag=17.83-17.83/1.21;
   gioFillProjectSelects();gioInvProject.value=p;gioInvBtwPct.value=21;
   const previous=data.uren.shift();
   gioRenderInvoice();
   const bill=gioInvoiceTotals(p),card=financeTotals(p);
   check(bill.sub===534.74&&bill.btw===112.30&&bill.total===647.04&&bill.parking===14.74,JSON.stringify(bill));
   check(card.totaalProject===bill.sub&&card.reis===52.50,'projectkaart');
   check(gioInvoicePrintable.textContent.includes('647,04')&&gioInvoicePrintable.textContent.includes('Reisuren'),'voorbeeld');
   for(const [input,amount] of [[gioInvShowUren,425],[gioInvTravel,52.5],[gioInvKm,17.5],[gioInvShowMateriaal,25],[gioInvParking,14.74]]){
     input.checked=false;
     check(gioInvoiceTotals(p).sub===gioMoneyRound(534.74-amount),input.id);
     input.checked=true;
   }
   gioInvBtwPct.value=9;check(gioInvoiceTotals(p).total===582.87,'9% btw');
   gioInvBtwPct.value=0;check(gioInvoiceTotals(p).total===534.74,'0% btw');
   gioInvBtwPct.value=21;
   gioNewInvoice();gioInvoiceProject.value=p;gioInvoiceProject.dispatchEvent(new Event('change'));
   check(gioInvoiceClient.value===client&&document.querySelectorAll('#gioInvoiceLines .gioInvoiceLine').length===5,'concept');
   gioSaveInvoice();
   check(data.facturen[0].regels.length===5&&gioMoneyRound(data.facturen[0].regels.reduce((s,l)=>s+l.aantal*l.prijs,0))===534.74,'regels opslaan');
   data.uren.unshift(previous);
   data.ritten=[{id:'rit',starttijd:'08:00',eindtijd:'08:30'}];
   data.kmRegistraties[0].ritId='rit';
   uDatum.dispatchEvent(new Event('change'));
   check(rows().includes('400,00')&&rows().includes('17,50')&&rows().includes('477,83'),rows());
   delete data.kmRegistraties[0].ritId;
   set('half','project');check(rows().includes('37,50'),rows());
   set('full','project');check(rows().includes('75,00'),rows());
   box.querySelector('input').value=60;
   box.querySelector('[type=checkbox]').checked=true;
   set('inherit','project');check(rows().includes('375,00')&&rows().includes('35,00'),rows());
   const pro=document.querySelector('#urenpro2 .gioClockCosts');
   show('urenpro2',document.querySelector('nav button'));gioHoursInit();
   gioHoursDate.value=d;gioHoursClient.value=client;gioHoursProject.value='B';
   gioHoursRate.value=50;gioHoursSaveRate();
   data.kmRegistraties.push({...entry,project:'B',reistijdNormaal:60});
   at('18:00');gioHoursStart();at('19:00');gioHoursStop();
   check(pro.textContent.includes('85,00'),pro.textContent);
   gioHoursProject.value='C';gioHoursClient.value='Anders';
   data.kmRegistraties.push({...entry,klant:'Anders',project:'C',reistijdNormaal:60});
   gioHoursProject.dispatchEvent(new Event('change'));
   check(pro.textContent.includes('Nog open'),pro.textContent);
   data.uren=[];data.kmRegistraties=[];data.gioClientTrips=[];data.materiaal=[];data.uitgaven=[];
   data.projecten[0].start=d;data.projecten[0].eind='2026-03-22';
   data.clockCosts={rules:[{scope:'client',key:'K1',day:d,mode:'custom',rate:35}],days:[]};
   data.klanten[0].gioRoute={km:50,rate:.35,minutes:90};
   gioHoursInit();gioHoursProject.value=p;gioHoursClient.value=client;gioHoursDate.value=d;
   at('08:00');gioHoursStart();at('10:00');gioHoursStop();
   uDatum.value=d;uProject.value=p;uKlant.value=client;
   at('11:00');clockIn();at('12:00');clockOut();saveUren();
   const totals=()=>gioProjectBilling(p,{vat:21});
   check(totals().km===17.5&&totals().report.days===1,'dubbele klok');
   for(let i=17;i<=20;i++)data.uren.push({...entry,datum:'2026-03-'+i,uren:8,bedrag:400});
   uDatum.dispatchEvent(new Event('change'));
   for(const [field,value] of [['km',50],['rate',.35],['time',90]]){
     const input=box.querySelector('[data-'+field+']');
     input.value=value;input.dispatchEvent(new Event('input'));
   }
   box.querySelector('button').click();
   const week=totals();
   check(week.report.days===5&&week.report.returns===5&&week.report.travelDays===5,week.report.daysText);
   check(week.km===87.5&&week.reis===262.5&&week.report.tripText.includes('250 km'),week.report.tripText);
   check(week.report.plan[0].includes('5 van 5'),week.report.plan[0]);
   const skip=box.querySelector('[data-skip]');
   skip.checked=true;box.querySelector('button').click();
   check(totals().report.travelDays===4&&totals().km===70&&totals().reis===210,'niet gereden');
   check(totals().report.days===5,'werkdagen behouden');
   skip.checked=false;box.querySelector('button').click();
   data.kmRegistraties.push({...entry,km:12,bedrag:6,tarief:.5},{...entry,km:14,bedrag:7,tarief:.5});
   check(totals().km===83&&totals().report.travelDays===5&&totals().report.returns===4,'handmatige ritten');
   data.kmRegistraties=[];fillProSelects();proProjectSelect.value=p;renderProjectkaartPro();
   check(proProjectContent.textContent.includes('5 reisdagen'),'projectkaart reisdagen');
   gioBudgetDays.value=4;gioSaveDayPlan();
   check(proProjectContent.textContent.includes('Meer werkdagen dan gepland'),'planning overschreden');
   gioInvProject.value=p;gioRenderInvoice();
   check(gioInvoicePrintable.textContent.includes('5 reisdagen'),'projectfactuur reisdagen');
   gioNewInvoice();gioInvoiceProject.value=p;gioInvoiceProject.dispatchEvent(new Event('change'));
   check(gioInvoiceDays.textContent.includes('5 werkdagen'),'concept werkdagen');
   gioSaveInvoice();const saved=data.facturen[0];
   data.uren=[];gioEditInvoice(saved.id);
   const print=window.print;window.print=()=>{};
   try{gioPreviewInvoice()}finally{window.print=print}
   check(gioInvoicePrint.textContent.includes('250 km')&&gioInvoicePrint.textContent.includes('20-03-2026'),'bewaarde factuur');
   return true;
 }finally{window.Date=Real}
}
