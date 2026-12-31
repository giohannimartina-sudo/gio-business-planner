'use strict';
// Fictitious data only, actual view scripts. No storage, network or database writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');
const NativeDate=Date;class Clock extends Date{constructor(...a){super(...(a.length?a:['2026-12-31T12:00:00']))}static now(){return new NativeDate('2026-12-31T12:00:00').getTime()}}
const buttons=['prev','today','next'].map(gv=>({dataset:{gv}}));
const el={};const field=id=>el[id]??={value:'',innerHTML:'',textContent:'',style:{},querySelectorAll:()=>id==='gioDashboardAgenda'?buttons:[]};
const roots=['planning','projecten','uren','uitgaven','materiaal','offertes','facturen','klantBetalingen','medewerkers','medewerkerUren','ritten','voorraad','gereedschap','klanten'];
const data=Object.fromEntries(roots.map(k=>[k,[]]));data.dashboardSettings={period:'maand',maandDoel:1000};
data.facturen=[
 {factuurnummer:'FICTIEF-OUD-POS',project:'FICTIEF PROJECT',datum:'2026-12-30',totaal:300,open:90,status:'Verzonden'},
 {factuurnummer:'FICTIEF-OUD-NEG',project:'FICTIEF PROJECT',datum:'2026-12-30',totaal:100,open:-20,status:'Betaald'},
 {id:'FICTIEF-PRO',nummer:'FICTIEF-NIEUW',klant:'FICTIEF KLANT',datum:'2026-12-31',regels:[{aantal:1,prijs:100,btw:21}],status:'Verzonden'}
];
data.klantBetalingen=[{bedrag:300,project:'FICTIEF PROJECT'},{factuurId:'FICTIEF-PRO',bedrag:21},{factuurId:'ANDERE',bedrag:800}];
data.planning=[
 {id:'M',datum:'2026-12-30',startdatum:'2026-12-30',einddatum:'2027-01-02',klant:'FICTIEF KLANT',project:'FICTIEF MEERDAAGS',starttijd:'08:15',status:'Gepland'},
 {id:'L',datum:'2026-12-31',tijd:'11:00',klant:'FICTIEF KLANT',project:'FICTIEF LEGACY',status:'Gereed'},
 {id:'V',datum:'2026-12-27',tijd:'10:00',project:'FICTIEF VORIGE',status:'Gepland'}
];
const original=JSON.stringify(data);let saves=0;const navCalls=[];
const c={data,Date:Clock,Intl,Math,Number,String,Object,Array,JSON,Map,Set,document:{readyState:'complete',getElementById:field,querySelectorAll:()=>[],querySelector:()=>null},setTimeout(){},setInterval(){},localStorage:{setItem(){/* UI build label only */}},save(){saves++},show(id,btn){navCalls.push([id,btn]);return 'navigation-result'}};
c.window=c;vm.createContext(c);
vm.runInContext(src('gio-invoices-pro.js'),c);
vm.runInContext(src('gio-dashboard-pro.js'),c);
c.gioRenderDashboardPro();
const kpi=field('gioDashKpis').innerHTML;
assert.match(kpi,/521,00/,'dashboard must show stored legacy gross totals plus current PRO invoice');
assert.match(kpi,/170,00/,'open balance must include historic signed balances and only explicitly linked PRO payments');
assert.match(field('gioDashOpen').innerHTML,/FICTIEF-OUD-POS/);
assert.match(field('gioDashOpen').innerHTML,/FICTIEF-OUD-NEG/);
assert.match(field('gioDashOpen').innerHTML,/-[^\d]*20,00/);
assert.match(field('gioDashPlanning').innerHTML,/FICTIEF MEERDAAGS/,'today view must include work in progress from the previous day');
assert.match(field('gioDashPlanning').innerHTML,/08:15/);
assert.match(field('gioDashPlanning').innerHTML,/FICTIEF LEGACY/);
assert.doesNotMatch(field('gioDashPlanning').innerHTML,/FICTIEF VORIGE/);
field('gioAgendaMode').value='week';
vm.runInContext(src('gio-agenda-vertical-pro.js'),c);
let cal=field('gioDashboardAgenda');
assert.equal((cal.innerHTML.match(/class="gvWeekDate"/g)||[]).length,7);
assert.equal((cal.innerHTML.match(/FICTIEF MEERDAAGS/g)||[]).length,4);
assert.match(cal.innerHTML,/FICTIEF LEGACY/);
assert.doesNotMatch(cal.innerHTML,/FICTIEF VORIGE/);
buttons[0].onclick();assert.match(cal.innerHTML,/FICTIEF VORIGE/);
buttons[2].onclick();assert.match(cal.innerHTML,/FICTIEF LEGACY/);
buttons[1].onclick();assert.match(cal.innerHTML,/FICTIEF LEGACY/);
field('gioAgendaMode').value='maand';field('gioAgendaMode').onchange();
assert.equal((cal.innerHTML.match(/class="gvDate"/g)||[]).length,31);
assert.equal((cal.innerHTML.match(/class="gvMobileWeekday"/g)||[]).length,31);
assert.equal((cal.innerHTML.match(/FICTIEF MEERDAAGS/g)||[]).length,2);
assert.match(cal.innerHTML,/data-date="2026-12-31"/);
buttons[2].onclick();assert.match(cal.innerHTML,/data-date="2027-01-01"/);assert.equal((cal.innerHTML.match(/FICTIEF MEERDAAGS/g)||[]).length,2);
buttons[2].onclick();assert.equal((cal.innerHTML.match(/class="gvDate"/g)||[]).length,28);
// Simulate data already loaded (e.g. a navigation after local input or a restored snapshot).
field('gioAgendaMode').value='week';field('gioAgendaMode').onchange();
const injected={id:'NAV-REFRESH',datum:'2026-12-31',project:'FICTIEF NIEUW NA WEERGAVE',status:'Gepland'};
data.planning.push(injected);
assert.doesNotMatch(cal.innerHTML,/FICTIEF NIEUW NA WEERGAVE/);
assert.equal(c.show('dashboard','fake-button'),'navigation-result');
assert.deepEqual(navCalls,[['dashboard','fake-button']]);
assert.match(cal.innerHTML,/FICTIEF NIEUW NA WEERGAVE/,'opening the dashboard refreshes its agenda from current data');
data.planning.pop(); // only revert the fictitious test insertion, not something done by the app
// The original standalone page renderer must never draw seven legacy cards when Maand is selected.
const planner=src('planner.html');
const legacyEntry=planner.split('\n').find(line=>line.startsWith('function renderGioDashboardAgenda()'));
assert.ok(legacyEntry,'standalone agenda entry point present');
const startupBox={innerHTML:'',textContent:'',querySelectorAll:()=>[]};
const startup={Date:Clock,data,gioEsc:s=>String(s),document:{getElementById:id=>id==='gioDashboardAgenda'?startupBox:{value:'maand'}}};startup.window=startup;
vm.createContext(startup);vm.runInContext(legacyEntry,startup);startup.renderGioDashboardAgenda();
assert.doesNotMatch(startupBox.innerHTML,/gioAgendaDay/,'standalone Maand must not fall back to seven white week cards');
assert.match(planner,/<link[^>]+id="gio-agenda-vertical-pro-css"[^>]+href="\/gio-agenda-vertical-pro\.css\?v=\d+"/,'stylesheet belongs to the standalone HTML');
assert.match(planner,/<script[^>]+id="gio-agenda-vertical-pro-js"[^>]+src="\/gio-agenda-vertical-pro\.js\?v=\d+"/,'approved calendar must load in standalone HTML');
// Exercise the real v2.1 RC init and its scheduled DOM decoration; its independent
// legacy range renderer must not replace the month/calendar after a delayed callback.
const fakeAgenda={innerHTML:'<table class="gvTable"><tbody><tr><td>GOEDGEKEURDE MAAND</td></tr></tbody></table>'};
const scheduled=[];let observer,rcSaves=0,rcRefreshes=0;
const rc={Date:Clock,data:{planning:[],projecten:[]},gioEsc:x=>String(x),today:()=>"2026-12-31",document:{readyState:'complete',body:{},getElementById:id=>id==='gioDashboardAgenda'?fakeAgenda:id==='analyse'?{classList:{contains:()=>false}}:null,querySelectorAll:()=>[]},setTimeout(fn){scheduled.push(fn);return scheduled.length},clearTimeout(){},MutationObserver:class{constructor(fn){observer=fn}observe(){}},gioLocalStorageCanSync:()=>false,save(){rcSaves++},gioApprovedAgendaRender(){rcRefreshes++;return true}};
rc.window=rc;vm.createContext(rc);vm.runInContext(src('gio-v21-rc-testperiode.js'),rc);
assert.ok(scheduled.length&&observer,'actual RC init registered timer and observer');
const beforeRC=fakeAgenda.innerHTML;scheduled.splice(0).forEach(fn=>fn());
assert.equal(fakeAgenda.innerHTML,beforeRC,'RC delayed decorator must not overwrite approved month calendar');
observer([]);scheduled.splice(0).forEach(fn=>fn());
assert.equal(fakeAgenda.innerHTML,beforeRC,'later DOM mutations must not overwrite approved month calendar');
assert.equal(rcRefreshes,1,'RC calls the approved renderer only once after its normal init, not on DOM mutations');
// An approved asset that is still loading (or failed) must not resurrect the legacy cards.
delete rc.gioApprovedAgendaRender;const getRCElement=rc.document.getElementById;rc.document.getElementById=id=>id==='gio-agenda-vertical-pro-js'?{}:getRCElement(id);
observer([]);scheduled.splice(0).forEach(fn=>fn());assert.equal(fakeAgenda.innerHTML,beforeRC,'while approved asset loads the legacy writer remains disabled');
assert.equal(rcSaves,0,'calendar decoration must not save data');
const css=src('gio-agenda-vertical-pro.css').split('@media(max-width:800px)')[1];assert.ok(css,'mobile styles must exist');
assert.match(css,/\.gvWeekList\s*\{[^}]*min-width:\s*0/i,'mobile week calendar fits width');
assert.match(css,/\.gvTable\s*\{[^}]*min-width:\s*0/i,'mobile month calendar fits width');
assert.match(css,/\.gvMobileWeekday\s*\{[^}]*display:block/i,'mobile month retains day name when column headers collapse');
assert.equal(JSON.stringify(data),original,'viewing dashboard/calendar must not change any fictitious accounting or planning record');
assert.equal(saves,0);
console.log('PASS dashboard historical and PRO invoice balances, signed legacy open values, multi-day today planning, chronological dates, calendar navigation, mobile responsive styles, immutable records.');
