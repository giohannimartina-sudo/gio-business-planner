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
   return true;
 }finally{window.Date=Real}
}
