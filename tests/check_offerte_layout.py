"""Browser PDF smoke test. Run check_offerte_layout.cjs first; requires Chromium, Playwright and PyMuPDF."""
from pathlib import Path
import base64
import fitz
from playwright.sync_api import sync_playwright
logo=Path(__file__).parent.parent/'public/gio-factuur-martina.png'
embedded='data:image/png;base64,'+base64.b64encode(logo.read_bytes()).decode()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':794,'height':1123})
    page.route('**/*',lambda route:route.abort())
    for key,source in [('normal','/tmp/gio-quote-generated.html'),('long','/tmp/gio-quote-long.html')]:
        doc=Path(source).read_text().replace('https://test.example/gio-factuur-martina.png',embedded)
        page.set_content(doc)
        page.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)')
        output=f'/tmp/gio-quote-{key}.pdf'
        page.pdf(path=output,prefer_css_page_size=True,print_background=True)
        with fitz.open(output) as pdf:
            text='\n'.join(p.get_text() for p in pdf)
            assert all(abs(p.rect.width-595.28)<2 and abs(p.rect.height-841.89)<2 for p in pdf),'A4 page size'
            assert 'Handtekening voor akkoord' in text and 'TOTAAL INCL. BTW' in text
            if key=='normal':
                assert len(pdf)==1, f'Short quote should fit on one page, got {len(pdf)}'
                assert '671,70' in text and 'Extra luxe kraan' in text
            else:
                assert len(pdf)>1 and 'Regel 80' in text and 'Regel 1' in text
            for p in pdf:
                for block in p.get_text('blocks'):
                    assert 0<=block[0] and 0<=block[1] and block[2]<=p.rect.width+1 and block[3]<=p.rect.height+1,('text outside A4',block)
        print(f'PASS: {key} quote, A4, readable total, signature and last lines')
    browser.close()
