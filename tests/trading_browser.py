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
            if path!='/':
                assert not page.locator('#ct-options').is_visible()
                page.click('.ct-toggle')
                assert page.locator('[name=chamber]').is_visible()
                assert page.locator('#ct-options').evaluate('el=>el.scrollWidth<=el.clientWidth+1'),w
                page.click('.ct-done')
            if w in (390,1440):
                page.screenshot(path=f'/tmp/trading-{w}-{selector[1:]}.png')
        if path=='/':
            assert 'Congress Watch' not in page.locator('.cw').inner_text()
            page.click('.cw button')
            assert page.locator('.cw button').get_attribute('aria-label')=='Play disclosures'
            assert page.locator('.cw-inner>a').get_attribute('href')=='/congressional-trading'
        else:
            page.click('.ct-bars button:first-child')
            assert page.locator('.ct-bars button:first-child').get_attribute('aria-pressed')=='true'
            page.select_option('.ct-board select','Most sold')
            page.locator('.ct-leaders button').first.click()
            assert 'Sale' in page.locator('.ct-row').first.inner_text()
            page.click('button[type=reset]')
            page.click('.ct-toggle')
            page.select_option('[name=chamber]','Senate')
            page.fill('[name=q]','NVDA')
            assert 'Senate' in page.locator('.ct-row').first.inner_text()
            page.click('button[type=reset]')
            page.click('.ct-pages button:last-child')
            assert 'Page 2 of' in page.inner_text('.ct-pages')
            page.click('.ct-toggle')
            page.select_option('[name=owner]','Spouse')
            assert 'Spouse' in page.locator('.ct-row').first.inner_text()
            page.goto(origin+path+'?member=dwight-evans')
            assert 'Dwight Evans' in page.locator('.ct-row').first.inner_text()
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(origin+'/congressional-trading.html')
    page.wait_for_selector('.ct-row')
    links=page.locator('.ts-nav a')
    assert links.count()==12
    issues=[]
    for j in range(12):
        name=links.nth(j).inner_text()
        links.nth(j).click()
        if name=='Replay':page.wait_for_selector('.ts-plot')
        for w in [320,390,768,1024,1100,1440]:
            page.set_viewport_size(dict(width=w,height=900))
            if not page.locator('.ct').evaluate('el=>el.scrollWidth<=el.clientWidth+2 && el.getBoundingClientRect().right<=innerWidth+1'):
                issues.append((name,w))
            if w in [390,1440]:
                page.evaluate('window.scrollTo(0,0)')
                page.wait_for_timeout(440)
                page.screenshot(path=f'/tmp/trading-{w}-view{j}.png')
        print(name,'ok',flush=True)
    def tab(name):
        page.locator('.ts-nav').get_by_text(name,exact=True).click()
    tab('Heatmap')
    page.select_option('[data-setting=period]','90 days')
    page.locator('.ts-map button').first.click()
    assert '?stock=' in page.url and page.locator('.ct-ledger').is_visible()
    page.locator('.ts-star').first.click()
    tab('Watchlist')
    page.reload()
    page.wait_for_selector('.ts-star[aria-pressed=true]')
    tab('Calendar')
    page.select_option('[data-setting=clock]','Filing date')
    page.locator('.ts-cal button:enabled').first.click()
    assert page.locator('.ct-ledger').is_visible()
    tab('PACs & stocks')
    assert page.locator('select[name=action]').is_disabled()
    page.select_option('[data-setting=fund]','Lowest corporate PAC receipts')
    assert page.locator('.ts-funds').count()>0
    page.select_option('[data-setting=fund]','Both records available')
    assert page.locator('.ts-funds').count()>0
    tab('Insights')
    with page.expect_download() as download:
        page.locator('[data-export]').first.click()
    assert download.value.suggested_filename.endswith('.png')
    tab('Replay')
    page.select_option('[data-setting=budget]','25000')
    page.wait_for_selector('.ts-hist')
    assert not errors,errors
    assert not issues,issues
    browser.close()
server.shutdown()
