"""Local integration test: python tests/check_factuur.py (server on localhost:8765)."""
import re
from pathlib import Path
from playwright.sync_api import sync_playwright
import fitz
base='http://127.0.0.1:8765'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page()
 page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base) else route.abort())
 page.goto(base+'/planner.html',wait_until='domcontentloaded')
 page.wait_for_function('window.gioInvoiceTemplate && typeof gioRenderInvoice==="function"')
 page.evaluate("""() => {window.data={planning:[],uren:[{project:'Huis verbouwen – Gouda',klant:'Voorbeeldklant',uren:40,bedrag:1400}],materiaal:[{project:'Huis verbouwen – Gouda',bedrag:650}],klantBetalingen:[{project:'Huis verbouwen – Gouda',factuurId:'f',bedrag:1000}],kmRegistraties:[{project:'Huis verbouwen – Gouda',klant:'Voorbeeldklant',km:300,tarief:.5,bedrag:150},{project:'Ander project',klant:'Voorbeeldklant',bedrag:999}],projecten:[{naam:'Huis verbouwen – Gouda',klant:'Voorbeeldklant'}],klanten:[{naam:'Voorbeeldklant'}],uitgaven:[],facturen:[{id:'f',nummer:'F2026-008',klant:'Voorbeeldklant',project:'Huis verbouwen – Gouda',datum:'2026-12-12',vervaldatum:'2026-12-26',status:'Concept',regels:[{omschrijving:'Arbeidsuren',aantal:40,eenheid:'uur',prijs:35,btw:21},{omschrijving:'Materialen',aantal:1,prijs:650,btw:21},{omschrijving:'Ritvergoeding',aantal:1,prijs:150,btw:21}],historie:[]}],offertes:[],leveranciers:[],materialen:[],vrijedagen:[],companyProfile:{}};gioFillProjectSelects();gioInvProject.value='Huis verbouwen – Gouda';gioInvBtwPct.value='21';gioInvNumber.value='F2026-008';gioInvDate.value='2026-12-12';gioInvDue.value='2026-12-26';gioInvShowUren.checked=false;gioInvShowMateriaal.checked=false;gioInvShowBetalingen.checked=false;gioRenderInvoice();}""")
 legacy=page.evaluate("window.gioProjectInvoiceDocument")
 assert 'Ritvergoeding' in legacy and '999,00' not in legacy and '1.662,00' in legacy, 'legacy totals and project-only mileage'
 # Load the actual PRO module and later document patch to exercise both buttons.
 page.add_script_tag(url=base+'/gio-invoices-pro.js')
 page.wait_for_function("typeof gioPreviewInvoice==='function' && !!document.getElementById('gioInvoiceForm')")
 page.evaluate("window.gioPrintOffer=()=>{}")
 page.add_script_tag(url=base+'/gio-gmartina-documents-pro.js')
 page.evaluate("window.captured=[]; gioInvoiceTemplate.show=doc=>captured.push(doc);")
 page.evaluate("gioPrintInvoice('f')")
 first=page.evaluate("captured[0]")
 assert '1.662,00' in first and '2.662,00' in first and '462,00' in first
 page.evaluate("gioEditInvoice('f'); gioPreviewInvoice()")
 second=page.evaluate("captured[1]")
 assert '1.662,00' in second and 'Betalings- en factuurvoorwaarden' in second
 page.evaluate("gioPrintInvoice()")
 assert page.evaluate("captured.length") == 3, 'legacy no-argument print remains reachable'
 assert page.evaluate("data.klantBetalingen.length===1 && data.facturen.length===1"), 'no changes to data'
 doc=b.new_page(); doc.goto(base+'/planner.html',wait_until='domcontentloaded');doc.set_content(first)
 doc.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)')
 out=Path('/tmp/gio-generated.pdf');doc.pdf(path=str(out),print_background=True,prefer_css_page_size=True)
 pdf=fitz.open(out)
 assert len(pdf)==2, f'expected 2 pages got {len(pdf)}'
 assert 'NOG TE BETALEN' in pdf[0].get_text() and 'Betalings- en factuurvoorwaarden' in pdf[1].get_text()
 print('PASS: project invoice, saved invoice, edit preview, late override, unchanged data, 2-page PDF and exact example totals.')
 # Long document: terms are not clipped and follow invoice.
 long=page.evaluate("""() => gioInvoiceTemplate.compile({...data.facturen[0],regels:Array.from({length:75},(_,i)=>({omschrijving:'Regel '+(i+1),aantal:1,prijs:10,btw:i%2?9:21}))},data)""")
 doc.set_content(long);doc.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)');doc.pdf(path='/tmp/gio-long.pdf',print_background=True,prefer_css_page_size=True)
 pdf2=fitz.open('/tmp/gio-long.pdf')
 assert len(pdf2)>2 and 'Regel 75' in ''.join(p.get_text() for p in pdf2) and '6. Toepasselijkheid' in pdf2[-1].get_text()
 print('PASS: multi-page invoices, mixed VAT, no clipped final line or terms.')
 b.close()
