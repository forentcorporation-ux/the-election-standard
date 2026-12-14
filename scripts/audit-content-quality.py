"""Read-only audit of generated election catalogs and sitemap coverage."""
import json, collections, re, xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit
root=Path('dist'); data=root/'data'; routes=data/'routes'
def read(p): return json.loads(p.read_text())
index=read(routes/'index.json')
expected=set(); findings=collections.defaultdict(list); counts=collections.Counter()
def flag(kind,path,detail): findings[kind].append({'path':path,'detail':detail})
def check(path,total,rows,grouped=False):
    counts['data_checked']+=1
    if not isinstance(total,(int,float)) or total<=0: flag('no_positive_total',path,total)
    if not rows: flag('empty_candidate_table',path,'No rows')
    if len(rows)==1: flag('single_row_review',path,'May be uncontested or incomplete')
    if grouped: flag('party_grouped_review',path,'Party totals may be legitimate; do not infer candidate names')
    for name,votes in rows:
        if not name or not str(name).strip(): flag('missing_candidate_name',path,'Blank candidate label')
        if not isinstance(votes,(int,float)) or votes<0: flag('invalid_candidate_votes',path,str(name))
    if isinstance(total,(int,float)) and all(isinstance(v,(int,float)) for _,v in rows):
        if sum(v for _,v in rows)>total: flag('rows_exceed_total',path,'Check source denominator or tabulation round')
def add(path):
    counts['routes']+=1
    if path in expected: flag('duplicate_catalog_url',path,'Repeated canonical path')
    expected.add(path)
for office,meta in index['offices'].items():
    for year in meta['years']:
        cat=read(routes/f'{office}-{year}.json')
        archive=read(data/(f'{year}-state.json' if office=='presidential' else f'governor/{year}.json' if office=='governor' else f'congress/{office}-{year}.json'))
        house=read(data/f'congress/house-counties-{year}.json') if office=='house' else {}
        base=f'/{office}/{year}';add(base)
        if not cat['states']: flag('empty_national_directory',base,'No state routes')
        for code,state in cat['states'].items():
            path=base+'/'+state['slug'];add(path)
            raw=archive.get(code)
            if raw is None: flag('missing_state_data',path,code);continue
            if office=='presidential':
                check(path,raw[2],[('Republican',raw[0]),('Democratic',raw[1])])
                local=read(data/f'{year}-{code}.json'); localrows={r[0]:r for r in local['rows']}
            else:
                races=[raw] if office=='governor' else raw
                primary=next((r for r in races if not r.get('special') and r.get('round')!='First round'),None) or next((r for r in races if not r.get('special')),None) or (races[0] if races else {})
                regular=[r for r in races if not r.get('special')]
                selected=regular if office=='house' and len(regular)!=1 else [primary]
                rows=[];total=0
                for race in selected:
                    result=race.get('rankedChoice') or race
                    total+=result.get('total') or 0
                    rows.extend((c[0],c[3]) for c in result.get('candidates',[]) if len(c)>3)
                check(path,total,rows)
            seen_alias={}
            for aid,area in state['areas'].items():
                p=path+'/'+area['slug'];add(p)
                for alias in [area['slug'],*area.get('aliases',[])]:
                    if alias in seen_alias and seen_alias[alias]!=aid: flag('ambiguous_alias',path+'/'+alias,'Multiple reporting areas')
                    seen_alias[alias]=aid
                if office=='presidential':
                    r=localrows.get(aid)
                    if not r: flag('missing_local_data',p,aid);continue
                    check(p,r[4],[('Republican',r[2]),('Democratic',r[3])])
                else:
                    grouped=office=='house' and len(regular)!=1
                    race=regular[0] if office=='house' and len(regular)==1 else primary
                    votes=(house.get(code,{}) if grouped else race.get('counties',{})).get(aid)
                    if votes is None: flag('missing_local_data',p,aid);continue
                    check(p,sum(votes),[(str(i),v) for i,v in enumerate(votes)],grouped)
                    if not grouped and not race.get('candidates'): flag('missing_candidate_metadata',p,'No candidate metadata in source contest')
seen=set()
for shard in (root/'sitemaps').glob('*.xml'):
    for loc in ET.parse(shard).findall('.//{*}loc'):
        u=urlsplit(loc.text or '');p=u.path
        if p in seen: flag('duplicate_sitemap_url',p,shard.name)
        seen.add(p)
        if u.query or u.fragment: flag('noncanonical_sitemap_url',p,loc.text)
        if re.match(r'^/(presidential|senate|house|governor)/',p) and p not in expected: flag('unexpected_election_sitemap_url',p,shard.name)
for p in sorted(expected-seen): flag('missing_sitemap_url',p,'Catalog route absent from sitemap')
report={'scope':'Generated catalogs and source rows; not an HTTP crawl or rendered-content duplicate test','counts':dict(counts),'unique_routes':len(expected),'finding_counts':{k:len(v) for k,v in findings.items()},'findings':dict(findings),'recommendation':'Review flagged routes individually. No automatic removal, redirects or noindex changes.'}
target=root/'data'/'audit';target.mkdir(exist_ok=True)
(target/'content-quality.json').write_text(json.dumps(report,ensure_ascii=False,separators=(',',':')))
print('Content quality audit:',json.dumps({k:v for k,v in report.items() if k!='findings'}))
