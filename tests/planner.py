"""Run after npm run build. Requires Python Playwright, Chromium and Node."""
from pathlib import Path
import json, os, subprocess, time, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

rows={}
class Mock(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,status,data):
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
    def do_GET(self):
        uid=self.headers['authorization'].split()[-1]
        if uid not in ('test1','test2'):return self.reply(401,{})
        if self.path=='/auth/v1/user':return self.reply(200,{'id':uid})
        assert self.path.startswith('/rest/v1/planner_data')
        q=parse_qs(urlparse(self.path).query)
        if self.command!='POST':assert q['user_id']==['eq.'+uid]
        if self.command=='GET':return self.reply(200,[rows[uid]] if uid in rows else [])
        body=json.loads(self.rfile.read(int(self.headers['content-length'])))
        assert body['user_id']==uid
        if self.command=='POST' and uid in rows:return self.reply(409,{})
        if self.command=='PATCH' and q['updated_at']!=['eq.'+rows[uid]['updated_at']]:return self.reply(200,[])
        rows[uid]=body
        self.reply(200,[body])
    do_POST=do_PATCH=do_GET

url='http://127.0.0.1:3112'
def test(browser):
    errors=[]
    def device(width):
        p=browser.new_page(viewport={'width':width,'height':844},service_workers='block')
        p.on('pageerror',lambda e:errors.append(e.stack))
        p.on('dialog',lambda d:d.accept())
        p.goto(url)
        f=p.frames[1]
        f.wait_for_function("typeof gioFinalLiveRun==='function'",timeout=20000)
        modules=f.evaluate("""async()=>{
          const keys=Object.keys(window).filter(k=>/^gio.*Init$/.test(k)&&typeof window[k]==='function');
          for(const k of keys)await window[k]();
          return keys;
        }""")
        print(width,len(modules),'initialisaties')
        assert len(modules)>=25 and not errors,errors
        f.evaluate("""()=>{cloudSession={access_token:'test1',user:{id:'test1'},email:'Test'};
          localStorage.setItem('gioCloudSession',JSON.stringify(cloudSession))}""")
        return p
    # De computer heeft een lokale kopie van negen klanten en één nieuwe klant.
    # De telefoon heeft de laatst bekende versie al opgehaald.
    desktop=device(1440)
    phone=device(390)
    pc=desktop.frames[1].evaluate
    mobile=phone.frames[1].evaluate
    seed=pc("""()=>{
      data.klanten=Array.from({length:9},(_,i)=>({naam:'Klant '+i,klantNr:'K2026-00'+(i+1)}));
      gioClientsInit();save();return JSON.parse(JSON.stringify(data))
    }""")
    seed.pop('syncLog',None)
    rows['test1']={'user_id':'test1','updated_at':'2026-12-11T20:09:57.260+00:00','data':seed}
    assert mobile('cloudPull()')
    assert pc("""()=>{
      klantNaam.value='Nieuwe klant';addKlant();return data.klanten.length
    }""")==10
    assert pc("""async()=>{
      const original=window.confirm;
      window.confirm=()=>false;
      try{return !await cloudPush()}finally{window.confirm=original}
    }""")
    assert rows['test1']['data']==seed
    assert pc("""async()=>{
      const k=data.klanten.at(-1), nr=k.klantNr, name=k.naam;
      k.klantNr=data.klanten[0].klantNr;
      const collision=await cloudPush();
      k.klantNr=nr;k.naam=data.klanten[0].naam;
      const duplicate=await cloudPush();
      k.naam=name;
      return !collision&&!duplicate
    }""")
    assert rows['test1']['data']==seed
    assert pc("cloudPush()"),pc("cloudStatus.innerText")
    uploaded=rows['test1']['data']
    assert len(uploaded['klanten'])==10 and uploaded['klanten'][-1]['naam']=='Nieuwe klant'
    assert {**uploaded,'klanten':uploaded['klanten'][:-1]}==seed
    phone.frames[1].wait_for_function("data.klanten.length===10",timeout=20000)
    assert mobile("document.getElementById('gioClientList').textContent.includes('Nieuwe klant')")
    assert pc("cloudPush()"),pc("cloudStatus.innerText")
    assert len(rows['test1']['data']['klanten'])==10
    print('9 naar 10 klanten, bevestiging, automatische ontvangst en herhaling OK')
    rows['test1']['data']['cloudOnly']=True
    rows['test1']['updated_at']='2026-12-12T20:09:57.260+00:00'
    assert pc("""()=>{
      data.klanten.push({klantNr:'K2026-011',naam:'Anders'});
      data.localOnly=true;save();return cloudPush()
    }""")
    assert rows['test1']['data']['cloudOnly'] and 'localOnly' not in rows['test1']['data']
    assert pc("data.localOnly && localStorage.getItem('gioCloudPendingV027')==='1'")
    assert not pc("cloudPush()")
    desktop.close()
    phone.close()
    rows.clear()
    # De extra stabiliteitscontrole wordt pas na enkele seconden geladen.
    # Ook zonder dat script moet de factuur zelf overbetaling voorkomen.
    early=browser.new_page(service_workers='block')
    early.on('dialog',lambda d:d.accept())
    early.route('**/gio-stability-live-ready-004.js*',lambda route:route.abort())
    early.goto(url)
    frame=early.frames[1]
    frame.wait_for_function("document.getElementById('gioPaymentAmount')!==null")
    assert frame.evaluate('''()=>{
      data.facturen=[{id:'early',regels:[{aantal:1,prijs:100,btw:21}],historie:[]}];
      gioOpenPayment('early');gioPaymentAmount.value=122;gioSavePayment();
      return data.klantBetalingen.length===0
    }'''), 'Te hoge factuurbetaling geaccepteerd bij vertraagd script'
    early.close()
    for width in [390,1440]:
        screen=device(width)
        checks=screen.frames[1].evaluate(Path(__file__).with_name('pro.js').read_text())
        print(width,checks)
        assert all(v is True for v in checks.values()),checks
        screen.reload()
        saved=screen.frames[1]
        saved.wait_for_function("document.getElementById('gioCloudState')!==null")
        assert saved.evaluate('[data.facturen.length,data.klantBetalingen.length,data.uren.length,data.voorraad.length]')==[1,2,1,1]
        saved.wait_for_function("document.querySelectorAll('.gioClockCosts').length===2")
        assert saved.evaluate(Path(__file__).with_name('clock-costs.js').read_text())
        print(width,'dagkosten, pauze, klant- en projecttarief OK')
        screen.close()
    a=device(390)
    b=device(1440)
    x=a.frames[1].evaluate
    y=b.frames[1].evaluate
    assert a.request.get(url+'/api/gio-sync').status==401
    assert a.request.get(url+'/GIO_Business_Planner_Backup_2026-06-26.json').status==404
    assert x("""()=>{
      data.klanten=[{naam:'A'}];data.projecten=[{naam:'P',klant:'A'},{naam:'Q',klant:'A'}];
      render();gioRitInit();ritVoertuig.value='Bus';ritBegin.value=100;ritKlant.value='A';ritProject.value='P';
      ritTarief.value='0.25';gioRitStart();ritBegin.value=130;gioRitStart();ritEind.value=90;gioRitStop();
      return data.activeRit.beginstand===100 && !data.ritten.length;
    }""")
    a.reload()
    a.frames[1].wait_for_function("document.getElementById('gioCloudState')!==null")
    x=a.frames[1].evaluate
    assert x("[ritBegin.value,ritTarief.value]")==['100','0.25']
    assert x("""()=>{
      const put=Storage.prototype.setItem;
      const previous=localStorage.getItem('gioTestBetaald');
      Storage.prototype.setItem=function(key,value){
        if(key==='gioTestBetaald')throw new DOMException('Vol','QuotaExceededError');
        return put.call(this,key,value);
      };
      try{
        ritEind.value=120;gioRitStop();
        return !!data.activeRit && data.ritten.length===0 && data.kmRegistraties.length===0
          && localStorage.getItem('gioTestBetaald')===previous && ritEind.value==='120';
      }finally{Storage.prototype.setItem=put}
    }""")
    print('Opslagfout teruggedraaid, actieve rit behouden')
    assert x("""()=>{
      ritEind.value=120;ritPriveOmweg.value=5;gioRitStop();gioRitStop();gioRitBewerk(data.ritten[0].id);
      return [data.ritten.length,ritBegin.value,ritEind.value,gioKmChargeTotal('P','A'),gioKmChargeTotal('Q','A')];
    }""")==[1,'100','120',3.75,0]
    assert x("()=>{ritSoort.value='Privé';gioRitCorrectie();return data.kmRegistraties.length}")==0
    values=x("""()=>{
      gioRitBewerk(data.ritten[0].id);ritSoort.value='Zakelijk';ritTarief.value=0.2;gioRitCorrectie();
      manKlant.value='A';manProject.value='P';manKm.value=10;manTarief.value=0.2;gioRitHandmatig();
      const rec={project:'P',klant:'A',datum:today()};
      data.gioClientTrips=[{...rec,bedrag:99}];
      data.uren=[{...rec,uren:2,bedrag:100}];
      data.materiaal=[{...rec,bedrag:20},{...rec,bedrag:50,doorberekenen:false}];
      data.uitgaven=[{...rec,bedrag:10,doorberekenen:true},{...rec,bedrag:8,doorberekenen:false}];
      gioPayInit();gioPayProject.value='P';gioPayAmount.value=15;gioPaySave();gioPaySelect();
      gioInvShowUitgaven.checked=true;gioInvBtwPct.value=21;gioRenderInvoice();fpSpec.click();
      offProject.value='P';gioOfferAddSuggestedLines();
      const t=gioInvoiceTotals('P');
      return [t.km,t.total,t.open,financeTotals('P').open,gioPayAmount.value,gioOfferDraftLines.at(-1).tarief,
        fpBody.innerText.replace(/\\s/g,'').includes('Ritvergoeding€5,00'),gioInvoicePrintable.innerHTML.includes('KM-vergoeding')];
    }""")
    print('Financieel',values)
    assert values==[5,163.35,148.35,120,'120.00',5,True,True]
    assert x("""()=>{
      gioSaveInvoiceRecord();gioInvoicesInit();gioOfferFillClients();offKlant.value='A';gioOfferSave();gioOffersInit();
      return data.facturen.at(-1).open===148.35&&data.offertes.length===1;
    }""")
    assert x('gioCloudPush()')
    assert y('cloudPull()')
    assert y("gioInvoiceTotals('P').km")==5
    assert y("()=>{gioPayInit();gioPayProject.value='P';gioPayAmount.value=121;gioPaySave();return data.klantBetalingen.length}") == 1
    assert x("async()=>{data.test=1;save();return cloudPush()}")
    assert not y("async()=>{data.test=2;save();return gioCloudPush()}")
    assert y('data.test')==2 and rows['test1']['data']['test']==1
    assert y('gioCloudPull()') and y('data.test')==1
    assert y("localStorage.getItem('gioCloudPendingV027')")==None
    assert a.request.get(url+'/api/gio-sync',headers={'Authorization':'Bearer test2'}).json()['row'] is None
    assert a.request.post(url+'/api/gio-sync',headers={'Authorization':'Bearer test1'},data={'base_updated_at':None,'payload':rows['test1']['data']}).status==409
    assert x('()=>{gioRitVerwijder(data.ritten[0].id);return gioKmChargeTotal("P","A")}')==3
    a.context.set_offline(True)
    assert not x("async()=>{data.test=3;save();return gioCloudSyncNow()}")
    assert x("localStorage.getItem('gioCloudPendingV027')")=='1'
    a.context.set_offline(False)
    a.frames[1].wait_for_function("!localStorage.getItem('gioCloudPendingV027')",timeout=12000)
    assert rows['test1']['data']['test']==3
    assert y('gioCloudPull()') and y('data.test')==3
    assert x("""async()=>{
      const original=window.fetch;
      window.fetch=async (url,opts)=>{
        if(opts?.method==='POST'){data.test=5;save()}
        return original(url,opts);
      };
      data.test=4;save();
      try{return await gioCloudPush()}finally{window.fetch=original}
    }""")
    assert rows['test1']['data']['test']==4 and x("localStorage.getItem('gioCloudPendingV027')")=='1'
    assert x("gioCloudSyncNow()") and rows['test1']['data']['test']==5
    assert x("""async()=>{
      const original=window.fetch;
      window.fetch=async (url,opts)=>{
        if(opts?.method==='GET'){data.test=6;save()}
        return original(url,opts);
      };
      try{return !await gioCloudPull()&&data.test===6}finally{window.fetch=original}
    }""")
    assert x("""async()=>{
      const base_updated_at=(await (await gioCloudRequest()).json()).row.updated_at;
      const write=()=>gioCloudRequest('POST',{payload:data,base_updated_at});
      return (await Promise.all([write(),write()])).map(r=>r.status).sort()
    }""")==[200,409]
    print('Offline, tussentijdse wijzigingen en gelijktijdige opslag OK')
    assert not errors,errors
    print('OK')
server=HTTPServer(('127.0.0.1',0),Mock)
threading.Thread(target=server.serve_forever,daemon=True).start()
proc=subprocess.Popen(['node_modules/.bin/next','start','-H','127.0.0.1','-p','3112'],env={**os.environ,'NEXT_PUBLIC_SUPABASE_URL':'http://127.0.0.1:'+str(server.server_port),'NEXT_PUBLIC_SUPABASE_ANON_KEY':'mock'})
try:
    for _ in range(50):
        if proc.poll() is not None:raise RuntimeError('Next start failed')
        try:urlopen(url);break
        except OSError:time.sleep(.2)
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
        test(browser)
        browser.close()
finally:
    proc.terminate();proc.wait();server.shutdown()
