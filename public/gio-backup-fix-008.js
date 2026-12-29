(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LEGACY_BACKUPS='gioAutoBackupsV016',EXPORT_HISTORY='gioBackupExportHistoryV008';
const KEYS=['uren','klanten','facturen','offertes','planning','uitgaven','materiaal','projecten','vrijedagen','kmRegistraties','klantBetalingen'];
// The localStorage cache is deliberately compact and omits large data URIs.
// A complete export must start with the actual application object, never that cache.
function getData(){const d=window.data;if(!d||!['klanten','projecten','uren'].every(k=>Array.isArray(d[k])))return null;return JSON.parse(JSON.stringify(d))}
// Legacy records use pdfNaam/pdf; the PRO receipt forms use bonNaam/bon.
// A legacy receipt number in bon is not an attachment. Only named files count,
// and their payload must be embedded (not merely a filename or receipt number).
const ATTACHMENTS=[['pdfNaam','pdf'],['bonNaam','bon']];
function hasAttachment(value){
 if(typeof value!=='string'||!value.startsWith('data:'))return false;
 const comma=value.indexOf(',');return comma>=0&&value.slice(comma+1).trim().length>0;
}
function missing(d){let n=0;
 for(const k of ['projecten','materiaal','uitgaven']){
  if(!Array.isArray(d?.[k]))continue;
  for(const x of d[k])if(x)for(const [name,field] of ATTACHMENTS){
   if(String(x[name]??'').trim()&&!hasAttachment(x[field]))n++;
  }
 }
 return n;
}
// Only supplement a deliberately compacted large data URI. Every other field,
// array position and non-empty document must exactly match the active snapshot.
// Reject an older/different IndexedDB administration rather than merging it.
function matchingFull(current,stored){let recovered=0;
 function match(a,b){
  if(a===b)return true;
  if(a===''&&typeof b==='string'&&b.startsWith('data:')&&b.length>50000){recovered++;return true;}
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const ak=Object.keys(a),bk=Object.keys(b);if(ak.length!==bk.length)return false;
  return ak.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&match(a[k],b[k]));
 }
 return !!stored&&match(current,stored)&&recovered>0?recovered:0;
}
function invalidLists(d){return KEYS.filter(k=>!Object.prototype.hasOwnProperty.call(d,k)||!Array.isArray(d[k])||d[k].some(x=>!x||typeof x!=='object'||Array.isArray(x)))}
function counts(d){const c={};KEYS.forEach(k=>c[k]=Array.isArray(d&&d[k])?d[k].length:0);return c}
function total(c){return Object.values(c).reduce((a,b)=>a+b,0)}
function stamp(){const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`}
function download(obj,name){const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function isExportRow(x){
 return !!x&&typeof x==='object'&&!Array.isArray(x)&&!Object.prototype.hasOwnProperty.call(x,'data')&&typeof x.at==='string'&&Number.isFinite(Date.parse(x.at))&&typeof x.file==='string'&&x.file.length>0&&Number.isInteger(x.records)&&x.records>=0;
}
function historyRows(key){
 const raw=localStorage.getItem(key),list=raw===null?[]:JSON.parse(raw);
 if(!Array.isArray(list))throw new Error('Ongeldige exporthistorie.');
 return list;
}
function history(){
 const rows=[];let unreadable=false;
 for(const key of [EXPORT_HISTORY,LEGACY_BACKUPS]){
  try{rows.push(...historyRows(key).filter(isExportRow))}catch(e){unreadable=true}
 }
 const seen=new Set(),h=rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).filter(x=>{
  const id=JSON.stringify([x.at,x.file]);if(seen.has(id))return false;seen.add(id);return true;
 });
 return {h,unreadable};
}
function addHistory(row){
 // Only new download metadata is written here. Large automatic backup
 // payloads and legacy export rows stay untouched in the original key.
 const previous=historyRows(EXPORT_HISTORY);
 const known=previous.filter(isExportRow),other=previous.filter(x=>!isExportRow(x));
 localStorage.setItem(EXPORT_HISTORY,JSON.stringify([row,...known].slice(0,20).concat(other)));
}
function renderHistory(){
 const el=$('gioBackupHistory008');if(!el)return;
 const {h,unreadable}=history();
 el.innerHTML=(h.length?h.map(x=>`<div class="gioBRow"><b>${new Date(x.at).toLocaleString('nl-NL')}</b><span>${x.records} records${x.complete===false?' · ONVOLLEDIG':x.complete===true?'':' · status onbekend'}</span><small>${esc(x.file)}</small></div>`).join(''):'Nog geen downloads geregistreerd.')+(unreadable?'<div class="gioSafeWarn">⚠️ Een oude historie is niet leesbaar. De opgeslagen gegevens zijn niet overschreven.</div>':'');
}
let backingUp=false;
async function backup(master,notify=false){
 if(backingUp)return;backingUp=true;
 try{
  const storageUnconfirmed=typeof window.gioLocalStorageWait==='function'&&!await window.gioLocalStorageWait();
  let d=getData(),c=counts(d),n=total(c);if(!d||!n){alert('Back-up gestopt: geen geladen administratie gevonden. Open de juiste PRO-administratie.');return;}
  const initial=JSON.stringify(d),absent=missing(d);
  if(absent&&typeof window.gioLoadIndexedDB==='function'){
   let stored=null;try{stored=await window.gioLoadIndexedDB()}catch(e){}
   const fresh=getData();if(!fresh||JSON.stringify(fresh)!==initial){alert('Back-up gestopt: gegevens zijn tijdens controle gewijzigd. Probeer opnieuw.');return;}
   const recovered=matchingFull(d,stored);
   if(recovered&&missing(stored)<absent){
    const found=absent-missing(stored);
    if(!confirm(`${found} ontbrekende bijlage(n) gevonden in een exact passende lokale opslagversie. Alleen opnemen in dit exportbestand? De werkadministratie en cloud blijven ongewijzigd.`))return;
    d=JSON.parse(JSON.stringify(stored));c=counts(d);n=total(c);
   }
  }
  const left=missing(d),invalid=invalidLists(d),complete=left===0&&!storageUnconfirmed&&!invalid.length;
  if(!complete&&!confirm(`Let op: ${left} bijlage(n) hebben een bestandsnaam maar geen inhoud.${storageUnconfirmed?' De volledige browseropslag is niet bevestigd.':''}${invalid.length?' Ongeldige of ontbrekende lijsten: '+invalid.join(', ')+'.':''} Toch een ONVOLLEDIGE reservekopie downloaden? De bestaande administratie blijft ongewijzigd.`))return;
  const file=`GIO_Business_Planner_PRO_${master?'MASTER_':''}${complete?'':'ONVOLLEDIG_'}Backup_${stamp()}.json`;
  download(d,file);const entry={at:new Date().toISOString(),records:n,file,counts:c,master:!!master,complete,missingAttachments:left,storageUnconfirmed,invalidLists:invalid};
  let historyRecorded=true;try{addHistory(entry);if(master&&complete)localStorage.setItem('gioLastMasterExport',new Date().toISOString());renderHistory();}catch(e){historyRecorded=false;alert('Export gestart, maar exporthistorie kon niet worden opgeslagen. Controleer het downloadbestand.');}
  const st=$('gioBackupStatus008'),message=complete?`✅ ${master?'MASTER-export':'Back-up'} gemaakt: ${n} records · ${file}`:`⚠️ Onvolledige reservekopie gemaakt: ${left} ontbrekende bijlage(n)${storageUnconfirmed?' · opslag niet bevestigd':''} ${invalid.length?' · ongeldige lijsten: '+invalid.join(', '):''} · ${file}`;
  if(st)st.textContent=message;if(notify)alert(message);return {complete,file,records:n,historyRecorded};
 }catch(e){alert('Back-up gestopt: '+e.message)}finally{backingUp=false}
}
window.gioSafeBackupExport008=master=>backup(master===true,true);
function check(){const d=getData(),c=counts(d),n=total(c),el=$('gioBackupStatus008');if(!n){el.textContent='⚠️ Geen administratie gevonden.';return}const left=missing(d),invalid=invalidLists(d);el.innerHTML=`${invalid.length?'⚠️ Ontbrekende of ongeldige lijsten: '+invalid.join(', ')+' · ':''}${left?'⚠️ '+left+' bijlage(n) zonder inhoud · ':invalid.length?'':'✅ '}Gegevens gevonden: <b>${n} records</b><br>`+KEYS.map(k=>`${k}: ${c[k]}`).join(' · ')}
function patch(){const section=[...document.querySelectorAll('section,.page')].find(x=>/Stabiliteit.*Back-up PRO/i.test(x.textContent||''));if(!section)return false;const buttons=[...section.querySelectorAll('button')],b=buttons.find(x=>/Back-up nu/i.test(x.textContent)),exp=buttons.find(x=>/Complete export/i.test(x.textContent)),chk=buttons.find(x=>/Gegevens controleren/i.test(x.textContent));if(!b||!exp||!chk)return false;b.onclick=()=>backup(false);exp.onclick=()=>backup(true);chk.onclick=check;if(!$('gioBackupStatus008')){const top=b.closest('.card')||b.parentElement,s=document.createElement('div');s.id='gioBackupStatus008';s.className='gioBStatus';s.textContent='Back-up PRO 008 actief.';top.appendChild(s)}const auto=[...section.querySelectorAll('h2')].find(h=>/Automatische back-ups/i.test(h.textContent));if(auto&&!$('gioBackupHistory008')){const h=document.createElement('h3');h.textContent='Gedownloade back-ups';h.style.margin='20px 0 8px';auto.parentElement.appendChild(h);const d=document.createElement('div');d.id='gioBackupHistory008';auto.parentElement.appendChild(d)}if(!$('gioBackupStyle008')){const st=document.createElement('style');st.id='gioBackupStyle008';st.textContent='.gioBStatus{margin-top:12px;padding:10px;border:1px solid #22c55e;border-radius:9px}.gioBRow{display:grid;grid-template-columns:220px 120px 1fr;gap:12px;padding:9px 0;border-bottom:1px solid #333}.gioBRow small{overflow-wrap:anywhere}@media(max-width:700px){.gioBRow{grid-template-columns:1fr}}';document.head.appendChild(st)}renderHistory();return true}
let n=0;(function boot(){if(patch())return;if(++n<80)setTimeout(boot,250)})();
})();
