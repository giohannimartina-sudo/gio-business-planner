(() => {
'use strict';
const byId=id=>document.getElementById(id);
const number=v=>Number.isFinite(+v)?+v:0;
const cents=v=>Math.round((number(v)+Number.EPSILON)*100);
const money=n=>(n/100).toLocaleString('nl-NL',{style:'currency',currency:'EUR'});
const fmt=n=>n.toLocaleString('nl-NL',{maximumFractionDigits:2});
const dateOf=x=>String(x.datum||x.date||'').slice(0,10);
const modes={full:'Volledig uurtarief',half:'50% van het uurtarief',custom:'Eigen reisuurtarief',off:'Niet doorberekenen'};
const config=()=>data.clockCosts||{rules:[],days:[]};
function agreement(project,client,day){
  const latest=(scope,key)=>config().rules.filter(x=>x.scope===scope&&x.key===key&&x.day<=day)
    .sort((a,b)=>b.day.localeCompare(a.day))[0];
  const specific=latest('project',project);
  return specific&&specific.mode!=='inherit'?specific:latest('client',client);
}
function interval(start,end){
  if(!/^\d{2}:\d{2}/.test(start)||!/^\d{2}:\d{2}/.test(end))return null;
  const toMin=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const a=toMin(start),b=toMin(end);
  return [a,b<a?b+1440:b];
}
function summary(project,key,day,draft,client,fallback){
  const dates=new Map();
  function bucket(date){
    if(!dates.has(date))dates.set(date,{sources:[],net:{mat:0,parking:0,other:0},work:0,mins:0,travel:0,route:0,spans:[],overlap:0,km:0,mat:0,parking:0,other:0});
    return dates.get(date);
  }
  const matches=x=>x.project===project&&(!client||!x.klant||x.klant===client);
  for(const x of [...data.uren,...(draft?[draft]:[])].filter(matches)){
    const b=bucket(dateOf(x));
    if(x.soort==='reis'){b.travel+=Math.round(gioHours(x)*60);continue}
    const span=interval(x.start,x.einde);
    if(span)b.spans.push(span);
    b.sources.push(x);
    b.work+=cents(gioAmountHour(x,x.tarief||fallback||data.uurloon));
    b.mins+=Math.round(gioHours(x)*60);
  }
  for(const x of gioBillableTrips().filter(matches)){
    const b=bucket(dateOf(x));
    b.km+=cents(x.bedrag);
    const trip=x.ritId!=null&&data.ritten?.find(r=>String(r.id)===String(x.ritId));
    const span=trip&&!trip.handmatig&&interval(trip.starttijd,trip.eindtijd);
    if(span){
      const [start,end]=span;
      b.route+=end-start;
      const overlap=b.spans.reduce((sum,[a,z])=>sum+Math.max(0,Math.min(end,z)-Math.max(start,a)),0);
      b.overlap+=Math.min(end-start,overlap);
    }else b.route+=Math.round(number(x.reistijdVerkeer||x.reistijdNormaal));
  }
  for(const x of data.materiaal.filter(matches)){
    if(x.doorberekenen===false)continue;
    const b=bucket(dateOf(x)),amount=gioAmountMat(x);
    b.mat+=cents(amount);
    b.net.mat+=netCost(x,amount);
  }
  for(const x of data.uitgaven.filter(matches)){
    if(x.doorberekenen!==true)continue;
    const b=bucket(dateOf(x)),kind=/parkeer|parkeren/i.test(x.categorie+' '+x.omschrijving)?'parking':'other';
    b[kind]+=cents(x.bedrag);
    b.net[kind]+=netCost(x,number(x.bedrag));
  }
  for(const x of config().days)if(x.project===project)bucket(x.day).manual=x;
  const current=bucket(day);
  let total=0,unpriced=false;
  for(const [date,b] of dates){
    const rule=agreement(project,key,date);
    b.rule=rule;
    b.minutes=b.manual?.minutes??(b.travel||b.route);
    const rate=b.mins?b.work*60/b.mins:0;
    b.workRate=rate;
    const automatic=b.manual?.minutes==null&&!b.travel?b.overlap:0;
    const overlap=Math.min(b.mins,b.manual?.inside?b.minutes:automatic);
    b.deducted=overlap;
    b.work-=Math.round(rate*overlap/60);
    b.mins-=overlap;
    b.rate=rule?.mode==='custom'?cents(rule.rate):rule?.mode==='full'?rate:rule?.mode==='half'?rate/2:0;
    b.missing=b.minutes>0&&(!rule||(['full','half'].includes(rule.mode)&&!rate));
    unpriced ||= b.missing;
    b.fee=Math.round(b.minutes*b.rate/60);
    b.sum=b.work+b.fee+b.km+b.mat+b.parking+b.other;
    total+=b.sum;
  }
  return {current,total,unpriced,dates};
}
// De dagkaart toont bonbedragen. Voor doorbelasting gaat de opgegeven
// inkoop-btw er eerst af, vóór toepassing van het factuurtarief.
function netCost(x,gross){
  const tax=x.btwBedrag!=null?number(x.btwBedrag):gross-gross/(1+number(x.btwPerc)/100);
  return cents(gross)-cents(tax);
}
window.gioInvoiceNetMaterial=x=>netCost(x,gioAmountMat(x))/100;
window.gioProjectBilling=function(project,options={}){
  const {naam:client,data:c}=gioClient(project);
  const {dates,unpriced}=summary(project,c.klantNr||client,'',null,client,options.fallback);
  const enabled=k=>options[k]!==false;
  const lines=[],hours=[];
  const sums={work:0,travel:0,km:0,mat:0,parking:0,other:0};
  const labels={work:'Werkuren',travel:'Reisuren',km:'KM-vergoeding',mat:'Materiaal',parking:'Parkeerkosten',other:'Overige uitgaven'};
  const vat=number(options.vat);
  let minutes=0,travelMinutes=0;
  function add(kind,amount,count=1,unit='post'){
    if(!enabled(kind)||!amount)return;
    sums[kind]+=amount;
    const rate=Math.round(amount/count);
    const exact=count>0&&Math.abs(count*100-Math.round(count*100))<1e-7&&Math.round(rate*count)===amount;
    const description=labels[kind]+(!exact?' ('+fmt(count)+' '+unit+')':'');
    const price=exact?rate:amount;
    const existing=lines.find(l=>l.kind===kind&&l.prijs===price/100&&l.eenheid===unit&&l.omschrijving===description);
    if(existing&&exact&&unit!=='post'&&Math.round((existing.aantal+count)*price)===existing.cent+amount){
      existing.aantal=gioMoneyRound(existing.aantal+count);existing.cent+=amount;
    }else lines.push({kind,omschrijving:description,aantal:exact?count:1,eenheid:exact?unit:'post',prijs:price/100,btw:vat,cent:amount});
  }
  for(const [date,b] of dates){
    if(enabled('work')){
      minutes+=b.mins;
      if(b.mins){
        const source=b.sources.length===1?b.sources[0]:{};
        hours.push({datum:date,klant:client,start:source.start,einde:source.einde,uren:b.mins/60,bedrag:b.work/100});
      }
      add('work',b.work,b.mins/60,'uur');
    }
    if(enabled('travel'))travelMinutes+=b.minutes;
    add('travel',b.fee,b.minutes/60,'uur');
  }
  const trips=enabled('km')?gioBillableTrips().filter(x=>x.project===project&&(!client||!x.klant||client===x.klant)):[];
  for(const t of trips)add('km',cents(t.bedrag),number(t.km)||1,t.km?'km':'post');
  for(const k of ['mat','parking','other'])add(k,[...dates.values()].reduce((s,b)=>s+b.net[k],0));
  const subtotal=Object.values(sums).reduce((a,b)=>a+b,0);
  const tax=Math.round(subtotal*vat/100);
  const paid=gioRows(project).pay.reduce((s,x)=>s+cents(gioAmountPay(x)),0);
  return {lines,hours,trips,unpriced:enabled('travel')&&unpriced,uren:minutes/60,reisuren:travelMinutes/60,
    arbeid:sums.work/100,reis:sums.travel/100,km:sums.km/100,mat:sums.mat/100,
    uit:(sums.parking+sums.other)/100,parking:sums.parking/100,other:sums.other/100,
    sub:subtotal/100,btw:tax/100,total:(subtotal+tax)/100,paid:paid/100,open:(subtotal+tax-paid)/100};
};
function write(next){
  const old=data.clockCosts;
  data.clockCosts=next;
  try{save()}catch(e){if(old)data.clockCosts=old;else delete data.clockCosts;throw e}
}
function attach(pro){
  const project=byId(pro?'gioHoursProject':'uProject'),date=byId(pro?'gioHoursDate':'uDatum');
  const customer=byId(pro?'gioHoursClient':'uKlant');
  const panel=document.createElement('div');
  panel.className='card gioClockCosts';
  panel.style.cssText='margin-top:14px;min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums';
  panel.innerHTML=`
    <h3>Dagkosten per project</h3><div data-label></div>
    <div data-rows></div><small data-info></small>
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Reisuren en tarief aanpassen</summary>
      <label>Reistijd heen en terug samen (minuten)</label>
      <input type="number" min="0" max="1440" step="1" placeholder="Automatisch uit uren of route">
      <label><input style="width:auto" type="checkbox"> Reistijd zit al in de klokuren</label>
      <small>Laat de minuten leeg voor automatische reistijd. Vul 0 in voor geen reis. Minuten gelden alleen voor deze dag en dit project.</small>
      <label>Tarief vanaf de gekozen datum</label>
      <select data-scope><option value="client">Voor deze klant</option><option value="project">Alleen dit project</option></select>
      <select data-mode><option value="">Tarief behouden</option></select>
      <input type="number" aria-label="Eigen tarief per reisuur" placeholder="€ per reisuur" min="0" step="0.01" hidden>
      <small>Volledig en 50% volgen het gemiddelde werktarief van die dag. Een projectafspraak gaat voor.</small>
      <button type="button" class="btn">Reisinstellingen opslaan</button>
    </details><small role="status"></small>`;
  if(pro)byId('gioHoursKpis').after(panel);
  else project.closest('.gioClockCard').after(panel);
  const el=q=>panel.querySelector(q);
  const [minutes,inside,price]=panel.querySelectorAll('input');
  const scope=el('[data-scope]'),mode=el('[data-mode]'),status=el('[role=status]');
  for(const [value,name] of Object.entries(modes))mode.add(new Option(name,value));
  mode.add(new Option('Klantafspraak volgen','inherit'));
  const options=()=>{
    mode.lastElementChild.disabled=scope.value!=='project';
    if(scope.value==='client'&&mode.value==='inherit')mode.value='';
    price.hidden=mode.value!=='custom';
    price.style.display=price.hidden?'none':'block';
  };
  scope.onchange=mode.onchange=options;
  options();
  let selected='',previous='';
  function context(){
    const active=pro?data.activeUur:data.activeClock;
    const name=active?.project||project.value;
    const day=active?.datum||date.value;
    const p=data.projecten.find(x=>x.naam===name);
    const client=p?.klant||active?.klant||customer.value;
    const c=data.klanten.find(x=>x.naam===client);
    return {name,day,client,key:c?.klantNr||client,active};
  }
  function update(force=false){
    const {name,day,client,key,active}=context();
    panel.hidden=!name||!day;
    if(panel.hidden)return;
    const draft=pro?null:preview;
    const {current:b,total,unpriced}=summary(name,key,day,draft,client);
    const id=JSON.stringify([name,day,key]);
    const signature=JSON.stringify([id,b,total,unpriced,!!draft,!!active]);
    if(!force&&previous===signature)return;
    previous=signature;
    if(selected!==id||force||!el('details').open){
      minutes.value=b.manual?.minutes??'';
      inside.checked=!!b.manual?.inside;
      scope.value=key?'client':'project';
      scope.firstElementChild.disabled=!key;
      mode.value='';price.value=b.rule?.rate??'';options();
      status.textContent='';
    }
    selected=id;
    el('[data-label]').textContent=[name,client,day.split('-').reverse().join('-')].filter(Boolean).join(' · ');
    const rows=el('[data-rows]');
    rows.replaceChildren();
    function row(label,value,bold=false){
      const line=document.createElement('div');
      line.style.cssText='display:flex;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid #8885;overflow-wrap:anywhere';
      if(bold)line.style.fontWeight='bold';
      const right=document.createElement('span');
      right.style.whiteSpace='nowrap';right.textContent=value;
      line.append(label,right);rows.append(line);
    }
    row('Onderdeel','Bedrag',true);
    row('Werkuren ('+fmt(b.mins/60)+' u'+(b.mins?' × '+money(b.workRate):'')+')',money(b.work));
    row('Reisuren ('+b.minutes+' min'+(b.rate?' × '+money(b.rate)+'/u':'')+')',b.missing?'Nog open':money(b.fee));
    row('Kilometervergoeding',money(b.km));
    row('Materialen',money(b.mat));
    row('Parkeerkosten',money(b.parking));
    if(b.other)row('Overige uitgaven',money(b.other));
    row('Dag vóór btw-correctie',money(b.sum),true);
    row('Project · alle dagen',money(total),true);
    el('[data-info]').textContent=[
      draft?'Voorlopig · klik op Opslaan bij de klok.':active?'Ingeklokt · lopende uren volgen bij uitklokken.':'',
      b.rule?(b.rule.scope==='project'?'Project':'Klant')+' · '+modes[b.rule.mode]:'Kies een reistarief.',
      b.deducted?b.deducted+' min reistijd afgetrokken van de werkuren.':'',
      unpriced?'Reisuren zonder tarief ontbreken in het totaal.':'',
      'Alleen doorberekende kosten. Geen factuur.'
    ].join(' ');
  }
  el('button').onclick=()=>{
    const {name,day,key}=context();
    if(selected!==JSON.stringify([name,day,key]))return update(true);
    if(!minutes.reportValidity()||(!price.hidden&&(!price.value||!price.reportValidity()))){
      status.textContent='Controleer de minuten en het reisuurtarief.';return;
    }
    const next=structuredClone(config());
    next.days=next.days.filter(x=>x.project!==name||x.day!==day);
    if(minutes.value!==''||inside.checked)next.days.push({project:name,day,minutes:minutes.value===''?null:+minutes.value,inside:inside.checked});
    if(mode.value){
      const target=scope.value==='client'?key:name;
      next.rules=next.rules.filter(x=>x.key!==target||x.scope!==scope.value||x.day!==day);
      next.rules.push({key:target,scope:scope.value,day,mode:mode.value,rate:mode.value==='custom'?+price.value:0});
    }
    write(next);update(true);el('details').open=false;status.textContent='Reisinstellingen opgeslagen.';
  };
  for(const input of [project,date,customer])input.addEventListener('change',()=>update());
  setInterval(()=>{if(panel.parentElement.getClientRects().length)update()},1200);
  update();
  return update;
}
let preview=null;
const clock=attach(false);
const enter=window.clockIn,leave=window.clockOut,store=window.saveUren,calc=window.berekenUren;
function pauseMinutes(a){
  return number(a?.pauzeMin)+(a?.paused?Math.max(0,Math.floor((Date.now()-Date.parse(a.pauseAt))/60000)):0);
}
window.pauseClock=()=>{
  const a=data.activeClock;
  if(!a?.running||preview)return;
  a.pauzeMin=pauseMinutes(a);
  a.paused=!a.paused;
  a.pauseAt=a.paused?new Date().toISOString():null;
  save();
  byId('pauseBtn').textContent=a.paused?'▶ Hervatten':'▣ Pauze';
  gioClockStatus(a.paused?'paused':'running',a.paused?'Pauze':'Ingeklokt');
};
window.berekenUren=()=>{
  const r=calc();
  const pause=preview?.pauzeMin??pauseMinutes(data.activeClock);
  if(pause&&r.uren){
    r.uren=Math.max(0,Math.round(r.uren*60)-pause)/60;
    r.bedrag=r.uren*(+byId('uTarief').value||35);
    byId('uUren').textContent=fmt(r.uren)+' u';
    byId('uBedrag').textContent=money(cents(r.bedrag));
  }
  return r;
};
window.clockIn=()=>{
  if(data.activeClock?.running&&!preview&&data.activeClock.paused)return window.pauseClock();
  if(data.activeClock?.running)return alert('Sla de huidige klokregistratie eerst op.');
  preview=null;enter();clock();
};
window.clockOut=()=>{
  if(preview)return;
  leave();
  const r=window.berekenUren();
  preview={...r,start:byId('uStart').value,einde:byId('uEinde').value,project:byId('uProject').value,klant:byId('uKlant').value,datum:byId('uDatum').value,pauzeMin:pauseMinutes(data.activeClock)};
  clock();
};
window.saveUren=()=>{
  if(!byId('uEinde').value)return alert('Klok eerst uit.');
  const pause=preview?.pauzeMin??pauseMinutes(data.activeClock);
  const old=data.uren.length,clockBefore=data.activeClock,trips=data.gioClientTrips?.slice();
  try{store()}catch(error){
    data.uren.length=old;
    data.activeClock=clockBefore;
    data.gioClientTrips=trips;
    throw error;
  }
  if(data.uren.length>old){
    if(pause){data.uren[old].pauzeMin=pause;save()}
    preview=null;byId('uEinde').value='';byId('pauseBtn').textContent='▣ Pauze';clock();
  }
};
function initPro(){
  if(!byId('gioHoursKpis'))return setTimeout(initPro,250);
  const refresh=attach(true);
  for(const name of ['gioHoursStart','gioHoursStop','gioHoursSaveEdit']){
    const fn=window[name];
    window[name]=function(...args){
      const active=data.activeUur;
      const result=fn.apply(this,args);
      if(name==='gioHoursStop'&&active&&!data.activeUur){
        byId('gioHoursProject').value=active.project;
        byId('gioHoursDate').value=active.datum;
        byId('gioHoursClient').value=active.klant;
      }
      refresh();return result;
    };
  }
}
setTimeout(initPro,2000);
})();
