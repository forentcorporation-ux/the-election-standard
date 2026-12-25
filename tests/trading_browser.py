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
    for path in ['/','/congressional-trading.html']:
        page.goto(origin+path)
        selector='.cw' if path=='/' else '.ct'
        page.wait_for_selector('.cw button' if path=='/' else '.ct-row')
        for w in [320,375,390,768,1024,1440]:
            page.set_viewport_size(dict(width=w,height=860))
            assert page.locator(selector).evaluate('el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1'), (path,w)
            if w in (390,1440):
                page.screenshot(path=f'/tmp/trading-{w}-{selector[1:]}.png')
        if path=='/':
            page.click('.cw button')
            assert page.locator('.cw button').get_attribute('aria-label')=='Play disclosures'
            assert page.locator('.cw-inner>a').get_attribute('href')=='/congressional-trading'
        else:
            page.select_option('[name=chamber]','Senate')
            page.fill('[name=q]','NVDA')
            assert 'Senate' in page.locator('.ct-row').first.inner_text()
            page.click('button[type=reset]')
            page.click('.ct-pages button:last-child')
            assert 'Page 2 of' in page.inner_text('.ct-pages')
            page.click('.ct-more summary')
            page.select_option('[name=owner]','Spouse')
            assert 'Spouse' in page.locator('.ct-row').first.inner_text()
            page.goto(origin+path+'?member=dwight-evans')
            assert 'Dwight Evans' in page.locator('.ct-row').first.inner_text()
    browser.close()
server.shutdown()
