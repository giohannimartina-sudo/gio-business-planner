'use strict';
// Isolated test of the actual project details renderer and export. All records fictitious.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../public/planner.html'),'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
const pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4\n'+'FICTIEF\n'.repeat(10000)).toString('base64');
const photo='data:image/png;base64,AAECAwQ=';
const project='FICTIEF PROJECT';
const data={projecten:[{naam:project,status:'Open'}],uren:[{project,datum:'2026-12-29',uren:1,bedrag:35}],materiaal:[
 {project,datum:'2026-12-29',leverancier:'FICTIEF PRO LEVERANCIER',omschrijving:'Nieuwe PDF',bon:pdf,bonNaam:'nieuw.pdf',bedrag:12.34},
 {project,datum:'2026-12-29',lev:'FICTIEF',oms:'Oude PDF',bon:'FICTIEF-NR',pdf,pdfNaam:'oud.pdf',bedrag:2.34},
 {project,datum:'2026-07-14',lev:'FICTIEF',oms:'Ontbrekende bon',bon:'',bonNaam:'verloren.pdf',bedrag:5},
 {project,datum:'2026-12-29',lev:'FICTIEF',oms:'Foto',foto:photo,bedrag:0},
 {project,datum:'2026-12-29',lev:'FICTIEF',oms:'Ongeldig bestand',bon:'data:text/html;base64,PGgxPg==',bonNaam:'fout.html',bedrag:0},
 {project,datum:'2026-12-29',lev:'FICTIEF',oms:'Ongeldig base64',bon:'data:application/pdf;base64,***',bedrag:0},
 {project,datum:'2026-12-29',lev:'FICTIEF',oms:'Veilig bonnummer',bon:'<img onerror=alert(1)>',bedrag:0}
]};
const initial=JSON.stringify(data),box={innerHTML:''},downloads=[],alerts=[],revoked=[];
let blob;
const c={data,projectDetailsBox:box,projectDetailSelect:{value:project},document:{getElementById:()=>box,createElement:()=>({click(){downloads.push({name:this.download,href:this.href})}})},euro:n=>'€ '+Number(n||0).toFixed(2).replace('.',','),formatDateNL:s=>s,today:()=> '2026-12-31',downloadCSV:rows=>c.rows=rows,URL:{createObjectURL:b=>{blob=b;return 'blob:fictief'},revokeObjectURL:u=>revoked.push(u)},Blob,Uint8Array,atob,alert:m=>alerts.push(m),setTimeout:fn=>fn()};
vm.createContext(c);
vm.runInContext(slice('function projectTotals(', 'function setProjectStatus('),c);
vm.runInContext(slice('function gioEsc(', 'function gioHours('),c);
const start=src.includes('function gioProjectReceiptMime(')?'function gioProjectReceiptMime(':'function renderProjectDetails(';
vm.runInContext(slice(start,'let uitBonData='),c);
vm.runInContext(slice('function exportProjectCSV(', 'function exportCSV('),c);
c.renderProjectDetails();
assert.ok(!box.innerHTML.includes('data:application/pdf'),'project must not render raw base64');
assert.ok(box.innerHTML.includes('PDF downloaden'));
assert.ok(box.innerHTML.includes('Foto downloaden'));
assert.ok(box.innerHTML.includes('FICTIEF-NR'));
assert.ok(box.innerHTML.includes('FICTIEF PRO LEVERANCIER')&&box.innerHTML.includes('Nieuwe PDF'));
assert.ok(box.innerHTML.includes('Ontbreekt'));
assert.ok(box.innerHTML.includes('verloren.pdf'));
assert.ok(!box.innerHTML.includes('<img onerror='));
assert.ok(box.innerHTML.includes('&lt;img onerror='));
assert.ok(box.innerHTML.includes('€ 54,68'),'totals must remain unchanged');
assert.ok(box.innerHTML.length<15000,'project table must not embed binary data');
c.exportProjectCSV(project);
const exported=JSON.stringify(c.rows);
assert.ok(!exported.includes('data:'));
assert.ok(exported.includes('FICTIEF PRO LEVERANCIER')&&exported.includes('Nieuwe PDF'));
assert.ok(exported.includes('nieuw.pdf')&&exported.includes('FICTIEF-NR')&&exported.includes('oud.pdf')&&exported.includes('Ontbreekt: verloren.pdf'));
assert.ok(exported.includes('€ 54,68'));
(async()=>{
 assert.equal(c.gioDownloadProjectReceipt(0,'bon'),true);
 assert.equal(downloads.at(-1).name,'nieuw.pdf');
 assert.equal(blob.type,'application/pdf');
 assert.equal(Buffer.from(await blob.arrayBuffer()).toString('base64'),pdf.split(',')[1]);
 assert.equal(c.gioDownloadProjectReceipt(1,'pdf'),true);
 assert.equal(downloads.at(-1).name,'oud.pdf');
 assert.equal(c.gioDownloadProjectReceipt(3,'foto'),true);
 assert.equal(blob.type,'image/png');
 for(const [i,f] of [[2,'bon'],[4,'bon'],[5,'bon'],[0,'__proto__'],[NaN,'bon']])assert.equal(c.gioDownloadProjectReceipt(i,f),false);
 assert.equal(downloads.length,3);assert.equal(revoked.length,3);
 assert.equal(JSON.stringify(data),initial,'view/export/download must not change any record');
 console.log('PASS: compact project table, legacy receipt number, PDF/photo downloads with exact bytes, named missing receipt, invalid payload rejection, unchanged totals and CSV without base64.');
})().catch(err=>{console.error(err);process.exit(1)});
