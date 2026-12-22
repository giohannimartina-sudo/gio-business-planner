/* Shared extended quote editor. The original offer.regels remains the single price source. */
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function category(l){if(['werk','materiaal','reis'].includes(l?.categorie))return l.categorie;const d=String(l?.omschrijving||'').toLowerCase(),u=String(l?.eenheid||'').toLowerCase();return d.includes('km')||u==='km'||d.includes('reiskosten')||d.includes('rijkosten')?'reis':d.includes('materiaal')?'materiaal':'werk'}
function notes(context,client){return client?(context.werkboek||[]).filter(n=>n.id!=null&&n.klant===client&&(n.type||n.soort||'Notitie')==='Notitie'):[]}
function linkNote(context,offer,previous){
 const extended=offer.uitgewerkt,client=offer.klant;
 // A previously linked note is reused only for the same customer. Never repurpose a customer's note.
 const existing=previous?.klant===client&&previous?.notitieId?notes(context,client).find(n=>String(n.id)===String(previous.notitieId)):null;
 if(!extended?.actief)return existing?String(existing.id):'';
 if(!client)return '';
 const ref=offer.nummer||offer.nr||'',now=new Date().toISOString();
 const title='Offerte '+ref+' — '+(offer.project||client);
 const list=(offer.regels||[]).filter(l=>l.omschrijving).map(l=>String(l.omschrijving)+' — '+(l.aantal??'')+' '+(l.eenheid||'')).join('\n');
 const paragraph=['Offerte '+ref,offer.inleiding??offer.omschrijving,extended.werkzaamheden&&'Werkzaamheden:\n'+extended.werkzaamheden,extended.materialen&&'Materialen:\n'+extended.materialen,list&&'Offerteregels:\n'+list].filter(Boolean).join('\n\n');
 if(existing){
  // Refresh generated text only while it has not been manually edited. Keep manually written notes intact.
  if(existing.offerteSyncTekst===existing.tekst&&existing.offerteSyncTitel===existing.titel){Object.assign(existing,{titel:title,tekst:paragraph,offerteSyncTekst:paragraph,offerteSyncTitel:title,project:offer.project||'',gewijzigd:now});}
  return String(existing.id);
 }
 if(!Array.isArray(context.werkboek))context.werkboek=[];
 const id='offertenotitie-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
 context.werkboek.unshift({id,type:'Notitie',soort:'Notitie',prioriteit:'Normaal',titel:title,tekst:paragraph,offerteSyncTekst:paragraph,offerteSyncTitel:title,klant:client,project:offer.project||'',bijlagen:[],klaar:false,aangemaakt:now,gewijzigd:now});return id;
}
function attach(root,opt){
 // The root lives beside the original simple form. No persisted data is changed until the user saves.
 let state={actief:false,werkzaamheden:'',materialen:'',notitieId:''},active='werk';
 root.innerHTML=`<label class="gioExtToggle"><input type="checkbox" data-ext="enabled"> Uitgebreide offerte</label>
 <div data-ext="panel" hidden><div class="gioExtTabs" role="tablist"><button type="button" class="btn2" data-ext="workTab" role="tab">Werkzaamheden</button><button type="button" class="btn2" data-ext="matTab" role="tab">Materialen</button></div><div data-ext="work"><label>Uitgebreide omschrijving werkzaamheden</label><textarea rows="5" data-ext="workText" placeholder="Voorbereiding, uitvoering en afwerking..."></textarea></div><div data-ext="mat" hidden><label>Uitgebreide omschrijving materialen</label><textarea rows="5" data-ext="matText" placeholder="Type materiaal, specificaties, bijzonderheden..."></textarea></div><div data-ext="rows"></div><button type="button" class="btn2" data-ext="add">+ Regel toevoegen</button><p class="gioExtHelp">Deze regels zijn de bestaande offerteregels; bedragen tellen één keer mee.</p><label>Klantnotitie (intern)</label><p class="gioExtHelp" data-ext="note"></p></div>`;
 const q=k=>root.querySelector('[data-ext="'+k+'"]');
 const priceKey=opt.priceKey||'prijs';
 function noteOptions(){const existing=notes(opt.context(),opt.client()).find(n=>String(n.id)===state.notitieId);q('note').textContent=existing?'Gekoppeld: '+(existing.titel||'Klantnotitie')+'. De notitie blijft intern.':(opt.client()?'Bij opslaan wordt automatisch een notitie bij deze klant gemaakt.':'Kies een klant om automatisch een notitie te koppelen.');}
 function renderRows(){const list=opt.lines(),isMaterial=active==='materiaal';q('rows').innerHTML=list.map((l,i)=>({l,i})).filter(({l})=>(category(l)==='materiaal')===isMaterial).map(({l,i})=>`<div class="gioExtRow" data-row="${i}"><label>Omschrijving<textarea rows="2" data-field="omschrijving">${esc(l.omschrijving)}</textarea></label><div class="gioExtFields"><label>Aantal<input type="number" step="any" min="0" data-field="aantal" value="${esc(l.aantal??1)}"></label><label>Eenheid<input data-field="eenheid" value="${esc(l.eenheid??'')}" placeholder="m², uur, stuk"></label><label>Tarief excl. btw<input type="number" step="0.01" data-field="price" value="${esc(l.prijs??l.tarief??0)}"></label><label>Btw (%)<select data-field="btw">${[...new Set([0,9,21,Number(l.btw)||0])].map(r=>`<option value="${r}"${r===Number(l.btw||0)?' selected':''}>${r}%</option>`).join('')}</select></label><label>Soort<select data-field="categorie"><option value="werk"${category(l)==='werk'?' selected':''}>Werk</option><option value="materiaal"${category(l)==='materiaal'?' selected':''}>Materiaal</option><option value="reis"${category(l)==='reis'?' selected':''}>Reis</option></select></label></div><button type="button" class="del" data-remove="${i}" aria-label="Regel verwijderen">Verwijderen</button></div>`).join('')||'<p class="gioExtHelp">Nog geen regels in dit onderdeel.</p>';}
 function display(){q('enabled').checked=state.actief;q('panel').hidden=!state.actief;opt.simple.hidden=state.actief;q('work').hidden=active!=='werk';q('mat').hidden=active!=='materiaal';q('workTab').setAttribute('aria-selected',String(active==='werk'));q('matTab').setAttribute('aria-selected',String(active==='materiaal'));q('workTab').classList.toggle('active',active==='werk');q('matTab').classList.toggle('active',active==='materiaal');if(state.actief){noteOptions();renderRows();}}
 function change(){opt.changed()}
 q('enabled').addEventListener('change',()=>{state.actief=q('enabled').checked;display();change()});
 q('workTab').addEventListener('click',()=>{active='werk';display()});q('matTab').addEventListener('click',()=>{active='materiaal';display()});
 q('workText').addEventListener('input',()=>{state.werkzaamheden=q('workText').value;change()});q('matText').addEventListener('input',()=>{state.materialen=q('matText').value;change()});
 q('add').addEventListener('click',()=>{const l={omschrijving:'',aantal:1,eenheid:active==='materiaal'?'stuk':'uur',btw:21,categorie:active==='materiaal'?'materiaal':'werk'};l[priceKey]=0;opt.lines().push(l);renderRows();change()});
 q('rows').addEventListener('input',e=>{const f=e.target.dataset.field,row=e.target.closest('[data-row]');if(!row||!f)return;const l=opt.lines()[Number(row.dataset.row)];if(!l)return;let v=e.target.value;if(f==='price'){l[priceKey]=Number(v)||0;if(priceKey==='tarief')delete l.prijs;else delete l.tarief}else if(f==='aantal'||f==='btw'){l[f]=Number(v)||0}else l[f]=v;change();if(f==='categorie')renderRows()});
 q('rows').addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(!b)return;if(!confirm('Deze offerteregel verwijderen?'))return;opt.lines().splice(Number(b.dataset.remove),1);renderRows();change()});
 return {get(){return {actief:state.actief,werkzaamheden:state.werkzaamheden,materialen:state.materialen}},set(o={}){state={actief:o.uitgewerkt?.actief===true,werkzaamheden:String(o.uitgewerkt?.werkzaamheden||''),materialen:String(o.uitgewerkt?.materialen||''),notitieId:String(o.notitieId||'')};active='werk';q('workText').value=state.werkzaamheden;q('matText').value=state.materialen;display()},clientChanged(){if(state.actief)noteOptions()},refresh(){display()}};
}
window.gioExtendedOffer={category,notes,linkNote,attach};
})();
