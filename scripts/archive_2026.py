"""Build the 2026 edition from the existing dated returns, without modifying the sources."""
from pathlib import Path
import json, re
from html import escape

root = Path('dist')
data = root/'data'
offices = {'U.S. House':'house', 'U.S. Senate':'senate', 'Governor':'governor'}

def read(name):
    return json.loads((data/(name+'.json')).read_text())

def save(name, obj):
    (data/(name+'.json')).write_text(json.dumps(obj, separators=(',',':'), ensure_ascii=False))

def party(key):
    return {'dem':'D','rep':'R','other':'O'}[key]

def add_local(record, local):
    record.update(localSource=local['source'], countyCandidates={}, countyReporting={})
    for area, (counted,*votes) in local['rows'].items():
        if not sum(votes) or area=='02000':  # Alaska supplies a statewide aggregate
            continue
        rows = [[name,party(p),'',v] for (name,p),v in zip(local['names'],votes,strict=True)]
        record['countyCandidates'][area] = rows
        record['countyReporting'][area] = counted
        record['counties'][area] = [sum(c[3] for c in rows if c[1]==p) for p in 'RDO']
    record['countyNote'] = 'Local returns as of '+local['date']+'. Reporting may be incomplete.'

def build_archive():
    states = {s[0]:code for code,s in read('states').items()}
    races = [r for r in read('ap-midterms-2026')['races'] if not r.get('chamber')]
    local = read('midterm-counties-2026')
    output = {o:{} for o in offices.values()}
    districts = [r['district'] for r in races if r.get('district')]
    assert len(set(districts)) == len(districts) == 435
    assert set(districts)=={d['id'] for d in read('house-map-2026')['districts']}
    for r in races:
        abbr,office,t = r['state'],offices[r['office']],r['returns']
        code = states[abbr]
        district = r.get('district')
        key = district or abbr+' '+r['office']
        num = str(int(district[-2:])) if district and sum(k.startswith(abbr) for k in districts)>1 else '0'
        runoff = district in ('LA-05','LA-06')
        candidates = [[n,party(t['parties'][n]),t['partyNames'].get(n,''),v,
                       i==0 if office=='governor' else bool(re.search(r'write[ -]?in',n,re.I))]
                      for i,(n,v) in enumerate(t['candidates'])]
        assert sum(c[3] for c in candidates)==t['total'] and candidates[0][0] in r['result'],key
        coverage = (f"{t['counted']}% reporting" if t['total'] else 'Unopposed · Vote totals unavailable')
        record = dict(id=num,district=num,source=t['source'],date='2026-12-12' if runoff else '2026-11-03',
                      special=office=='senate' and abbr in ('FL','OH'),round='Runoff' if runoff else '',
                      candidates=candidates,total=t['total'],counties={},reportedAt=t['date'],
                      coverage=coverage,notes=[f"{coverage} · {t['date']}. Reported results may change."])
        if key in local:
            add_local(record,local[key])
        if office=='governor':
            output[office][code]=record
        else:
            output[office].setdefault(code,[]).append(record)
    assert len(output['governor'])==36 and len(output['senate'])==35
    for office,rows in output.items():
        if office!='governor':
            for contests in rows.values():
                contests.sort(key=lambda r:int(r['id']))
        prefix = 'governor/' if office=='governor' else 'congress/'+office+'-'
        idx = read(prefix+'index')
        idx.get('years',idx)['2026']=sorted(rows)
        save(prefix+'index',idx)
        save(prefix+'2026',rows)
    # Only two Louisiana runoffs have House parish data. Never treat these as statewide totals.
    save('congress/house-counties-2026',{})

