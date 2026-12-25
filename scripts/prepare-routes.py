"""Build election route catalogs and sitemaps from available archived returns.
No extra county HTML assets: the Worker renders each valid route on request.
"""
import json,re,unicodedata,os,xml.etree.ElementTree as ET
from html import unescape,escape
from pathlib import Path
from urllib.parse import urlsplit,parse_qs,urlencode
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
def canonical_area(code,id,name):
 # Counties use a suffix in every year; retain the names of other reporting units.
 if re.search(r' (County|Parish|Borough|Census Area|city)$',name,re.I):return name
 if re.search(r'Planning Region|District|Ward|Unallocated|Unknown|Statewide',name,re.I):return name
 if re.fullmatch(r'\d{5}',id) and id.startswith(code) and 0<int(id[2:])<900:
  if code=='22':return name+' Parish'
  if code not in ['02','11'] and not(code=='51' and int(id[2:])>=500):return name+' County'
 return name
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
    original=slug(name);name=canonical_area(code,id,name)
    key=slug(name) or slug(id)
    if key in used:key+='-'+slug(id)
    used[key]=id;entries[id]={'name':name,'slug':key}
    aliases={original}
    if key.endswith('-county'):aliases.add(key[:-7])
    aliases.discard(key)
    if aliases:entries[id]['aliases']=sorted(aliases)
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
(root/'election-route-index.js').write_text('export default '+json.dumps({**index,'offices':{k:{a:b for a,b in v.items() if a!='sitemaps'} for k,v in index['offices'].items()}},separators=(',',':'))+';\n')
def clean_link(value):
 value=unescape(value);u=urlsplit(value)
 if u.netloc==urlsplit(origin).netloc:return origin+clean_link(u.path+('?' + u.query if u.query else '')+('#'+u.fragment if u.fragment else ''))
 if u.scheme or u.netloc or not u.path:return value
 name=u.path.rsplit('/',1)[-1]
 office={'president.html':'presidential','president':'presidential','senate.html':'senate','house.html':'house','governor.html':'governor'}.get(name)
 q=parse_qs(u.query,keep_blank_values=True)
 # Resolve old state-page county query links and county aliases to the same
 # catalog paths used by the Worker. Keep unsupported selections unchanged.
 parts=u.path.strip('/').split('/')
 if len(parts) in (2,3,4) and parts[0] in ['president','presidential','senate','house','governor'] and parts[1].isdigit():
  family='presidential' if parts[0]=='president' else parts[0]
  catalog_file=out/f'{family}-{parts[1]}.json'
  if catalog_file.exists():
   catalog=json.loads(catalog_file.read_text())
   state=next((v for v in catalog['states'].values() if len(parts)>2 and v['slug']==parts[2]),None)
   if len(parts)==2 or state:
    path=f'/{family}/{parts[1]}'
    if state:
     path+='/'+state['slug']
     requested=q.get('area',[''])[0]
     area=next((a for a in state['areas'].values() if len(parts)==4 and (a['slug']==parts[3] or parts[3] in a.get('aliases',[]))),None) if len(parts)==4 else state['areas'].get(requested)
     if (len(parts)==4 or requested) and not area:return value
     if area:
      path+='/'+area['slug']
      if family=='house':q.pop('view',None)
    for key in ['year','state','area']:q.pop(key,None)
    query=urlencode(q,doseq=True)
    return path+('?' + query if query else '')+('#'+u.fragment if u.fragment else '')
 if office:
  year=int(q.get('year',['2024'])[0]) if q.get('year',['2024'])[0].isdigit() else 2024
  code=q.get('state',[''])[0];area=q.get('area',[''])[0];meta=index['offices'][office]
  available=[y for y in meta['years'] if not code or code in meta['states'][str(y)]]
  if available:
   year=min(available,key=lambda y:(abs(y-year),-y));cat=json.loads((out/f'{office}-{year}.json').read_text());path=f'/{office}/{year}'
   if code and code in cat['states']:
    st=cat['states'][code];path+='/'+st['slug']
    if area in st['areas']:path+='/'+st['areas'][area]['slug']
   for key in ['year','state','area']:q.pop(key,None)
   query=urlencode(q,doseq=True)
   return path+('?' + query if query else '')+('#'+u.fragment if u.fragment else '')
 if u.path.endswith('.html'):
  path=u.path.removeprefix('./').lstrip('/')[:-5]
  if path=='index':path=''
  return '/'+path+('?' + u.query if u.query else '')+('#'+u.fragment if u.fragment else '')
 return value
