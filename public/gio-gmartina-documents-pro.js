(function(){
'use strict';
const $=id=>document.getElementById(id);
function css(){if($('gioGMStyle'))return;const s=document.createElement('style');s.id='gioGMStyle';s.textContent='.gioGMExtra{margin-top:10px;padding-top:8px;border-top:1px solid #444}';document.head.appendChild(s)}
function extraFields(){const f=$('gioOfferForm');if(!f||$('gioOfferLocation'))return;const t=$('gioOfferTitle');if(!t)return;const b=document.createElement('div');b.className='row gioGMExtra';b.innerHTML='<div><label>Werklocatie</label><input id="gioOfferLocation"></div><div><label>Werkduur indicatie</label><input id="gioOfferDuration" placeholder="bijv. circa 2 werkdagen"></div>';t.parentNode.insertBefore(b,t)}
function patch(){css();extraFields();const n=window.gioNewOffer;if(typeof n==='function')window.gioNewOffer=function(){n();setTimeout(extraFields,0)};const e=window.gioEditOffer;if(typeof e==='function')window.gioEditOffer=function(id){e(id);setTimeout(()=>{extraFields();const o=(data.offertes||[]).find(x=>String(x.id)===String(id))||{};if($('gioOfferLocation'))$('gioOfferLocation').value=o.werklocatie||'';if($('gioOfferDuration'))$('gioOfferDuration').value=o.werkduur||''},0)};const s=window.gioSaveOffer;if(typeof s==='function')window.gioSaveOffer=function(){const num=$('gioOfferNumber')?.value;s();const o=(data.offertes||[]).find(x=>x.nummer===num);if(o){o.werklocatie=$('gioOfferLocation')?.value.trim()||'';o.werkduur=$('gioOfferDuration')?.value.trim()||'';save?.()}};try{localStorage.setItem('gioDocumentStyle','G MARTINA A4 FINAL 004')}catch(e){}}
let tries=0;(function boot(){if(typeof window.gioPrintOffer==='function'&&typeof window.gioPrintInvoice==='function'){patch();return}if(++tries<40)setTimeout(boot,250)})();
})();

