"""Run against the final static build, without external network requests."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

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
    page.emulate_media(reduced_motion='reduce')
    for w in (1440,1024,768,390,320):
        page.set_viewport_size(dict(width=w,height=960))
        for i in range(4):
            page.locator('[data-slide]').nth(i).click()
            if w in [390,1440]:
                page.evaluate('scrollTo(0,0)')
                page.screenshot(path=f'/tmp/home{w}-{i}.png')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(w,i)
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
    assert not errors,errors
    print('home test passed')
    browser.close()
server.shutdown()