# All detailed explorer source notes live together on the methodology page.
methodology=root/'methodology.html';method=methodology.read_text()
for file,label,anchor in [('president.html','Presidential','presidential'),('senate.html','U.S. Senate','senate'),('house.html','U.S. House','house'),('governor.html','Governor','governor')]:
 path=root/file;text=path.read_text();match=re.search(r'<footer id="sources">([\s\S]*?)</footer>',text)
 if not match:continue
 body=re.sub(r'<div class="eyebrow">.*?</div>|<h2>.*?</h2>','',match[1])
 method=method.replace('</main>',f'<section id="{anchor}" class="trust-section"><h2>{label} data sources and methodology</h2>{body}</section></main>')
 note=f'<footer id="sources" class="compact-source-note"><p>Sources: archived {label.lower()} returns; coverage varies. <a href="/methodology#{anchor}">Sources &amp; methodology</a>.</p></footer>'
 text=text[:match.start()]+note+text[match.end():]
 text=re.sub(r'(<a class="method"[^>]*href=")[^"]*',r'\g<1>/methodology#'+anchor,text)
 path.write_text(text)
for file,anchor in [('president','presidential'),('senate','senate'),('house','house'),('governor','governor')]:method=method.replace('./'+file+'.html#sources','#'+anchor)
method=method.replace('</main>','<section id="local-election-insights" class="trust-section"><h2>House and county Election Insights</h2><p>House district margins use audited final candidate votes. Winning-party changes and D–R shifts require matching regular contests, vote basis, round, and verified congressional boundaries. The archive certifies unchanged multi-district boundaries only for 2022–2024 outside Alabama, Georgia, Louisiana, New York and North Carolina; statewide at-large seats may be compared when both years are at-large. Missing returns, preliminary rounds, and unresolved denominators do not receive inferred margins. County D–R margins use the recorded vote denominator, including other candidates where reported. County rankings use comparable reporting bases; historical county trends require matched contest and reporting identifiers, which do not independently prove unchanged boundaries. House county/district portions are not verified across cycles, so their historical swings are withheld. Recorded votes are not turnout rates. Party changes are not measures of incumbent performance or individual split-ticket voting.</p></section></main>')
method=method.replace('</main>','''<section id="visual-methods" class="trust-section"><h2>Reading Election Insights</h2>
<p>Each headline highlights a measured result. A close margin is at most one percentage point. A wide margin is at least 25 points. A major swing is a change of at least 10 points in the Democratic minus Republican margin. These editorial thresholds do not test statistical significance or explain voter motives.</p>
<p>Gold marks the selected result in a ranking. Equal margins share a rank. Vote highs and closest-in-series labels require four or more comparable, decided contests with a unique extreme in the displayed history. Gains and holds compare D and R winners with the previous comparable record. Streak badges require at least four consecutive scheduled wins. No inference about incumbents is intended.</p>
<p>Circle markers compare the earlier or overall result (open) with the selected result (solid) on a scale from D +100 to R +100. State and district swing uses two-party votes. Local margins and candidate shares use the indicated recorded total. Lines span available records only. The average is unweighted. Positive contributions favor the statewide leader. County adjacency is inferred from shared map segments and may omit water boundaries. Similarity uses the smallest mean absolute difference in local D–R margins across the same last three comparable elections in one state. Maps use available reference outlines, which can differ from historical boundaries.</p></section></main>''')
methodology.write_text(method)

ns='{http://www.sitemaps.org/schemas/sitemap/0.9}';ET.register_namespace('',ns[1:-1]);sitemaps=root/'sitemaps';sitemaps.mkdir(exist_ok=True)
old=ET.parse(root/'sitemap.xml')
for node in list(old.getroot()):
 location=node.find(ns+'loc')
 if location is not None and location.text.rsplit('/',1)[-1] in ['president.html','senate.html','house.html','governor.html']:old.getroot().remove(node)
