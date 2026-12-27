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
