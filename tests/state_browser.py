from playwright.sync_api import sync_playwright
base='http://127.0.0.1:8788'
with sync_playwright() as p:
    browser=p.chromium.launch()
    for width in [1280,390]:
        page=browser.new_page(viewport={'width':width,'height':950},reduced_motion='reduce')
        page.set_default_timeout(6000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
        def capture(name):
            print(name,width,errors,flush=True)
            page.screenshot(path=f'/tmp/state-{name}-{width}.png')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.goto(base+'/governor/2024')
        page.wait_for_selector('.st-pick')
        capture('governor')
        page.get_by_text('Widest',exact=True).click()
        page.locator('.st-pick').first.click()
        page.wait_for_url('**/governor/2024/*')
        page.select_option('#state','53')
        page.wait_for_url('**/governor/2024/washington')
        page.wait_for_selector('#map .map-detail .geo')
        assert 'state=WA' in page.locator('.state-tabs [data-explorer=legislature]').get_attribute('href')
        page.locator('.state-tabs [data-explorer=legislature]').click()
        page.wait_for_selector('.chamber-card')
        capture('legislature')
        sizes=page.locator('#leg-state').evaluate('''el=>{
            const ctx=document.createElement("canvas").getContext("2d");
            const css=getComputedStyle(el);ctx.font=css.fontWeight+' '+css.fontSize+' '+css.fontFamily;
            return [el.clientWidth, Math.max(...Array.from(el.options,opt=>ctx.measureText(opt.text).width))+26,ctx.font,el.outerHTML.slice(0,70)];
        }''')
        print('picker',sizes,flush=True)
        assert sizes[0]>=sizes[1],sizes
        page.locator('.st-lab summary').click()
        slider=page.locator('.st-slider input')
        initial=page.locator('.st-lab output').inner_text()
        slider.press('ArrowRight')
        assert page.locator('.st-lab output').inner_text()!=initial
        page.locator('.st-slider button').click()
        assert page.locator('.st-lab output').inner_text()==initial
        capture('swap')
        house=page.locator('[data-chamber-key=house]')
        house.locator('.score-dem').click()
        assert '60.2%' in house.locator('.seat-readout').inner_text()
        house.locator('.chamber-seat.rep').first.click(force=True)
        house.locator('.score-rep').focus()
        house.evaluate("el=>el.scrollIntoView({block:'center'})")
        capture('seats')
        page.locator('.state-tabs [data-explorer=judiciary]').click()
        page.wait_for_selector('.jd-grid details')
        page.get_by_text('Newest first',exact=True).click()
        page.locator('.jd-grid summary').first.click()
        assert page.locator('.jd-grid details[open]').count()==1
        page.evaluate('window.scrollY')
        capture('bench')
        page.select_option('#court-state','')
        page.wait_for_selector('.st-directory')
        page.locator('.st-directory').get_by_text('Retention',exact=True).click()
        assert 0<page.locator('.court-list a:visible').count()<50
        capture('courts')
        page.goto(base+'/states')
        page.wait_for_selector('#st-place:enabled')
        capture('explorer')
        page.select_option('#st-place','53')
        page.wait_for_url('**/state/overview/washington')
        page.wait_for_selector('#st-place:enabled')
        assert 'washington' in page.locator('.st-paths [data-explorer=judiciary]').get_attribute('href')
        capture('state')
        page.click('#st-random')
        page.wait_for_function("document.querySelector('#st-place')?.value && document.querySelector('#st-place').value!=='53'")
        assert not errors,errors
        page.close()