ET.SubElement(ET.SubElement(old.getroot(),ns+'url'),ns+'loc').text=origin+'/elections'
for node in old.getroot():
 location=node.find(ns+'loc')
 if location is not None:location.text=origin+clean_link(location.text.removeprefix(origin))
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
 text=path.read_text().replace('state-insights.css?v=20261214','state-insights.css?v=stories1').replace('federal-explorer.js?v=national-20261214','federal-explorer.js?v=candidate-profiles1').replace('governor.js?v=national-20261214','governor.js?v=local-insights1');text=re.sub(r'<base\b[^>]*>','',text)
 text=text.replace('<head>','<head><base href="/">',1)
 text=re.sub(r'href="([^"]+)"',lambda m:'href="'+escape(clean_link(m[1]),quote=True)+'"',text)
 text=re.sub(r'(<meta property="og:url" content=")([^"]+)',lambda m:m[1]+escape(clean_link(m[2]),quote=True),text)
 current='/' if path.name=='index.html' else clean_link('/'+path.name)
 text=re.sub(r'href="#([^"]+)"',lambda m:'href="'+current+'#'+m[1]+'"',text)
 if '<main' in text:
  text=text.replace('</head>','<link rel="stylesheet" href="/election-pages.css?v=archive-layout1"><link rel="stylesheet" href="/connected-map.css?v=houseviews2"></head>')
  text=text.replace('</main>','<section class="route-directory" aria-labelledby="route-directory-heading"><h2 id="route-directory-heading">Browse election results by year and place</h2><p>Open a presidential, U.S. Senate, U.S. House, or governor election, then browse states and available local returns.</p><a href="/elections">Browse the election archive</a></section></main>') if path.name=='index.html' else text
 text=text.replace('federal-explorer.js?v=compact220261129','federal-explorer.js?v=houseviews2').replace('src="./governor.js"','src="./governor.js?v=cleanup1"').replace('site-info.js?v=20261123','site-info.js?v=cleanup1')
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
for row in search:row[2]=clean_link(row[2])
(data/'site-search.json').write_text(json.dumps(search,ensure_ascii=False,separators=(',',':'))+'\n')
(root/'route-build-summary.json').write_text(json.dumps({'routeCount':len(allroutes),'sitemaps':len(files)}))
print(f'Prepared {len(allroutes):,} readable election routes in {len(files)} sitemap files.')

from court_routes import write_courts
write_courts(root, origin, index['states'], ns)

# Standalone state overview landing pages, using the existing explorer.
overview_template=(root/'states.html').read_text().replace('state-overview.js?v=state-tabs-2','state-overview.js?v=state-paths1')
overview_folder=root/'state/overview'
overview_folder.mkdir(parents=True,exist_ok=True)
pages=ET.parse(sitemaps/'pages.xml')
directory=[]
for code,item in sorted(index['states'].items(),key=lambda pair:pair[1]['name']):
 if code=='11':continue
 path='/state/overview/'+item['slug']
 name=escape(item['name'])
 title=name+' Election Results and State Government'
 description=f'Explore {name} election results, voting history and state government, with links to archived races and legislative information.'
 html=overview_template.replace(origin+'/states"',origin+path+'"').replace('href="/states#','href="'+path+'#')
 html=re.sub(r'<title>.*?</title>',lambda m:'<title>'+title+' · The Election Standard</title>',html,count=1)
 for attr,value in [('name="description"',description),('property="og:description"',description),('property="og:title"',title+' · The Election Standard')]:
  html=re.sub(r'(<meta '+attr+r' content=")[^"]*"',lambda m:m[1]+value+'"',html,count=1)
 html=html.replace('<h1>State Explorer</h1>','<h1>'+title+'</h1>',1)
 html=html.replace('<body ',f'<body data-overview-state="{code}" ',1)
 links=[]
 for office,meta in index['offices'].items():
  years=[y for y in meta['years'] if code in meta['states'][str(y)]]
  if years:
   y=max(years)
   links.append(f'<li><a href="/{office}/{y}/{item["slug"]}">{name} {y} {office} results</a></li>')
 html=html.replace('</main>','<section class="route-directory"><h2>Explore '+name+' election records</h2><ul>'+''.join(links)+'</ul><a href="/states">Browse all states</a></section></main>',1)
 (overview_folder/(item['slug']+'.html')).write_text(html)
 directory.append(f'<li><a href="{path}">{name}</a></li>')
 ET.SubElement(ET.SubElement(pages.getroot(),ns+'url'),ns+'loc').text=origin+path
(root/'states.html').write_text(overview_template.replace('</main>','<section class="route-directory"><h2>State election profiles</h2><ul>'+''.join(directory)+'</ul></section></main>',1))
pages.write(sitemaps/'pages.xml',encoding='utf-8',xml_declaration=True)

