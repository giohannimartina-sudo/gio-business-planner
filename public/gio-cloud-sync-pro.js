
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='gio-master';
const META='gioCloudSyncMetaV027';
const DEVICE='gioCloudDeviceV027';
const SNAPSHOT='gioCloudLocalSnapshotV027';
const QUEUE='gioCloudPendingV027';
let busy=false, autoTimer=null, applyingRemote=false, armedRevision=null, readOnly=true;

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
  armedRevision=null;clearTimeout(autoTimer);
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
  if(!payload||typeof payload!=='object'||!['klanten','projecten','uren'].every(k=>Array.isArray(payload[k])))
    throw new Error('Onvolledige cloudgegevens; niets vervangen.');
  if(!saveSnapshot('Vóór gecontroleerd ophalen uit cloud'))
    throw new Error('Lokale herstelkopie kon niet worden gemaakt; niets vervangen.');
  const before=JSON.parse(JSON.stringify(data));
  clearTimeout(autoTimer);
  applyingRemote=true;
  try{
    Object.keys(data).forEach(k=>delete data[k]);
    Object.assign(data,JSON.parse(JSON.stringify(payload)));
    ensure();
    if(typeof window.save==='function')window.save();
    if(typeof window.render==='function')window.render();
    return true;
  }catch(e){
    Object.keys(data).forEach(k=>delete data[k]);
    Object.assign(data,before);
    if(typeof window.save==='function')window.save();
    throw e;
  }finally{applyingRemote=false}
}
function state(text,kind=''){
  const e=$('gioCloudState');
  if(e){e.className='gioCloudState '+kind;e.textContent=text}
  if(typeof window.cloudStatusMsg==='function')window.cloudStatusMsg(text);
}
async function api(method,body,diagnostic=false){
  let session=null;
  try{if(typeof window.validCloudSession==='function')session=await window.validCloudSession()}catch(e){}
  if(!session?.access_token)return {res:{ok:false,status:401},json:{error:'Log eerst in bij Cloud Sync.'}};
  const opts={method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},cache:'no-store'};
  if(body)opts.body=JSON.stringify(body);
  const url=diagnostic?'/api/gio-sync-test':'/api/gio-sync?device_key='+encodeURIComponent(KEY);
  const res=await fetch(url,opts);
  let json={};try{json=await res.json()}catch(e){}
  return {res,json};
}
window.gioCloudReadCheck=async()=>{
  try{
    const {res,json}=await api('GET',null,true);
    if(res.ok)readOnly=json.readOnly!==false;
    return {ok:res.ok,hasMaster:!!json.hasMaster,readOnly:json.readOnly!==false,error:json.error||''};
  }catch(e){return {ok:false,hasMaster:false,readOnly:true,error:'Cloudcontrole tijdelijk niet beschikbaar.'}}
};
async function pull(silent=false){
  // Never replace local records in the background. First establish the base explicitly.
  if(silent||busy||!ensure())return false;
  busy=true;
  try{
    if(!navigator.onLine){state('Offline: lokale gegevens blijven beschikbaar.','warn');return false}
    const before=JSON.stringify(safePayload());
    const localUpdated=localStorage.getItem('gioPlannerLastUpdate');
    state('Cloudgegevens controleren…');
    const {res,json}=await api('GET');
    if(!res.ok){state(json.error||'Cloud ophalen mislukt.','warn');return false}
    readOnly=json.readOnly!==false;
    const row=json.row;
    if(!row){state('Cloud is leeg. Er is niets gewijzigd.','warn');return false}
    if(!row.updated_at||!row.payload)throw new Error('Ongeldige cloudversie.');
    if(before!==JSON.stringify(safePayload())||localUpdated!==localStorage.getItem('gioPlannerLastUpdate')){
      state('Lokale gegevens zijn tijdens het ophalen gewijzigd. Probeer opnieuw.','warn');return false;
    }
    const localCounts=counts();
    if(!confirm('Cloudversie van '+new Date(row.updated_at).toLocaleString('nl-NL')+' ophalen?\nDe huidige lokale versie ('+localCounts.klanten+' klanten, '+localCounts.uren+' urenregels) wordt eerst als herstelkopie bewaard.')){
      state('Ophalen geannuleerd. Lokale gegevens zijn behouden.','warn');return false;
    }
    armedRevision=null;
    replaceData(row.payload);
    setMeta({...meta(),protocol:2,lastRemote:row.updated_at,lastPull:new Date().toISOString(),lastAction:'pull'});
    setPending(false);
    armedRevision=row.updated_at;
    log('Cloudgegevens gecontroleerd opgehaald','ok');
    state(readOnly?'Cloudgegevens opgehaald. Testmodus: geen cloudschrijfacties.':'Cloudgegevens zijn opgehaald.','ok');
    refresh();return true;
  }catch(e){state('Cloudfout: '+e.message,'bad');return false}
  finally{busy=false}
}
async function push(force=false,silent=false){
  if(busy||!ensure())return false;
  if(force){state('Geforceerd overschrijven is uitgeschakeld.','warn');return false}
  if(readOnly){if(!silent)state('Testmodus: cloudgegevens zijn alleen-lezen. Lokaal blijft alles bewaard.','warn');return false}
  const m=meta();
  if(!armedRevision||m.protocol!==2||m.lastRemote!==armedRevision){
    if(!silent)state('Controleer eerst de cloudversie. Er is niets overschreven.','warn');
    return false;
  }
  if(!pending()){if(!silent)state('Geen lokale wijzigingen om te synchroniseren.','ok');return true}
  busy=true;
  try{
    if(!navigator.onLine){if(!silent)state('Offline: wijzigingen staan lokaal klaar.','warn');return false}
    const payload=safePayload(), before=JSON.stringify(payload);
    const localUpdated=localStorage.getItem('gioPlannerLastUpdate');
    if(!silent)state('Gegevens naar cloud sturen…');
    const {res,json}=await api('POST',{device_key:KEY,payload,base_updated_at:armedRevision,updated_by:device().name+' ('+device().id+')'});
    if(res.status===409){
      armedRevision=null;clearTimeout(autoTimer);setPending(true);
      state('Conflict: cloudversie gewijzigd. Maak een lokale back-up en vergelijk de versies. Niets overschreven.','warn');
      log('Syncconflict gedetecteerd','warn');return false;
    }
    if(!res.ok){
      if(json.readOnly)readOnly=true;
      state(json.error||'Cloud opslaan mislukt.','warn');setPending(true);return false;
    }
    const ts=json.row?.updated_at;
    if(!ts){armedRevision=null;setPending(true);state('Cloudversie niet bevestigd. Controleer eerst de cloud.','warn');return false}
    // A saving tab must not discard edits made while the network request was running.
    const changed=before!==JSON.stringify(safePayload())||localUpdated!==localStorage.getItem('gioPlannerLastUpdate');
    setMeta({...m,protocol:2,lastRemote:ts,lastPush:new Date().toISOString(),lastAction:'push'});
    armedRevision=ts;setPending(changed);
    if(changed){clearTimeout(autoTimer);autoTimer=setTimeout(()=>push(false,true),5000)}
    log('Lokale gegevens veilig naar cloud','ok');
    if(!silent)state(changed?'Nieuwe lokale wijzigingen staan nog klaar.':'Synchronisatie voltooid.','ok');
    refresh();return true;
  }catch(e){setPending(true);state('Cloudfout: '+e.message,'bad');return false}
  finally{busy=false}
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
      <button class="btn2" onclick="gioCloudOpenLogin()">🔐 Cloud-login</button>
    </div>
    <p><small>Log eerst in. Ophalen gebeurt alleen na jouw bevestiging en een lokale herstelkopie. In de testomgeving zijn cloudgegevens alleen-lezen.</small></p>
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
window.gioCloudPull=()=>pull(false);
window.gioCloudRestore=()=>restoreSnapshot();
window.gioCloudRenameDevice=()=>{const d=device();const n=prompt('Naam van dit apparaat:',d.name);if(n){d.name=String(n).trim().slice(0,60)||d.name;try{localStorage.setItem(DEVICE,JSON.stringify(d))}catch(e){}refresh();}};
window.gioCloudPush=()=>push(false,false);
window.gioCloudForcePush=()=>push(true,false);
window.gioCloudOpenLogin=()=>show('cloud',document.querySelector('nav button[onclick*="cloud"]'));
window.gioCloudSyncNow=()=>pending()&&armedRevision&&!readOnly?push(false,false):pull(false);
window.gioCloudInit=async()=>{
  ensure();refresh();
  if(!navigator.onLine){state('Offline: lokale modus actief.','warn');return}
  const result=await window.gioCloudReadCheck();
  if(!result.ok)state(result.error||'Cloudstatus niet beschikbaar.','warn');
  else state((result.hasMaster?'Cloudverbinding actief.':'Cloud is leeg.')+(result.readOnly?' Testmodus: alleen-lezen.':''),'ok');
  refresh();
}
function patchSave(){
  const old=window.save;
  if(typeof old!=='function'||old.__cloud026)return;
  window.save=function(){
    const result=old.apply(this,arguments);
    if(applyingRemote)return result;
    setPending(true);
    clearTimeout(autoTimer);
    if(armedRevision&&!readOnly)autoTimer=setTimeout(()=>{if(navigator.onLine)push(false,true)},5000);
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
  ensure();inject();patchSave();patchMenus();refresh();
  window.addEventListener('online',()=>{state('Internet terug. Lokale gegevens zijn behouden.','ok');if(pending()&&armedRevision&&!readOnly)setTimeout(()=>push(false,true),1000)});
  window.addEventListener('offline',()=>state('Offline: lokale modus actief. Wijzigingen blijven bewaard.','warn'));
  // No background pull: never replace data without the explicit backup/confirmation.
  document.title='GIO Business Planner PRO — MOBILE DEV 027';
  try{localStorage.setItem('gioMobileBuild','MOBILE DEV 027')}catch(e){}
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',()=>setTimeout(init,2200)):setTimeout(init,2200);
})();
