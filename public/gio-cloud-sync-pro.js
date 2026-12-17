
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const META='gioAccountSyncMetaV1';
const DEVICE='gioCloudDeviceV027';
const SNAPSHOT='gioCloudLocalSnapshotV027';
const QUEUE='gioCloudPendingV027';
let busy=false, autoTimer=null, applying=false, edits=0;
const owner=()=>loadCloudSession()?.user?.id;
const revision=()=>meta().owner===owner()?meta().lastRemote:null;
// Houd de versie van deze geopende administratie vast, ook wanneer een ander tabblad opslaat.
let base=revision(),account=owner();
function linked(){return account && account===owner() && base && base===revision()}

function ensure(){
  if(!window.data)return false;
  if(!Array.isArray(data.syncLog))data.syncLog=[];
  return true;
}
function meta(){
  try{return JSON.parse(localStorage.getItem(META)||'{}')}catch(e){return{}}
}
function setMeta(v){
  try{localStorage.setItem(META,JSON.stringify(v))}catch(e){}
}
function device(){
  let d={};try{d=JSON.parse(localStorage.getItem(DEVICE)||'{}')}catch(e){}
  if(!d.id){d={id:'dev-'+Math.random().toString(36).slice(2,10),name:/Mobi|Android|iPhone/i.test(navigator.userAgent)?'Master mobiel':'Master desktop',createdAt:new Date().toISOString()};try{localStorage.setItem(DEVICE,JSON.stringify(d))}catch(e){}}
  return d;
}
function saveSnapshot(reason='Voor cloud-wijziging'){
  try{localStorage.setItem(SNAPSHOT,JSON.stringify({at:new Date().toISOString(),reason,data:JSON.parse(JSON.stringify(data))}));return true}catch(e){return false}
}
function restoreSnapshot(){
  let snap=null;try{snap=JSON.parse(localStorage.getItem(SNAPSHOT)||'null')}catch(e){}
  if(!snap?.data){state('Er is nog geen lokale herstelkopie beschikbaar.','warn');return false}
  if(!confirm('Lokale herstelkopie terugzetten van '+new Date(snap.at).toLocaleString('nl-NL')+'?'))return false;
  const before=JSON.parse(JSON.stringify(data));
  try{Object.keys(data).forEach(k=>delete data[k]);Object.assign(data,JSON.parse(JSON.stringify(snap.data)));if(typeof window.save==='function')window.save();log('Lokale herstelkopie teruggezet','ok');state('Lokale herstelkopie teruggezet.','ok');setPending(true);refresh();return true}catch(e){Object.keys(data).forEach(k=>delete data[k]);Object.assign(data,before);state('Herstellen mislukt: '+e.message,'bad');return false}
}
function pending(){
  try{return localStorage.getItem(QUEUE)==='1'}catch(e){return false}
}
function setPending(v){
  try{v?localStorage.setItem(QUEUE,'1'):localStorage.removeItem(QUEUE)}catch(e){}
}
function log(msg,type='info'){
  ensure();
  data.syncLog.unshift({time:new Date().toISOString(),msg,type});
  data.syncLog=data.syncLog.slice(0,40);
}
function counts(){
  const keys=['klanten','projecten','uren','materiaal','uitgaven','medewerkers','ritten','facturen'];
  return keys.reduce((o,k)=>(o[k]=Array.isArray(data[k])?data[k].length:0,o),{});
}
function safePayload(){
  // Volledige masterdata blijft lokaal + cloud. Interne sync-log niet meesturen.
  const clone=JSON.parse(JSON.stringify(data));
  delete clone.syncLog;
  return clone;
}
function replaceData(payload){
  if(!payload||!['klanten','projecten','uren'].every(k=>Array.isArray(payload[k])))throw Error('Onvolledige cloudgegevens.');
  if(!saveSnapshot('Automatisch vóór Van cloud'))throw Error('Onvoldoende ruimte voor herstelkopie.');
  const before=JSON.parse(JSON.stringify(data));
  try{
    Object.keys(data).forEach(k=>delete data[k]);
    Object.assign(data,JSON.parse(JSON.stringify(payload)));
    applying=true;
    try{window.save()}finally{applying=false}
    clearTimeout(autoTimer);
    return true;
  }catch(e){
    Object.keys(data).forEach(k=>delete data[k]);
    Object.assign(data,before);
    throw e;
  }
}
function state(text,kind=''){
  cloudStatusMsg(text);
  const e=$('gioCloudState');
  if(e){e.className='gioCloudState '+kind;e.textContent=text}
}
async function api(method,body){
  const res=await gioCloudRequest(method,body);
  const json=await res.json();
  if(!res.ok)throw Error(json.error||'Cloudfout '+res.status);
  if(json.user_id!==owner())throw Error('Cloudaccount gewijzigd.');
  return json;
}
// Supabase jsonb kan de sleutels in een andere volgorde teruggeven.
function comparable(value){
  return JSON.stringify(value,(key,v)=>{
    if(!v||typeof v!=='object'||Array.isArray(v))return v;
    return Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]]));
  });
}
function extraCustomer(local,remote){
  const key=v=>String(v??'').trim().toLowerCase();
  const a=local.klanten,b=remote?.klanten;
  if(!Array.isArray(a)||!Array.isArray(b)||!b.length||a.length!==b.length+1)return null;
  const known=new Map();
  for(const k of a){
    const nr=key(k?.klantNr);
    if(!nr||!key(k.naam)||known.has(nr))return null;
    known.set(nr,k);
  }
  for(const k of b){
    const nr=key(k?.klantNr);
    if(!known.has(nr)||key(known.get(nr).naam)!==key(k.naam))return null;
    known.delete(nr);
  }
  const customer=known.values().next().value;
  if(b.some(k=>key(k.naam)===key(customer.naam)||(key(customer.id)&&key(k.id)===key(customer.id))))return null;
  return customer;
}
async function reconcile(row,start,user){
  const local=safePayload(),remote=row.payload;
  const customer=extraCustomer(local,remote);
  let ts=row.updated_at;
  if(customer){
    const question='Alleen '+customer.klantNr+' ('+customer.naam+') toevoegen aan de cloud van '+loadCloudSession().email+
      '? De bestaande '+remote.klanten.length+' klanten en alle andere cloudgegevens blijven behouden.';
    if(!confirm(question)){state('Geannuleerd. Geen gegevens gewijzigd.','warn');return false}
    const payload={...remote,klanten:[...remote.klanten,customer]};
    const result=await api('POST',{payload,base_updated_at:ts});
    ts=result.row?.updated_at;
    if(!ts)throw Error('Opslag niet bevestigd.');
    if(edits!==start||comparable(local)!==comparable(result.row.payload)){
      // Geen volledige koppeling zolang andere lokale of externe wijzigingen ontbreken.
      base=null;
      setMeta({owner:user,lastRemote:null});
      setPending(true);
      state('Klant toegevoegd. Andere verschillen blijven bewaard. Automatische synchronisatie gepauzeerd.','warn');
      return true;
    }
  }else if(comparable(local)!==comparable(remote)){
    throw Error('Verschillende versies. Lokaal '+local.klanten.length+' klanten, cloud '+(remote?.klanten?.length??'?')+'. Niets overschreven.');
  }
  account=user;base=ts;
  setMeta({owner:user,lastRemote:ts,lastPush:new Date().toISOString()});
  setPending(false);
  state((customer?'Klant toegevoegd. ':'')+'Gekoppeld met '+local.klanten.length+' klanten.','ok');
  return true;
}
async function sync(mode,silent=false){
  if(busy||silent&&!linked())return false;
  busy=true;
  const start=edits,user=owner();
  try{
    if(!navigator.onLine)throw Error('Offline. Wijzigingen blijven lokaal bewaard.');
    const {row}=await api('GET');
    if(user!==owner()||start!==edits)throw Error('Lokale wijziging tijdens ophalen. Niets vervangen.');
    const ts=row?.updated_at??null;
    if(row&&!ts)throw Error('Cloudversie ontbreekt.');
    const upload=mode==='force'||mode==='push'||(mode==='auto'&&(pending()||!row));
    if(upload){
      if(mode!=='force' && row && (!linked()||base!==ts)){
        if(!silent && (!meta().owner||meta().owner===user))return await reconcile(row,start,user);
        throw Error('Versies verschillen. Niets overschreven. Controleer het account en kies Opslaan naar cloud om te vergelijken.');
      }
      if(!row && (silent||!confirm('Huidige administratie als eerste versie opslaan bij '+loadCloudSession().email+'?')))return false;
      const result=await api('POST',{payload:safePayload(),base_updated_at:ts});
      if(!result.row?.updated_at)throw Error('Opslag niet bevestigd.');
      account=user;base=result.row.updated_at;
      setMeta({owner:user,lastRemote:base,lastPush:new Date().toISOString()});
      setPending(edits!==start);
      if(pending())schedule();
      log('Gegevens naar cloud','ok');
    }else{
      if(!row)throw Error('Cloud is leeg.');
      if(linked()&&ts===base&&!pending()){state('Cloudversie onveranderd. Cloud: '+row.payload.klanten.length+' klanten. Dit apparaat: '+data.klanten.length+'.','ok');return true}
      if((!linked()||pending())&&(silent||!confirm('Lokale gegevens vervangen door de cloudversie? Er wordt een herstelkopie gemaakt.')))return false;
      replaceData(row.payload);
      account=user;base=ts;
      setMeta({owner:user,lastRemote:base,lastPull:new Date().toISOString()});
      setPending(false);
      log('Cloudgegevens opgehaald','ok');
      window.render?.();
      if($('gioClientList'))window.gioRenderClients?.();
      window.gioRitInit?.();
    }
    state(pending()?'Nieuwe wijzigingen in wachtrij.':'Synchronisatie voltooid met '+data.klanten.length+' klanten.','ok');
    return true;
  }catch(e){state(e.message,'warn');return false}
  finally{busy=false;refresh()}
}
function schedule(){
  clearTimeout(autoTimer);
  autoTimer=setTimeout(()=>{
    if(!pending()||!navigator.onLine||!linked())return;
    if(busy)schedule();else sync('auto',true);
  },5000);
}
function refresh(){
  if(!$('gioCloudKpis'))return;
  const m=meta(),c=counts();
  $('gioCloudKpis').innerHTML=`
    <div class="gioCloudKpi"><small>Verbinding</small><b>${navigator.onLine?'Online':'Offline'}</b></div>
    <div class="gioCloudKpi"><small>Wachtrij</small><b>${pending()?'Ja':'Nee'}</b></div>
    <div class="gioCloudKpi"><small>Laatste push</small><b>${m.lastPush?new Date(m.lastPush).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):'-'}</b></div>
    <div class="gioCloudKpi"><small>Projecten</small><b>${c.projecten}</b></div>
    <div class="gioCloudKpi"><small>Apparaat</small><b>${esc(device().name)}</b></div>`;
  $('gioCloudLog').innerHTML=(data.syncLog||[]).length?data.syncLog.map(x=>`<div><b>${new Date(x.time).toLocaleString('nl-NL')}</b><br>${esc(x.msg)}</div>`).join(''):'Nog geen sync-log.';
}
function inject(){
  if($('cloudpro2'))return;
  const main=document.querySelector('main');if(!main)return;
  const s=document.createElement('section');s.id='cloudpro2';s.className='page';
  s.innerHTML=`<div class="card"><h2>☁️ Cloud Sync & Data PRO</h2>
    <div id="gioCloudState" class="gioCloudState">Cloudstatus controleren…</div>
    <div id="gioCloudKpis" class="gioCloudKpis"></div>
    <div class="gioCloudActions">
      <button class="btn" onclick="gioCloudSyncNow()">🔄 Synchroniseren</button>
      <button class="btn2" onclick="gioCloudPull()">⬇️ Van cloud</button>
      <button class="btn2" onclick="gioCloudPush()">⬆️ Naar cloud</button>
      <button class="btn2" onclick="gioCloudRestore()">↩️ Herstel lokale versie</button>
      <button class="btn2" onclick="gioCloudRenameDevice()">✏️ Apparaatnaam</button>
      <button class="btn2" onclick="gioCloudForcePush()">⚠️ Forceer lokale versie</button>
    </div>
    <p><small>Automatische sync gebruikt een korte vertraging na wijzigingen. Bij internetuitval blijft de lokale app werken en wordt een wachtrij gemarkeerd.</small></p>
  </div>
  <div class="card"><h2>Sync-log</h2><div id="gioCloudLog" class="gioCloudLog"></div></div>`;
  main.appendChild(s);

  const nav=document.querySelector('aside nav');
  if(nav&&!([...nav.querySelectorAll('button')].some(b=>b.textContent.includes('Cloud Sync & Data PRO')))){
    const b=document.createElement('button');
    b.textContent='☁️ Cloud Sync & Data PRO';
    b.onclick=()=>{show('cloudpro2',b);gioCloudInit()};
    nav.appendChild(b);
  }
}
window.gioCloudPull=()=>sync('pull');
window.gioCloudRestore=()=>restoreSnapshot();
window.gioCloudRenameDevice=()=>{const d=device();const n=prompt('Naam van dit apparaat:',d.name);if(n){d.name=String(n).trim().slice(0,60)||d.name;try{localStorage.setItem(DEVICE,JSON.stringify(d))}catch(e){}refresh();}};
window.gioCloudPush=()=>sync('push');
window.gioCloudForcePush=()=>confirm('Alleen gebruiken als je zeker weet dat de lokale gegevens de juiste nieuwste versie zijn. Cloud overschrijven?')&&sync('force');
window.gioCloudSyncNow=()=>sync('auto');
window.gioCloudInit=async()=>{
  ensure();refresh();
  try{const {row}=await api('GET');state(row?'Cloudverbinding actief.':'Cloud is leeg.','ok')}
  catch(e){state(e.message,'warn')}
};
function patchSave(){
  const old=window.save;
  if(typeof old!=='function'||old.__cloud026)return;
  window.save=function(){
    const result=old.apply(this,arguments);
    if(applying)return result;
    edits++;setPending(true);schedule();
    refresh();
    return result;
  };
  window.save.__cloud026=true;
}
function patchMenus(){
  const old=window.gioOpenMoreOverlay;
  window.gioOpenMoreOverlay=function(){
    old?.();
    setTimeout(()=>{
      const g=document.querySelector('#gioOverlayBody .gioOverlayGrid');
      if(g&&!g.textContent.includes('Cloud Sync & Data PRO'))g.insertAdjacentHTML('beforeend',`<button onclick="gioApprovedGo('cloudpro2');gioCloudInit()"><i>☁️</i>Cloud Sync & Data PRO</button>`);
    },0);
  };
}
function init(){
  ensure();inject();patchMenus();refresh();
  window.addEventListener('online',()=>{state('Internet terug. Wachtrij wordt gesynchroniseerd…','ok');if(pending())schedule()});
  window.addEventListener('offline',()=>state('Offline: lokale modus actief. Wijzigingen blijven bewaard.','warn'));
  setInterval(()=>{if(navigator.onLine)sync('auto',true)},15000);
  document.title='GIO Business Planner PRO — MOBILE DEV 027';
  try{localStorage.setItem('gioMobileBuild','MOBILE DEV 027')}catch(e){}
}
patchSave();
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',()=>setTimeout(init,2200)):setTimeout(init,2200);
})();
