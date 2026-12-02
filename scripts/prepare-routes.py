"""Build election route catalogs and sitemaps from available archived returns.
No extra county HTML assets: the Worker renders each valid route on request.
"""
import json,re,unicodedata,os,xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
root=Path('dist');data=root/'data';out=data/'routes';out.mkdir(exist_ok=True)
origin=os.environ.get('SITE_URL',json.loads(Path('content/site.json').read_text())['origin']).rstrip('/')
def read(path):return json.loads((data/(path+'.json')).read_text())
def slug(value):return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',str(value)).encode('ascii','ignore').decode().lower()).strip('-')
def primary(rows):return next((r for r in rows if not r.get('special') and r.get('round')!='First round'),None) or next((r for r in rows if not r.get('special')),None) or (rows[0] if rows else None)
states=read('states');names=read('congress/county-names');geo={}
for code in states:
 p=data/f'governor/geo-{code}.json'
 if p.exists():geo[code]=json.loads(p.read_text())
localnames={}
for code in states:
 p=data/f'2024-{code}.json'
 if p.exists():localnames.update({r[0]:r[1] for r in json.loads(p.read_text())['rows']})
index={'version':1,'offices':{},'states':{code:{'name':v[1],'slug':slug(v[1]),'abbreviation':v[0]} for code,v in states.items()}}
allroutes=[]
for office in ['presidential','senate','house','governor']:
 if office=='presidential':years=list(range(1928,2025,4))
 elif office=='governor':years=sorted(map(int,read('governor/index')))
 else:years=sorted(map(int,read('congress/'+office+'-index')['years']))
 index['offices'][office]={'years':years,'states':{}}
 for year in years:
  archive=read(f'{year}-state') if office=='presidential' else read(f'governor/{year}' if office=='governor' else f'congress/{office}-{year}')
  housecounties=read(f'congress/house-counties-{year}') if office=='house' else {}
  catalog={'office':office,'year':year,'states':{}}
  for code,v in archive.items():
   if code not in states:continue
   if office=='presidential':
    if not v[2]:continue
    local=read(f'{year}-{code}');areas={r[0]:r[1] for r in local['rows'] if r[4]>0}
   else:
    race=v if office=='governor' else primary(v)
    if not race:continue
    votes=(housecounties.get(code,{}) if office=='house' else race.get('counties',{}))
    areas={k:(localnames.get(k) or geo.get(code,{}).get(k,[None])[0] or names.get(k) or ('House district '+k[3:] if k.startswith('AKD') else k)) for k,a in votes.items() if sum(a)>0}
   used={};entries={}
   for id,name in areas.items():
    key=slug(name) or slug(id)
    if key in used:key+='-'+slug(id)
    used[key]=id;entries[id]={'name':name,'slug':key}
   catalog['states'][code]={**index['states'][code],'areas':entries}
  index['offices'][office]['states'][str(year)]=list(catalog['states'])
  (out/f'{office}-{year}.json').write_text(json.dumps(catalog,separators=(',',':'),ensure_ascii=False))
  base=f'/{office}/{year}';routes=[base]
  for code,state in sorted(catalog['states'].items()):
   path=base+'/'+state['slug'];routes.append(path)
   routes += [path+'/'+area['slug'] for area in state['areas'].values()]
  allroutes += routes
  catalog['routeCount']=len(routes)
  # Save sitemap shards below after the sitemap namespace is prepared.
  index['offices'][office].setdefault('sitemaps',{})[str(year)]=routes
(out/'index.json').write_text(json.dumps({**index,'offices':{k:{a:b for a,b in v.items() if a!='sitemaps'} for k,v in index['offices'].items()}},separators=(',',':')))
ns='{http://www.sitemaps.org/schemas/sitemap/0.9}';ET.register_namespace('',ns[1:-1]);sitemaps=root/'sitemaps';sitemaps.mkdir(exist_ok=True)
old=ET.parse(root/'sitemap.xml')
for node in list(old.getroot()):
 location=node.find(ns+'loc')
 if location is not None and location.text.rsplit('/',1)[-1] in ['president.html','senate.html','house.html','governor.html']:old.getroot().remove(node)
ET.SubElement(ET.SubElement(old.getroot(),ns+'url'),ns+'loc').text=origin+'/elections'
old.write(sitemaps/'pages.xml',encoding='utf-8',xml_declaration=True)
files=['pages.xml']
for office,meta in index['offices'].items():
 for year,routes in meta['sitemaps'].items():
  tree=ET.Element(ns+'urlset')
  for path in routes:ET.SubElement(ET.SubElement(tree,ns+'url'),ns+'loc').text=origin+path
  name=f'{office}-{year}.xml';files.append(name);ET.ElementTree(tree).write(sitemaps/name,encoding='utf-8',xml_declaration=True)
summary=ET.Element(ns+'sitemapindex')
for file in files:ET.SubElement(ET.SubElement(summary,ns+'sitemap'),ns+'loc').text=origin+'/sitemaps/'+file
ET.ElementTree(summary).write(root/'sitemap.xml',encoding='utf-8',xml_declaration=True)
# A root base keeps shared assets and ordinary links valid at deeply nested routes.
for path in root.glob('*.html'):
 text=path.read_text();text=re.sub(r'<base\b[^>]*>','',text)
 text=text.replace('<head>','<head><base href="/">',1)
 current='/' if path.name=='index.html' else '/'+path.name
 text=re.sub(r'href="#([^"]+)"',lambda m:'href="'+current+'#'+m[1]+'"',text)
 if '<main' in text:
  text=text.replace('</head>','<link rel="stylesheet" href="/election-pages.css?v=insights1"></head>')
  text=text.replace('</main>','<section class="route-directory" aria-labelledby="route-directory-heading"><h2 id="route-directory-heading">Browse election results by year and place</h2><p>Open a presidential, U.S. Senate, U.S. House, or governor election, then browse states and available local returns.</p><a href="/elections">Browse the election archive</a></section></main>') if path.name=='index.html' else text
 text=text.replace('federal-explorer.js?v=compact220261129','federal-explorer.js?v=insights1').replace('src="./governor.js"','src="./governor.js?v=insights1"')
 path.write_text(text)
# Search links become readable paths. Existing unsupported areas retain their working links.
search=read('site-search')
for row in search:
 u=urlsplit(row[2]);office={'president.html':'presidential','senate.html':'senate','house.html':'house','governor.html':'governor'}.get(u.path.rsplit('/',1)[-1]);q=parse_qs(u.query)
 if not office:continue
 year=q.get('year',['2024'])[0];state=q.get('state',[''])[0];area=q.get('area',[''])[0]
 p=out/f'{office}-{year}.json'
 if not p.exists():continue
 cat=json.loads(p.read_text());path=f'/{office}/{year}'
 if state:
  s=cat['states'].get(state)
  if not s:continue
  path+='/'+s['slug']
  if area:
   if area not in s['areas']:continue
   path+='/'+s['areas'][area]['slug']
 row[2]=path
(data/'site-search.json').write_text(json.dumps(search,ensure_ascii=False,separators=(',',':'))+'\n')
(root/'route-build-summary.json').write_text(json.dumps({'routeCount':len(allroutes),'sitemaps':len(files)}))
print(f'Prepared {len(allroutes):,} readable election routes in {len(files)} sitemap files.')