def publish_archive():
    index = read('routes/index')
    states = {state[0]:index['states'][code]['slug'] for code,state in read('states').items() if code in index['states']}
    snapshot = read('ap-midterms-2026')
    districts, cards, rows = {}, [], []
    for name,office in offices.items():
        races = [r for r in snapshot['races'] if r['office']==name]
        outcomes = [party(r['returns']['parties'][r['returns']['candidates'][0][0]]) for r in races]
        counts = ''.join(f'<span class="p-{p}">{p} {outcomes.count(p)}</span>' for p in 'DRO' if p in outcomes)
        bar = ''.join(f'<i class="p-{p}" style="flex:{outcomes.count(p)}"></i>' for p in 'DRO' if p in outcomes)
        cards.append(f'<a href="/{office}/2026"><small>{len(races)} races</small><h2>{name} ↗</h2><div class="y-bar">{bar}</div><div class="y-totals">{counts}</div></a>')
        for r,p in zip(races,outcomes):
            if r.get('district'):
                abbr = r['state']
                num = int(r['district'][-2:]) if sum(x['state']==abbr for x in races)>1 else 0
                districts[r['district']] = (f"/house/2026/{states[abbr]}?race={num}",p,r['result'])
    for code,state in sorted(index['states'].items(),key=lambda x:x[1]['name']):
        links = ''.join(f'<a href="/{office}/2026/{state["slug"]}">{name}</a>' for name,office in offices.items() if code in index['offices'][office]['states']['2026'])
        if links:
            rows.append(f'<div><strong>{state["name"]}</strong>{links}</div>')
    paths = ''.join(f'<a href="{districts[d["id"]][0]}" tabindex="-1"><title>{d["id"]} · {escape(districts[d["id"]][2])}</title><path class="p-{districts[d["id"]][1]}" d="{d["d"]}"/></a>' for d in read('house-map-2026')['districts'])
    chambers = ''.join(f'<li><a href="{escape(r["source"])}">{r["state"]} · {r["office"]}</a> · {escape(r["result"])}</li>' for r in snapshot['races'] if r.get('chamber'))
    old = root/'midterms.html'
    html = old.read_text().replace('class="midterms-page"', 'class="archive-year-page"')
    main = f"""<main class="wrap y26" id="main-content" tabindex="-1">
    <section class="y-hero"><div><a href="/elections">← Election archive</a>
    <h1>2026 election results</h1><p>Explore all 435 House districts on the map, or choose an office below.</p>
    <small>Reported through {snapshot['retrievedAt'][:10]} · <a href="/results-2026#sources">Coverage</a></small></div>
    <svg viewBox="0 0 992 623" aria-hidden="true">{paths}</svg></section>
    <section class="y-cards" aria-label="Reported winners by office">{''.join(cards)}</section>
    <p>Reported wins in these races only. D · Democratic &nbsp; R · Republican &nbsp; O · Other</p>
    <h2>Results by state</h2><section class="y-states">{''.join(rows)}</section>
    <details><summary>State chamber projections in the archive</summary><ul>{chambers}</ul></details>
    <section id="sources"><h2>About these results</h2><p>These are reported returns, not a certification record. Some counts are partial. The source lists Florida’s 10th district without a vote total. County returns are available for selected contests, including the two Louisiana House runoffs.</p>
    <a href="{snapshot['nationalSource']}">Fox News election results</a> · <a href="/methodology#2026">Sources and coverage</a></section></main>"""
    html = re.sub(r'<main\b.*?</main>',lambda _:main,html,flags=re.S)
    html = re.sub(r'<script[^>]*src="[^"]*midterms\.js[^"]*"></script>', '<script defer src="/archive-links.js"></script>',html)
    html = re.sub(r'<link [^>]*href="[^"]*midterms\.css[^"]*">','<link rel="stylesheet" href="/archive-2026.css">',html)
    (root/'results-2026.html').write_text(html)
    old.unlink()
    (root/'midterms.js').unlink()
    # Pages forwards the query string. Resolve legacy state and district parameters on the hub.
    with (root/'_redirects').open('a') as redirects:
        redirects.write('\n/midterms /results-2026 301\n/midterms.html /results-2026 301\n/midterms/ /results-2026 301\n')
    save('archive-links',dict(states=states,offices=offices,districts={k:v[0] for k,v in districts.items()},
                              available={o:[index['states'][c]['slug'] for c in index['offices'][o]['states']['2026']] for o in offices.values()}))
    for file in [*root.rglob('*.html'),*root.glob('sitemaps/*.xml'),data/'site-search.json',*root.glob('*.js')]:
        text = file.read_text()
        rewritten = re.sub(r'/midterms(?:\.html)?(?=[\x22\x27?#<\x60])','/results-2026',text)
        if file.suffix=='.html':
            rewritten = re.sub(r'federal-explorer\.js(?:\?v=[\w-]+)?','federal-explorer.js?v=district26',rewritten)
        if text!=rewritten:
            file.write_text(rewritten)
    # Mirror election routes only. Static pages and assets bypass Pages Functions.
    routes = ['/elections','/elections/','/presidential/*','/house/*','/senate/*','/governor/*']
    (root/'_routes.json').write_text(json.dumps(dict(version=1,include=routes,exclude=[])))
