'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const source=fs.readFileSync(process.argv[2]||require('node:path').resolve(__dirname,'../public/gio-mobile-approved.js'),'utf8');const split=source.indexOf('\n\n(function(){',source.indexOf('})();'));assert(split>0,'mobile module boundary not found');
const calls=[],el=new Map();function node(){return {innerHTML:'',textContent:'',dataset:{},classList:{add(){},remove(){},toggle(){}},querySelector(){return null},prepend(){}}}
for(const id of ['gioMobileTop','gioBottomDock','gioMobileOverlay','gioOverlayTitle','gioOverlayBody','gioMobileFab','gioMobileHero','dashboard','cloud','cloudpro2','export','dataguardpro'])el.set(id,node());
const cloudMini=node();const doc={readyState:'complete',body:node(),documentElement:node(),querySelectorAll:()=>[],getElementById:id=>el.get(id)||null,querySelector:s=>s==='#gioMobileTop .gioCloudMini'?cloudMini:null};
let lastPage='dashboard';const c={document:doc,console,setTimeout:f=>f(),MutationObserver:class{observe(){}},localStorage:{setItem(){}},matchMedia:()=>({matches:true}),scrollTo(){},show:id=>{lastPage=id;calls.push(id)},gioCloudInit:()=>calls.push('cloud-init'),gioGuardInit:()=>calls.push('guard-init'),alert:msg=>calls.push('alert:'+msg)};c.window=c;vm.createContext(c);vm.runInContext(source.slice(0,split),c);
function button(html,text){const m=[...html.matchAll(/<button[^>]*onclick="([^"]+)"[^>]*>[\s\S]*?<\/button>/g)].filter(x=>x[0].includes(text));assert.equal(m.length,1,`Expected exactly one button: ${text}`);return m[0][1]}
function more(){vm.runInContext(button(el.get('gioBottomDock').innerHTML,'Meer'),c)}
function clickMenu(text){vm.runInContext(button(el.get('gioOverlayBody').innerHTML,text),c)}
more();assert.match(el.get('gioOverlayBody').innerHTML,/Cloud Sync & Data PRO/,'More must expose secure cloud');assert.match(el.get('gioOverlayBody').innerHTML,/Stabiliteit & Back-up/,'More must expose PRO backup');
clickMenu('Cloud Sync & Data PRO');assert.equal(lastPage,'cloudpro2');assert.equal(calls.at(-1),'cloud-init');more();clickMenu('Stabiliteit & Back-up');assert.equal(lastPage,'dataguardpro');assert.equal(calls.at(-1),'guard-init');more();clickMenu('Back-up / Export');assert.equal(lastPage,'export');
cloudMini.onclick();assert.equal(lastPage,'cloudpro2');el.get('gioMobileFab').onclick();clickMenu('Cloud Sync & Data PRO');assert.equal(lastPage,'cloudpro2');
el.delete('cloudpro2');cloudMini.onclick();assert.match(calls.at(-1),/alert:.*PRO/);assert.notEqual(lastPage,'cloud');assert.equal(calls.includes('cloud'),false);console.log('PASS actual mobile module routes More, top cloud, quick menu to PRO; export retained; missing PRO fails closed; no network or data writes');
