import json
from pathlib import Path
from playwright.sync_api import sync_playwright
origin = 'http://127.0.0.1:8788'
with sync_playwright() as p:
    page=p.chromium.launch().new_page()
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_default_timeout(7000)
    assert page.goto(origin+'/').ok
    assert page.locator('a[href*="/midterms"]').count()==0
    assert page.locator('.ed-score').get_attribute('href')=='/house/2026/minnesota?race=1'
    assert page.locator('a[href="/results-2026"]').count()>=5
    search=json.loads(Path('dist/data/site-search.json').read_text())
    assert any(r[0]=='MN-01' and r[2]=='/house/2026/minnesota?race=1' for r in search)
    assert not any('/midterms' in r[2] for r in search)
    for width in (1280,390):
        page.set_viewport_size(dict(width=width,height=900))
        page.goto(origin+'/')
        page.get_by_role('link',name='Federal',exact=True).first.click()
        page.wait_for_selector('#map .map-context .geo')
        picker=page.locator('#election-year')
        assert picker.locator('option').all_text_contents()==[str(y) for y in range(2024,1927,-4)]
        page.goto(origin+'/house/2024')
        page.wait_for_selector('#election-year option[value="2026"]',state='attached')
        picker.select_option('2026')
        page.wait_for_selector('#map .map-context g[data-id="53"]')
        assert page.locator('#map .map-context .geo').count()==435
        assert page.locator('#map .map-context path[d="undefined"]').count()==0
        page.wait_for_timeout(700)
        page.locator('#map').screenshot(path=f'/tmp/archive-national-{width}.png')
        page.locator('#map .map-context g[data-id="53"]').press('Enter')
        page.wait_for_selector('#map .map-detail [data-id="10"]')
        assert page.locator('#map .map-detail .geo').count()==10
        assert not page.locator('#district-tiles').is_visible()
        page.wait_for_timeout(750)
        page.locator('#map').screenshot(path=f'/tmp/archive-wa-{width}.png')
        page.locator('#map .map-detail [data-id="7"]').press('Enter')
        page.wait_for_url('**/house/2026/washington?race=7')
        assert 'Jayapal' in page.locator('#result').inner_text()
        picker.select_option('2024')
        page.wait_for_selector('#map .map-context path[data-id="53"]',state='attached')
        assert page.locator('#map .map-detail .geo').count()==10
        print('Presidential years and Washington districts passed',width,flush=True)
    for path,expected in [('/results-2026','.y-cards'),('/elections','a[href="/house/2026"]'),('/midterms?office=U.S.+House&district=MN-01','#result'),('/house/2026/florida?race=10','#result'),('/governor/2026/michigan','#result'),('/senate/2026/alabama','#result'),('/house/2026','#result'),('/house/2024','#result')]:
        print('Checking',path,flush=True)
        assert page.goto(origin+path).ok
        page.wait_for_selector(expected,state='attached')
        if path=='/results-2026':
            assert page.locator('.y-hero svg path').count()==435
            for width in [1280,390]:
                page.set_viewport_size(dict(width=width,height=990))
                page.screenshot(path=f'/tmp/archive{width}.png')
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if expected=='#result':
            page.wait_for_function("document.querySelector('#result')?.innerText.length>20")
            result=page.locator('#result').inner_text()
            print(page.url,result[:200],flush=True)
            assert page.locator('#election-year').input_value()==('2024' if path.endswith('2024') else '2026')
            if 'MN-01' in path: assert 'Jake Johnson' in result
            if 'florida' in path: assert 'unavailable' in result
    assert not errors,errors
