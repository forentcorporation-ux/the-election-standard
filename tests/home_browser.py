"""Run against the final static build, without external network requests."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

# Roll a portable review copy of the new content, leaving site navigation on the public domain.
from pathlib import Path
import re,base64,json,mimetypes
def portable():
    root=Path('dist')
    site='https://theelectionstandard.com'
    def read(path):return (root/path.split('?')[0].lstrip('./')).read_text()
    def asset(path):
        p=root/path.split('?')[0].lstrip('./')
        return 'data:'+mimetypes.guess_type(str(p))[0]+';base64,'+base64.b64encode(p.read_bytes()).decode()
    html=read('index.html')
    css=''.join(read(path) for path in re.findall('<link[^>]+href="([^"]+?\\.css[^"]*)"',html))
    css=read('mobile-seo.css')+re.sub(r'@import [^;]+;','',css)
    html=html[html.index('<body'):html.index('</body>')]
    html=re.sub(r'<script [^>]*src="[^"]+"[^>]*></script>','',html)
    html=re.sub(r'<button [^>]*class="site-search-open".*?</button>', '<a href="'+site+'/">Live site ↗</a>',html)
    html=re.sub(r'(<img [^>]*?src=")([./][^"]+)"',lambda m:m[1]+asset(m[2])+'"',html)
    html=re.sub(r'href="(?:\\./|/)([^"]*)"',lambda m:'href="'+site+'/'+m[1]+'"',html)
    photos={p.stem:asset('/images/candidates/'+p.name) for p in (root/'images/candidates').glob('*.webp') if '"'+p.stem+'"' in html}
    js=read('edition.js').replace('href="/','href="'+site+'/').replace("href='/","href='"+site+"/").replace('/images/candidates/${encodeURIComponent(photo)}.webp','${portraits[photo]}')
    html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Homepage preview · The Election Standard</title><style>'+css+'</style></head>'+html+'<script>'+read('ticker.js')+'\nconst portraits='+json.dumps(photos)+';\n'+js+'</script></body></html>'
    Path('/tmp/home-preview.html').write_text(html)

server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='dist'))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page()
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(origin)
    page.wait_for_selector('.ed-person',timeout=5000)
    assert page.locator('[data-slide]').count()==5
    page.mouse.move(1,1)
    page.locator('.ed-score').wait_for(state='visible',timeout=6200)
    page.wait_for_function("document.querySelector('[data-tally]').textContent==='317'",timeout=1800)
    assert '/house/2026/minnesota?race=1' in page.locator('.ed-score').get_attribute('href')
    page.locator('.ed-heat').wait_for(state='visible',timeout=5400)
    for n in (3,4,0):
        page.locator(f'[data-slide="{n}"][aria-pressed="true"]').wait_for(timeout=5800)
    page.locator('#ed-motion').click()
    page.wait_for_timeout(5150)
    assert page.locator('[data-slide="0"]').get_attribute('aria-pressed')=='true'
    page.emulate_media(reduced_motion='reduce')
    for w in (1440,1024,768,390,320):
        page.set_viewport_size(dict(width=w,height=960))
        heights=[]
        for i in range(5):
            page.locator('[data-slide]').nth(i).click()
            heights.append(page.locator('.ed-hero').bounding_box()['height'])
            if i==3:
                page.locator('[data-ky=early]').click()
                assert page.locator('[data-ky=early]').get_attribute('aria-pressed')=='true'
                page.locator('[data-ky=late]').click()
            if w in [390,1440]:
                page.evaluate('scrollTo(0,0)')
                page.screenshot(path=f'/tmp/home{w}-{i}.png')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(w,i)
        assert max(heights)-min(heights)<2,heights
        page.locator('[data-slide]').first.click()
        if w in [390,1440]:
            page.screenshot(path=f'/tmp/home{w}-full.png',full_page=True)
    assert page.locator('.ed-race').count()==5
    assert 'NaN' not in page.locator('.ed-page').inner_text()
    assert 'D +5.1 pts' in page.locator('#race-KY').inner_text()
    assert 'R +3.2 pts' in page.locator('#race-MS').inner_text()
    assert page.locator('#ed-map use').count()>=50
    assert page.locator('.ed-power svg').count()==5
    page.locator('.ed-race summary').first.click()
    assert page.locator('.ed-race time').first.is_visible()
    page.select_option('#ed-state','53')
    assert 'Washington' in page.locator('#ed-local').inner_text()
    assert page.locator('.ed-person').count()==12
    page.select_option('#ed-period','2020')
    assert '2020' in page.locator('#ed-change').inner_text()
    page.locator('.ed-art a[href="#race-MN"]').click()
    page.locator('#race-MN03 details[open]').wait_for(state='visible',timeout=3500)
    assert page.url.endswith('#race-MN'),page.url
    portable()
    page.unroute('**/*')
    page.route('https://**/*',lambda r:r.abort())
    page.goto('file:///tmp/home-preview.html')
    page.wait_for_selector('.ed-person',timeout=5000)
    page.locator('[data-slide]').nth(2).click()
    assert page.locator('.ed-heat').is_visible()
    assert not errors,errors
    print('home test passed')
    browser.close()
server.shutdown()
