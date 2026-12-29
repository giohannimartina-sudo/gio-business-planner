(function(){
'use strict';
const REQUIRED=['uren','klanten','facturen','offertes','planning','uitgaven','materiaal','projecten','vrijedagen','kmRegistraties','klantBetalingen'];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let pending=null,pendingMissing=0,reading=0,restoring=false;
function count(d){return Object.fromEntries(REQUIRED.map(k=>[k,d[k].length]))}
function valid(d){return !!d&&typeof d==='object'&&!Array.isArray(d)&&REQUIRED.every(k=>Object.prototype.hasOwnProperty.call(d,k)&&Array.isArray(d[k])&&d[k].every(x=>x&&typeof x==='object'&&!Array.isArray(x)))}
// Older local/complete backups wrap the same administration in a 'data'
// object. Validate the actual data, not the wrapper's claimed counts. Never
// choose silently between two administrations or a partial root and nested data.
function unpack(input){
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 if(valid(input)){
  if(own(input,'data')&&valid(input.data))throw new Error('Meer dan één administratie gevonden. Kies een eenduidige back-up.');
  return input;
 }
 if(input&&typeof input==='object'&&!Array.isArray(input)&&!REQUIRED.some(k=>own(input,k))&&own(input,'data')&&valid(input.data))return input.data;
 throw new Error('Geen volledige GIO-administratie: alle elf vereiste lijsten moeten aanwezig en geldig zijn. Een deelbestand of te oude back-up kan niet als MASTER worden teruggezet.');
}
function total(c){return Object.values(c).reduce((a,b)=>a+b,0)}
function summary(c){return REQUIRED.map(k=>`<div><b>${k}</b><span>${c[k]}</span></div>`).join('')}
function hasAttachment(v){return typeof v==='string'&&v.startsWith('data:')&&v.indexOf(',')>=0&&v.slice(v.indexOf(',')+1).trim().length>0}
function missing(d){let n=0;
 for(const k of ['projecten','materiaal','uitgaven'])for(const x of d[k])for(const [name,field] of [['pdfNaam','pdf'],['bonNaam','bon']])if(String(x[name]??'').trim()&&!hasAttachment(x[field]))n++;
 return n;
}
function ensure(){
 if($('gioSafeImport006'))return true;
 const stab=[...document.querySelectorAll('section,.page')].find(x=>/Stabiliteit.*Back-up/i.test(x.textContent||'')) || document.querySelector('main');
 if(!stab)return false;
 const box=document.createElement('div');box.id='gioSafeImport006';box.className='card';
 box.innerHTML=`<h2>🔐 Veilige MASTER-import</h2>
 <p>Controleer eerst een volledige JSON-back-up. Herstel vervangt de lokale administratie, niet de cloud.</p>
 <input id="gioMasterFile006" type="file" accept=".json,application/json" hidden>
 <button class="btn" onclick="gioSafeMasterOpenFile007()" >📂 MASTER-backup controleren</button>
 <button class="btn2" onclick="gioDownloadPreviousMaster007()">Vorige lokale versie downloaden</button>
 <div id="gioMasterCheck006" style="margin-top:12px"></div>`;
 stab.appendChild(box);
 $('gioMasterFile006').addEventListener('change',read);
 const st=document.createElement('style');st.textContent=`#gioMasterCheck006 .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:12px 0}#gioMasterCheck006 .grid div{background:#171c24;padding:9px;border-radius:8px;display:flex;justify-content:space-between}.gioSafeOk{padding:10px;border:1px solid #22c55e;border-radius:9px}.gioSafeWarn{padding:10px;border:1px solid #f4c400;border-radius:9px}`;document.head.appendChild(st);
 return true;
}
function clearPending(message){
 pending=null;pendingMissing=0;
 const box=$('gioMasterCheck006');if(box&&message){box.textContent=message;box.dataset.state='idle'}
}
function revealPreview(){
 $('gioSafeImport006')?.scrollIntoView?.({behavior:'smooth',block:'start'});
}
function prepare(input,name,show){
 const box=$('gioMasterCheck006');if(!box)return false;
 try{
  // Copy the chosen snapshot so a caller cannot change it after validation.
  const d=JSON.parse(JSON.stringify(unpack(input)));
  pending=d;pendingMissing=missing(d);const c=count(d);
  const warning=pendingMissing?`<div class="gioSafeWarn">⚠️ ONVOLLEDIG: ${pendingMissing} benoemde bijlage(n) zonder inhoud. Deze bestanden kunnen niet worden teruggezet. Alleen na afzonderlijke toestemming kan de administratie zonder deze bestanden worden hersteld.</div>`:'';
  box.innerHTML=`<div class="${pendingMissing?'gioSafeWarn':'gioSafeOk'}"><b>Back-up herkend: ${esc(name)}</b><br>${total(c)} records gevonden. Er is nog niets gewijzigd.</div>${warning}<div class="grid">${summary(c)}</div><button class="btn" onclick="gioSafeMasterRestore007()">✅ Nu correct herstellen in PRO</button> <button class="btn2" onclick="gioSafeMasterCancel007()">Annuleren</button><p><small>Alle huidige lokale gegevens worden vervangen. De vorige lokale versie wordt als herstelkopie in de browser bewaard. Automatische cloudsync wordt gepauzeerd tot een bewuste cloudcontrole.</small></p>`;
  box.dataset.state='ready';if(show)revealPreview();return true;
 }catch(err){
  pending=null;pendingMissing=0;box.innerHTML=`<div class="gioSafeWarn">⚠️ ${esc(name)}: ${esc(err.message)}</div>`;box.dataset.state='invalid';if(show)revealPreview();return false;
 }
}
async function read(e,show=false){
 const f=e?.target?.files?.[0];if(!f||restoring)return false;
 const seq=++reading,box=$('gioMasterCheck006');if(!box)return false;
 clearPending('Bestand wordt gecontroleerd…');box.dataset.state='reading';
 try{
  const d=JSON.parse(await f.text());if(seq!==reading)return false;
  return prepare(d,f.name,show);
 }catch(err){
  if(seq!==reading)return false;
  pending=null;pendingMissing=0;box.innerHTML=`<div class="gioSafeWarn">⚠️ ${esc(f.name)}: ${esc(err.message)}</div>`;box.dataset.state='invalid';if(show)revealPreview();return false;
 }
}
// All entry points share exactly one pending snapshot, validation and
// confirmation. Invalidate older asynchronous reads when selecting a new one.
window.gioSafeMasterOpenFile007=(id='gioMasterFile006')=>{
 if(restoring)return false;
 const input=$(id);
 if(!input||!$('gioMasterCheck006')){alert('De veilige MASTER-import wordt nog geladen. Probeer opnieuw.');return false}
 reading++;clearPending('Selecteer een JSON-back-up om te controleren.');input.value='';input.click();return true;
};
window.gioSafeMasterReadFile007=e=>read(e,true);
window.gioSafeMasterPreview007=(input,name)=>{
 if(restoring)return false;
 if(!$('gioMasterCheck006')){alert('De veilige MASTER-import wordt nog geladen. Probeer opnieuw.');return false}
 reading++;clearPending();return prepare(input,String(name||'Lokale back-up'),true);
};
window.gioSafeMasterCancel007=()=>{if(restoring)return;reading++;clearPending('Geannuleerd. Er is niets gewijzigd.')};
window.gioSafeMasterRestore007=async()=>{
 if(restoring)return;
 if(!pending)return alert('Controleer eerst een MASTER-backup.');
 if(pendingMissing&&!confirm('ONVOLLEDIG: '+pendingMissing+' benoemde bijlage(n) zonder inhoud. Weet je zeker dat je deze administratie zonder die bestanden wilt terugzetten?'))return;
 if(!confirm('Herstel de gecontroleerde MASTER-backup lokaal in deze PRO-app? Dit vervangt alle huidige lokale gegevens; de vorige versie wordt bewaard. Cloud wordt NIET overschreven.'))return;
 if(typeof window.gioRestoreLocalSnapshot!=='function')return alert('Herstel gestopt: veilige opslagfunctie ontbreekt. Herlaad de app eerst.');
 restoring=true;
 const box=$('gioMasterCheck006');
 const buttons=[...box.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
 try{
  await window.gioRestoreLocalSnapshot(pending);
  pending=null;pendingMissing=0;
  alert('MASTER-backup correct hersteld in de echte PRO-opslag. Cloud is NIET overschreven. De vorige lokale versie kan worden gedownload.');
  location.reload();
 }catch(e){alert('Herstel gestopt: '+e.message);buttons.forEach(b=>b.disabled=false);restoring=false}
};
window.gioDownloadPreviousMaster007=async()=>{
 try{
  if(restoring)return;
  if(!window.gioReadPreviousMasterRestore)throw new Error('Herlaad de app eerst.');
  const snap=await window.gioReadPreviousMasterRestore();
  if(!snap?.data)return alert('Er is nog geen eerdere MASTER-herstelkopie in deze browser.');
  const url=URL.createObjectURL(new Blob([JSON.stringify(snap.data)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='GIO_Master_Vorige_Lokale_Versie_'+String(snap.at).slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }catch(e){alert('Vorige herstelkopie downloaden mislukt: '+e.message)}
};
let n=0;(function boot(){if(ensure())return;if(++n<80)setTimeout(boot,250)})();
})();
