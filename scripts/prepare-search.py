"""Build the site search index from the published election archives."""
import json
from pathlib import Path
from urllib.parse import urlencode

data = Path('dist/data')
def read(path):
    return json.loads((data / (path+'.json')).read_text())

def url(path, **params):
    return path + '?' + urlencode(params)

entries = []
def add(title, detail, href, aliases=''):
    entries.append([title,detail,href,aliases])

for title, href, aliases in [
    ('Home','./','the election standard landing'),
    ('About The Election Standard','./about.html','Austin Arthur founder 2026 mission independent civic education project'),
    ('Methodology & Data Sources','./methodology.html','sources data margins swing county coverage snapshot'),
    ('Contact Us','./contact.html','suggestion feature idea feedback question report correction error bug email privacy request'),
    ('Editorial Standards','./editorial-standards.html','correction log sourcing authorship AI'),
    ('Privacy Policy','./privacy.html','data collection Google advertising contact privacy cookies'),
    ('Terms of Use','./terms.html','terms conditions reuse rights permissions'),
    ('Corrections Policy','./corrections.html','report error evidence corrections public log'),
    ('Interactive Election Builder','./builder.html','presidential map builder mock election simulator safe likely lean toss up electoral votes'),
    ('News','./news.html','blog election news political news explainers'),
    ('Presidential elections','./president.html','president federal'),
    ('U.S. House','./house.html','house congress federal'),
    ('U.S. Senate','./senate.html','senate congress federal'),
    ('Governor elections','./governor.html','governor state'),
    ('State Legislature','./legislature.html','state house assembly senate'),
    ('State Explorer','./states.html','state overview profiles'),
    ('2026 Results','./midterms.html','2026 midterm election archive'),
    ('Compare presidential elections','./compare.html','compare swing map 2020 2024'),
]:
    add(title,'Page',href,aliases)

for article in json.loads(Path('content/news.json').read_text()):
    add(article['title'],article['category'],'./news-'+article['slug']+'.html',article['summary'])

for year in sorted(read('congress/senate-index')['years'],key=int):
    add(year+' U.S. Senate elections','Historical statewide results','/senate/'+year,'senate federal election archive history')

states = read('states')
offices = {'governor':('Governor','governor.html'),'senate':('U.S. Senate','senate.html'),'house':('U.S. House','house.html')}
archives = {year:read('overview/'+str(year)) for year in range(2004,2026)}
for year in range(1928,2025,4):
    add(str(year)+' presidential election','Historical results',url('./president.html',year=year),'president federal history archive')

for code,(abbr,name,_) in states.items():
    add(name,'State Explorer',url('./states.html',state=code),abbr)
    for office,(label,path) in offices.items():
        latest = next((year for year in reversed(archives) if office in archives[year].get(code,{})),None)
        if latest:
            add(name+' '+label,str(latest)+' · Historical results',url('./'+path,state=code,year=latest),abbr)
    for year in range(1928,2004,4):
        if code in read(str(year)+'-state'):
            add(name+' '+str(year)+' President','Presidential archive · Partial county coverage',url('./president.html',state=code,year=year),abbr+' presidential history')
    areas = set()
    for year in (2024,2020,2016,2012,2008,2004):
        for area,label,*_ in read(f'{year}-{code}')['rows']:
            key = label.lower().removesuffix(' county')
            if key in areas:
                continue
            areas.add(key)
            add(label+', '+name,str(year)+' · Presidential results',url('./president.html',state=code,area=area,year=year),abbr)
    add(name+' presidential swing','2020 → 2024 comparison',url('./compare.html',state=code),abbr+' compare')

by_abbr = {value[0]:value[1] for value in states.values()}
races = read('ap-midterms-2026')['races']
for race in races:
    if race.get('chamber'):
        continue
    abbr, office = race['state'], race['office']
    district = race.get('district')
    target = '/'+office.split()[-1].lower()+'/2026/'+by_abbr[abbr].lower().replace(' ','-')
    if district:
        contests = sum(r['state']==abbr and r['office']==office for r in races)
        target += '?race='+str(int(district[-2:]) if contests>1 else 0)
    title = district or '2026 '+by_abbr[abbr]+' '+office
    detail = by_abbr[abbr]+' · '+office+' · 2026'
    add(title,detail,target,abbr+' '+race['result'])
(data/'site-search.json').write_text(json.dumps(entries,ensure_ascii=False,separators=(',',':'))+'\n')
