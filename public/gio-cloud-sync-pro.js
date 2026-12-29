
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='gio-master';
const META='gioCloudSyncMetaV027';
const DEVICE='gioCloudDeviceV027';
const SNAPSHOT='gioCloudLocalSnapshotV027';
const QUEUE='gioCloudPendingV027';
const AUTO_SNAPSHOT='gioCloudAutoSnapshotV030';
const PROTOCOL=3;
let busy=false, autoTimer=null, applyingRemote=false, armedRevision=null, armedToken=null, readOnly=true, cloudChecked=false, generation=0, resumeTask=null;

function ensure(){
  if(!window.data)return false;
  if(!Array.isArray(data.syncLog))data.syncLog=[];
  return true;
}
function meta(){
  try{return JSON.parse(localStorage.getItem(META)||'{}')}catch(e){return{}}
}
function disarm(){
  armedRevision=null;armedToken=null;generation++;clearTimeout(autoTimer);
}
function setMeta(v){
  // A journal token identifies our exact persisted state; a different tab must
  // not reuse its in-memory revision after another tab changes that journal.
  const next={...v,protocol:PROTOCOL,token:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)};
  try{
    localStorage.setItem(META,JSON.stringify(next));
    armedRevision=next.blocked?null:next.lastRemote;
    armedToken=next.blocked?null:next.token;
    return true;
  }catch(e){disarm();return false}
}
function trusted(){
  const m=meta();
  return armedRevision&&armedToken&&m.protocol===PROTOCOL&&!m.blocked&&m.lastRemote===armedRevision&&m.token===armedToken?m:null;
}
function blockSync(message){
  const m=trusted();
  if(m)setMeta({...m,blocked:true,dirty:true});
  disarm();setPending(true);
  if(message)state(message,'warn');
}
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function localText(){return canonical(safePayload())}
async function fingerprint(text){
  if(!globalThis.crypto?.subtle||typeof TextEncoder!=='function')throw new Error('Controle van lokale opslag niet beschikbaar.');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
function sameLocal(before,updated){return before===localText()&&updated===localStorage.getItem('gioPlannerLastUpdate')}
function editingForm(){
  const el=document.activeElement;
  return !!el&&(el.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(el.tagName));
}
function restorePreviewActive(){return window.gioSafeMasterPreviewActive007?.()===true}
function schedulePush(delay=5000){
  clearTimeout(autoTimer);
  if(!restorePreviewActive()&&trusted()&&!readOnly&&navigator.onLine)autoTimer=setTimeout(()=>push(false,true),delay);
}
async function recordDirty(){
  const m=trusted();
  setPending(true);
  clearTimeout(autoTimer);
  if(!m){disarm();return false}
  const seq=++generation,text=localText(),updated=localStorage.getItem('gioPlannerLastUpdate');
  // Persist the dirty flag synchronously: a crash mid-fingerprint must never
  // make the next session mistake this device for a clean, synchronized copy.
  if(!setMeta({...m,dirty:true,localHash:null}))return false;
  const token=armedToken;
  try{
    const hash=await fingerprint(text);
    if(seq!==generation||!trusted()||armedToken!==token)return false;
    if(!sameLocal(text,updated)){blockSync('Lokale gegevens gewijzigd buiten de synchronisatie. Controleer eerst je back-up.');return false}
    const current=trusted();
    const dirty=hash!==current.syncedHash;
    if(!setMeta({...current,dirty,localHash:hash}))return false;
    setPending(dirty);
    if(dirty)schedulePush();
    refresh();return true;
  }catch(e){if(seq===generation&&armedToken===token)blockSync(e.message);return false}
}
async function resumeJournal(){
  if(window.gioLocalStorageWait&&!await window.gioLocalStorageWait()||window.gioLocalStorageCanSync&&!window.gioLocalStorageCanSync())return false;
  if(trusted())return true;
  if(armedRevision){disarm();return false}
  if(resumeTask)return resumeTask;
  resumeTask=(async()=>{
    const m=meta();
    // Old V027/V2 metadata, incomplete writes, restores and confirmed conflicts
    // are not trusted. An explicit pull is required before automatic sync.
    if(m.protocol!==PROTOCOL||m.blocked||!m.lastRemote||!m.token||!m.localHash||typeof m.dirty!=='boolean')return false;
    const text=localText(),updated=localStorage.getItem('gioPlannerLastUpdate');
    try{
      const hash=await fingerprint(text);
      if(meta().token!==m.token||!sameLocal(text,updated)||hash!==m.localHash){
        setPending(true);state('Lokale versie na herstart wijkt af. Er wordt niets automatisch overschreven.','warn');return false
      }
      // A stale queue flag may not be cleared if the journal says clean.
      if(!m.dirty&&pending()){state('Openstaande lokale wijzigingen. Controleer eerst de cloudversie.','warn');return false}
      armedRevision=m.lastRemote;armedToken=m.token;
      setPending(m.dirty);return true;
    }catch(e){state(e.message,'warn');return false}
  })();
  try{return await resumeTask}finally{resumeTask=null}
}
function device(){
  let d={};try{d=JSON.parse(localStorage.getItem(DEVICE)||'{}')}catch(e){}
  if(!d.id){d={id:'dev-'+Math.random().toString(36).slice(2,10),name:/Mobi|Android|iPhone/i.test(navigator.userAgent)?'Master mobiel':'Master desktop',createdAt:new Date().toISOString()};try{localStorage.setItem(DEVICE,JSON.stringify(d))}catch(e){}}
  return d;
}
function saveSnapshot(reason='Voor cloud-wijziging',automatic=false){
  try{localStorage.setItem(automatic?AUTO_SNAPSHOT:SNAPSHOT,JSON.stringify({at:new Date().toISOString(),reason,data:JSON.parse(JSON.stringify(data))}));return true}catch(e){return false}
}
function restoreSnapshot(){
  if(!window.gioCloudCanRestoreLocal()){state('Wacht tot de cloudsynchronisatie klaar is.','warn');return false}
  if(typeof window.gioSafeMasterSources007!=='function'){state('Veilige MASTER-import wordt nog geladen. Probeer opnieuw.','warn');return false}
  return window.gioSafeMasterSources007([
    {key:SNAPSHOT,name:'Lokale herstelkopie vóór cloudwijziging'},
    {key:AUTO_SNAPSHOT,name:'Automatische lokale cloud-herstelkopie'}
  ],'Lokale cloud-herstelkopieën');
}
function pending(){
  try{return localStorage.getItem(QUEUE)==='1'||(meta().protocol===PROTOCOL&&meta().dirty===true)}catch(e){return true}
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
function replaceData(payload,automatic=false){
  if(!payload||typeof payload!=='object'||!['klanten','projecten','uren'].every(k=>Array.isArray(payload[k])))
    throw new Error('Onvolledige cloudgegevens; niets vervangen.');
  if(!saveSnapshot('Vóór gecontroleerd ophalen uit cloud',automatic))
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
    if(res.ok){readOnly=json.readOnly!==false;cloudChecked=true}else{cloudChecked=false;readOnly=true}
    return {ok:res.ok,hasMaster:!!json.hasMaster,readOnly:json.readOnly!==false,error:json.error||''};
  }catch(e){return {ok:false,hasMaster:false,readOnly:true,error:'Cloudcontrole tijdelijk niet beschikbaar.'}}
};
async function pull(silent=false){
  if(window.gioLocalStorageWait&&!await window.gioLocalStorageWait()||window.gioLocalStorageCanSync&&!window.gioLocalStorageCanSync()){if(!silent)state('Controleer eerst de lokale browseropslag.','warn');return false}
  if(busy||restorePreviewActive()||!ensure())return false;
  const m=trusted();
  if(silent&&(!m||m.dirty||pending()||!m.localHash||editingForm()))return false;
  busy=true;
  try{
    if(!navigator.onLine){if(!silent)state('Offline: lokale gegevens blijven beschikbaar.','warn');return false}
    const before=localText(),localUpdated=localStorage.getItem('gioPlannerLastUpdate');
    if(silent){
      const hash=await fingerprint(before);
      if(!trusted()||trusted().token!==m.token||pending()||editingForm()||!sameLocal(before,localUpdated))return false;
      if(hash!==m.localHash){blockSync('Lokale gegevens wijken af. Automatisch ophalen is gepauzeerd.');return false}
    }else state('Cloudgegevens controleren…');
    const {res,json}=await api('GET');
    if(restorePreviewActive())return false;
    if(!res.ok){cloudChecked=false;state(json.error||'Cloud ophalen mislukt.','warn');return false}
    readOnly=json.readOnly!==false;cloudChecked=true;
    const row=json.row;
    if(!row){if(!silent)state('Cloud is leeg. Er is niets gewijzigd.','warn');return false}
    if(!row.updated_at||!row.payload)throw new Error('Ongeldige cloudversie.');
    if(!sameLocal(before,localUpdated)){
      state('Lokale gegevens zijn tijdens het ophalen gewijzigd. Probeer opnieuw.','warn');return false;
    }
    if(silent){
      if(!trusted()||trusted().token!==m.token||pending()||editingForm())return false;
      if(row.updated_at===m.lastRemote)return true;
      if(Date.parse(row.updated_at)<Date.parse(m.lastRemote)){
        blockSync('Cloudversie lijkt ouder. Automatisch ophalen is gepauzeerd.');return false;
      }
    }else{
      const localCounts=counts();
      if(!confirm('Cloudversie van '+new Date(row.updated_at).toLocaleString('nl-NL')+' ophalen?\nDe huidige lokale versie ('+localCounts.klanten+' klanten, '+localCounts.uren+' urenregels) wordt eerst als herstelkopie bewaard.')){
        state('Ophalen geannuleerd. Lokale gegevens zijn behouden.','warn');return false;
      }
    }
    disarm();
    // Store an in-progress marker before replacing local data. If the browser
    // stops mid-operation it cannot resume automatically from an old journal.
    const transition={...meta(),blocked:true,dirty:true,localHash:null};
    if(!setMeta(transition))throw new Error('Synchronisatiecontrole kon niet worden opgeslagen; niets vervangen.');
    if(window.gioLocalStorageCanSync&&!window.gioLocalStorageCanSync())throw new Error('Lokale browseropslag is tijdens ophalen gewijzigd.');
    replaceData(row.payload,silent);
    if(window.gioLocalStorageWait&&!await window.gioLocalStorageWait())throw new Error('Volledige lokale opslag niet bevestigd; sync blijft gepauzeerd.');
    const after=localText(),updated=localStorage.getItem('gioPlannerLastUpdate'),token=meta().token;
    const hash=await fingerprint(after);
    if(meta().token!==token||!sameLocal(after,updated)){
      setPending(true);state('Lokale wijzigingen tijdens ophalen. Automatische sync gepauzeerd.','warn');return false;
    }
    if(!setMeta({...meta(),blocked:false,dirty:false,localHash:hash,syncedHash:hash,lastRemote:row.updated_at,lastPull:new Date().toISOString(),lastAction:'pull'}))return false;
    setPending(false);
    log(silent?'Cloudgegevens automatisch opgehaald':'Cloudgegevens gecontroleerd opgehaald','ok');
    state(readOnly?'Cloudgegevens opgehaald. Testmodus: geen cloudschrijfacties.':'Cloudgegevens zijn opgehaald.','ok');
    refresh();return true;
  }catch(e){state('Cloudfout: '+e.message,'bad');return false}
  finally{busy=false}
}
async function push(force=false,silent=false){
  if(window.gioLocalStorageWait&&!await window.gioLocalStorageWait()||window.gioLocalStorageCanSync&&!window.gioLocalStorageCanSync()){if(!silent)state('Controleer eerst de lokale browseropslag.','warn');return false}
  if(busy||restorePreviewActive()||!ensure())return false;
  if(force){state('Geforceerd overschrijven is uitgeschakeld.','warn');return false}
  if(readOnly){if(!silent)state('Testmodus: cloudgegevens zijn alleen-lezen. Lokaal blijft alles bewaard.','warn');return false}
  const m=trusted();
  if(!m||!m.localHash){
    if(!silent)state('Controleer eerst de cloudversie. Er is niets overschreven.','warn');
    return false;
  }
  if(!pending()){if(!silent)state('Geen lokale wijzigingen om te synchroniseren.','ok');return true}
  if(!m.dirty){blockSync('Onbevestigde lokale wijzigingen. Automatische sync gepauzeerd.');return false}
  busy=true;
  try{
    if(!navigator.onLine){if(!silent)state('Offline: wijzigingen staan lokaal klaar.','warn');return false}
    const payload=safePayload(),before=canonical(payload),localUpdated=localStorage.getItem('gioPlannerLastUpdate');
    const hash=await fingerprint(before);
    if(!trusted()||trusted().token!==m.token||!sameLocal(before,localUpdated))return false;
    if(hash!==m.localHash){blockSync('Lokale opslag wijkt af. Niets naar cloud gestuurd.');return false}
    if(window.gioLocalStorageCanSync&&!window.gioLocalStorageCanSync())return false;
    if(restorePreviewActive())return false;
    if(!silent)state('Gegevens naar cloud sturen…');
    const {res,json}=await api('POST',{device_key:KEY,payload,base_updated_at:m.lastRemote,updated_by:device().name+' ('+device().id+')'});
    if(res.status===409){
      blockSync(json.protectedInvoices?'Factuurbeveiliging: historische of definitieve factuurgegevens wijken af. Lokale gegevens zijn behouden. Maak een back-up en vergelijk de versies. Niets overschreven.':'Conflict: cloudversie gewijzigd. Maak een lokale back-up en vergelijk de versies. Niets overschreven.');
      log('Syncconflict gedetecteerd','warn');return false;
    }
    if(!res.ok){
      if(json.readOnly)readOnly=true;
      if(res.status===401||res.status===403)cloudChecked=false;
      state(json.error||'Cloud opslaan mislukt.','warn');setPending(true);return false;
    }
    const ts=json.row?.updated_at;
    if(!ts){blockSync('Cloudversie niet bevestigd. Controleer eerst de cloud.');return false}
    // An edit in this tab during POST remains queued against the new revision.
    // If another tab changed the journal, do not claim or overwrite its state.
    if(!trusted()||trusted().lastRemote!==m.lastRemote){disarm();setPending(true);state('Andere sessie wijzigde de lokale syncstatus. Controleer eerst de cloud.','warn');return false}
    const changed=!sameLocal(before,localUpdated);
    if(changed&&trusted().token===m.token){
      blockSync('Lokale gegevens zijn buiten de sync gewijzigd tijdens opslaan. Controleer eerst je back-up.');return false;
    }
    generation++;
    const next={...trusted(),blocked:false,dirty:changed,localHash:changed?null:hash,syncedHash:hash,lastRemote:ts,lastPush:new Date().toISOString(),lastAction:'push'};
    if(!setMeta(next))return false;
    setPending(changed);
    if(changed)await recordDirty();
    log('Lokale gegevens veilig naar cloud','ok');
    state(changed?'Nieuwe lokale wijzigingen staan nog klaar.':'Synchronisatie voltooid.','ok');
    refresh();return true;
  }catch(e){setPending(true);state('Cloudfout: '+e.message,'bad');return false}
  finally{busy=false}
}
async function syncTick(){
  if(busy||restorePreviewActive()||!navigator.onLine||!ensure())return false;
  if(!trusted()&&!await resumeJournal())return false;
  if(!cloudChecked){const check=await window.gioCloudReadCheck();if(!check.ok)return false}
  if(pending())return readOnly?false:push(false,true);
  return pull(true);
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
    <p><small>Log eerst in en haal één keer de cloudversie op. Daarna synchroniseren gelijke versies automatisch. Bij een conflict blijven lokale wijzigingen bewaard. In de testomgeving zijn cloudgegevens alleen-lezen.</small></p>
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
window.gioCloudCanRestoreLocal=()=>!busy&&!applyingRemote&&!resumeTask;
window.gioCloudPull=()=>pull(false);
window.gioCloudRestore=()=>restoreSnapshot();
window.gioCloudRenameDevice=()=>{const d=device();const n=prompt('Naam van dit apparaat:',d.name);if(n){d.name=String(n).trim().slice(0,60)||d.name;try{localStorage.setItem(DEVICE,JSON.stringify(d))}catch(e){}refresh();}};
window.gioCloudPush=()=>push(false,false);
window.gioCloudForcePush=()=>push(true,false);
window.gioCloudOpenLogin=()=>show('cloud',document.querySelector('nav button[onclick*="cloud"]'));
window.gioCloudSyncNow=async()=>{
  if(restorePreviewActive()){state('Sluit eerst de lokale herstelcontrole.','warn');return false}
  if(pending()){
    if(!trusted())await resumeJournal();
    if(!trusted()){state('Lokale wijzigingen staan klaar. Maak een back-up en controleer de cloudversie; niets vervangen.','warn');return false}
    if(!cloudChecked)await window.gioCloudReadCheck();
    return push(false,false);
  }
  return pull(false);
};
window.gioCloudInit=async()=>{
  ensure();refresh();
  if(!navigator.onLine){state('Offline: lokale modus actief.','warn');return}
  const result=await window.gioCloudReadCheck();
  if(!result.ok)state(result.error||'Cloudstatus niet beschikbaar.','warn');
  else if(meta().blocked&&pending())state('Synchronisatie gepauzeerd: conflict of onderbroken herstel. Lokale gegevens zijn behouden. Vergelijk eerst de versies.','warn');
  else if(pending()&&!trusted())state('Lokale wijzigingen zijn nog niet bevestigd. Controleer eerst de cloudversie.','warn');
  else state((result.hasMaster?'Cloudverbinding actief.':'Cloud is leeg.')+(result.readOnly?' Testmodus: alleen-lezen.':''),'ok');
  refresh();
}
function patchSave(){
  const old=window.save;
  if(typeof old!=='function'||old.__cloud026)return;
  window.save=function(){
    const result=old.apply(this,arguments);
    if(applyingRemote||result===false)return result;
    // Never auto-send after an untracked or incomplete local restore.
    void recordDirty();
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
  // Only a verified, locally persisted V3 journal may resume without a manual pull.
  void resumeJournal().then(ok=>{if(ok)void syncTick()});
  window.addEventListener('online',()=>{state('Internet terug. Lokale gegevens zijn behouden.','ok');cloudChecked=false;setTimeout(()=>syncTick(),1000)});
  window.addEventListener('offline',()=>{cloudChecked=false;state('Offline: lokale modus actief. Wijzigingen blijven bewaard.','warn')});
  window.addEventListener('focus',()=>{void syncTick()});
  window.addEventListener('storage',e=>{if(e.key===META&&armedToken&&meta().token!==armedToken){disarm();state('Andere sessie heeft de cloudstatus gewijzigd. Controleer de cloudversie.','warn')}});
  if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void syncTick()});
  setInterval(()=>{void syncTick()},30000);
  document.title='GIO Business Planner PRO — MOBILE DEV 027';
  try{localStorage.setItem('gioMobileBuild','MOBILE DEV 027')}catch(e){}
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',()=>setTimeout(init,2200)):setTimeout(init,2200);
})();
