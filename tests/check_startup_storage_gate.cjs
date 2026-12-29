'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(process.env.GIO_STARTUP_SCRIPT||path.join(__dirname,'../public/gio-v21-rc-testperiode.js'),'utf8');
function fixture(projects,planning=[],canSync=true){
 let resolve,ready=false,saves=0,init,observers=0,mutatedBeforeReady=false;
 const gate=new Promise(r=>resolve=r);
 const data={projecten:structuredClone(projects),planning:structuredClone(planning)};
 const warnings=[];
 const c={data,currentUser:'FICTIEF-CI',document:{readyState:'loading',getElementById:id=>id==='analyse'?{}:null,addEventListener:(name,fn)=>{if(name==='DOMContentLoaded')init=fn},body:{}},
  save(){saves++;if(!ready)mutatedBeforeReady=true;return true},
  gioLocalStorageWait:()=>gate,gioLocalStorageCanSync:()=>canSync,
  setTimeout:()=>0,clearTimeout(){},MutationObserver:class{observe(){observers++}},
  addProject(){},del(){},console:{warn:message=>warnings.push(message),error:message=>warnings.push(message)},Date,Math,JSON,Object,Array,Set};
 c.window=c;vm.createContext(c);vm.runInContext(source,c);
 assert.equal(typeof init,'function');
 return {data,warnings,get saves(){return saves},get observers(){return observers},get mutatedBeforeReady(){return mutatedBeforeReady},invoke:()=>init(),release:ok=>{ready=ok;resolve(ok)}};
}
async function run(){
 const project={naam:'FICTIEF PROJECT',klant:'FICTIEF KLANT',start:'2026-12-29',status:'In uitvoering'};
 let f=fixture([project]),pending=f.invoke();
 assert.equal(f.saves,0,'startup must not save before asynchronous IndexedDB verification');
 assert.deepEqual(f.data.projecten,[project],'no migration of project metadata while attachments are being restored');
 assert.equal(f.data.planning.length,0,'no new range before verification');
 f.release(true);await pending;
 assert.equal(f.saves,1,'verified migration is saved exactly once');
 assert.equal(f.mutatedBeforeReady,false);
 assert.equal(f.data.projecten[0].eind,'2026-12-29');assert.match(f.data.projecten[0].kleur,/^#/);
 assert.equal(f.data.planning.length,1);assert.equal(f.data.planning[0].autoRange,true);
 assert.equal(f.observers,1);
 // No-op startup must not write a new snapshot or trigger sync.
 const verified=structuredClone(f.data);
 f=fixture(verified.projecten,verified.planning);pending=f.invoke();f.release(true);await pending;
 assert.equal(f.saves,0,'already migrated data must not be re-saved');
 assert.deepEqual(f.data,verified);assert.equal(f.observers,1);
 // Blocked or rejected storage remains entirely untouched.
 f=fixture([project]);pending=f.invoke();f.release(false);await pending;
 assert.equal(f.saves,0);assert.deepEqual(f.data.projecten,[project]);assert.deepEqual(f.data.planning,[]);
 // Legacy attachment restoration is not permission to auto-save or start sync.
 f=fixture([project],[],false);pending=f.invoke();f.release(true);await pending;
 assert.equal(f.saves,0);assert.deepEqual(f.data.projecten,[project]);assert.deepEqual(f.data.planning,[]);
 assert.equal(f.observers,1,'read-only layout remains available after legacy recovery');
 console.log('PASS: startup waits for full storage, never migrates before verification, writes once only for a real migration, no unconditional re-save, blocked/legacy recovery preserved.');
}
run().catch(e=>{console.error(e);process.exit(1)});
