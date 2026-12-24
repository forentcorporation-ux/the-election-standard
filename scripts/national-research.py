"""Offline build inputs. Run from repo root with a fresh, private scratch directory."""
import collections, concurrent.futures, csv, datetime as dt, importlib.util, json, os, re, sys, zipfile
import gzip, subprocess
from pathlib import Path
from urllib.request import urlopen
from shutil import copyfileobj
from decimal import Decimal
from xml.etree import ElementTree as ET
from time import sleep

cache=Path(sys.argv[1])
cache.mkdir(exist_ok=True,parents=True)
def read(p):return json.loads(Path(p).read_text())
members=read('content/national-profiles.json')['people']
def download(item):
    name,url=item
    path=cache/name
    if path.exists():return
    for attempt in range(3):
        try:
            with urlopen(url, timeout=100) as src, path.with_suffix('.part-'+path.suffix[1:]).open('wb') as dest:
                copyfileobj(src,dest)
            path.with_suffix('.part-'+path.suffix[1:]).replace(path)
            return
        except Exception:
            if attempt==2:raise
            sleep(2**attempt)
def batch(jobs):
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        list(pool.map(download,jobs))
def roll_files():
    for key,s in read('content/candidate-roll-archive.json')['sessions'].items():
        office,y=key.split('-')
        session=int(y)-2024
        for i in range(s['expected'],0,-1):
            url=f'https://clerk.house.gov/evs/{y}/roll{i:03}.xml' if office=='house' else f'https://www.senate.gov/legislative/LIS/roll_call_votes/vote119{session}/vote_119_{session}_{i:05}.xml'
            yield f'{office[0]}-{y}-{i}.xml',url
if sys.argv[2]=='rolls':batch(roll_files())
def module(name):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'))
    obj=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj
research=module('refresh-candidate-research')
donors=research.donors
base=research.base
def save(name,x):
    (cache/(name+'.json')).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')))
def load(name):return read(cache/(name+'.json'))
def targets(year):
    lookup={r[0]:r for r in donors.ziprows(cache/f'cn{year%100}.zip') if len(r)>9 and re.fullmatch('C[0-9]{8}',r[9])}
    states=read('public/data/states.json')
    result={}
    for m in members:
        ids=[a[1] for a in m['finance'] if a[0]==year or year==2026]
        if not ids:continue
        fec=ids[-1]
        if fec not in lookup:continue
        r=lookup[fec]
        if r[4]!=states[m['code']][0] or r[5]!=m['office'][0].upper():raise ValueError(fec)
        result[fec]=(m['slug'],r[9])
    assert len(set(c for _,c in result.values()))==len(result)
    return result
def geography():
    ids={c.encode():slug for slug,c in targets(2026).values()}
    amounts=collections.defaultdict(collections.Counter)
    with zipfile.ZipFile(cache/'indiv26.zip') as z,z.open('itcont.txt') as rows:
        for raw in rows:
            if raw[:9] not in ids:continue
            r=raw.rstrip().split(b'|')
            if len(r)<21 or r[5] not in (b'15',b'15E') or r[6]!=b'IND' or r[18].strip():continue
            if not re.fullmatch(b'[A-Z]{2}',r[9]) or r[13][-4:] not in (b'2025',b'2026'):continue
            amounts[ids[r[0]]][r[9].decode()]+=int(r[14])
    save('geo',amounts)
if sys.argv[2]=='geo':geography()
def pac(year):
    y=year%100
    roster=targets(year)
    print(year,len(roster),flush=True)
    groups=donors.aggregate(cache/f'pas2{y}.zip',cache/f'cm{y}.zip',roster,cache/f'oth{y}.zip',year)
    if year!=2026:
        groups={slug:sum(max(0,r['amount']-r['refund']) for r in rows if r['committeeType'] in ('Q','N','V','W') and r['organizationType']=='C') for slug,rows in groups.items() if rows and all(r['committeeType'] for r in rows)}
    save('pac'+str(year),groups)
if sys.argv[2]=='pac':
    for y in [2026,2024,2022,2020]:pac(y)
def filings():
    import unicodedata,io
    def key(s):
        return re.sub('[^a-z]','',unicodedata.normalize('NFKD',s.lower()).encode('ascii','ignore').decode())
    aliases=json.loads(Path('public/national-identities.js').read_text().split('export default ')[1].strip().rstrip(';'))
    lookup={slug:names for _,_,slug,names in aliases}
    states=read('public/data/states.json')
    seats={states[m['code']][0]+str(m['district']).zfill(2):m for m in members if m['office']=='house'}
    records=collections.defaultdict(list)
    for year in [2025,2026]:
        with zipfile.ZipFile(cache/f'{year}.zip') as z:
            rows=csv.DictReader(io.StringIO(z.read(f'{year}FD.txt').decode('utf-8-sig',errors='replace')),delimiter='\t')
            for row in rows:
                m=seats.get(row['StateDst'])
                if not m or row['Prefix']!='Hon.' or not row['FilingDate']:continue
                slug=m['slug']
                if not any(re.sub(r'(jr|sr|iii|ii|iv)$','',key(name)).endswith(key(row['Last'])) and key(row['First'])[:1]==key(name)[:1] for name in lookup[slug]):continue
                kind=row['FilingType']
                if kind not in ('O','P','A') or (year!=2025 and kind!='P'):continue
                filed=base.day(row['FilingDate'],'%m/%d/%Y')
                doc=row['DocID']
                if not doc.isdigit() or filed<m['start']:continue
                url=f'https://disclosures-clerk.house.gov/public_disc/{"ptr" if kind=="P" else "financial"}-pdfs/{year}/{doc}.pdf'
                records[slug].append(dict(kind=kind,filed=filed,id=doc,url=url))
    return records
if sys.argv[2]=='index':save('index',filings())
BILLS='hr s hres sres hconres sconres hjres sjres'.split()
def bills():
    table={m['id']:dict(sponsored=0,cosponsored=0,enacted=0,recent=[],examples=[]) for m in members}
    for typ in BILLS:
        with zipfile.ZipFile(cache/f'BILLSTATUS-119-{typ}.zip') as z:
            for name in z.namelist():
                if not name.endswith('.xml'):continue
                b=ET.fromstring(z.read(name)).find('bill')
                assert b.findtext('congress')=='119' and b.findtext('type').lower()==typ
                date=b.findtext('introducedDate')
                s=b.find('sponsors/item')
                if s is None:continue
                author=s.findtext('bioguideId')
                info=table.get(author)
                if info is not None:
                    info['sponsored']+=1
                    info['enacted']+=int(b.find('laws/item') is not None)
                    url=b.findtext('legislationUrl') or ''
                    if url.startswith('https://www.congress.gov/bill/') and date:
                        info['examples'].append([date,typ.upper()+' '+b.findtext('number'),b.findtext('title'),url,b.findtext('latestAction/text')])
                for c in b.findall('cosponsors/item'):
                    info=table.get(c.findtext('bioguideId'))
                    if info is None or c.findtext('sponsorshipWithdrawnDate'):continue
                    info['cosponsored']+=1
                    if date and c.findtext('party') in ('D','R') and s.findtext('party') in ('D','R'):
                        info['recent'].append((date,name,s.findtext('party')!=c.findtext('party')))
    for v in table.values():
        recent=sorted(v.pop('recent'),reverse=True)[:10]
        v.update(crossPartySample=len(recent),crossParty=sum(r[-1] for r in recent),examples=sorted(v['examples'],reverse=True)[:5])
    save('bills',table)
if sys.argv[2]=='bills':bills()
def filedate(name):
    with zipfile.ZipFile(cache/name) as z:return dt.date(*z.infolist()[0].date_time[:3]).isoformat()
def finance():
    roster=targets(2026)
    summary={r['Cand_Id']:r for r in csv.DictReader((cache/'candidate_summary_2026.csv').open(encoding='latin1'))}
    web={r[0]:r for r in donors.ziprows(cache/'weball26.zip') if len(r)>=30}
    master={r[0]:r[1] for r in donors.ziprows(cache/'cm26.zip')}
    groups=load('pac2026')
    geo=load('geo')
    historical={y:load('pac'+str(y)) for y in [2020,2022,2024]}
    dates=dict(fileDate=filedate('pas226.zip'),classificationDate=filedate('cm26.zip'),refundDate=filedate('oth26.zip'))
    outside=collections.defaultdict(collections.Counter)
    chosen={}
    for r in donors.ziprows(cache/'pas226.zip'):
        if len(r)<22 or r[16] not in roster or r[5] not in ('24A','24E') or not r[17]:continue
        key=r[0],r[17]
        if key not in chosen or int(r[18] or 0)>int(chosen[key][18] or 0):chosen[key]=r
    for r in chosen.values():
        if r[19].strip() or r[13][-4:] not in ('2025','2026'):continue
        outside[r[16]][(r[0],'S' if r[5]=='24E' else 'O')]+=Decimal(r[14])
    states={v[0]:v[1] for v in read('public/data/states.json').values()}
    result={}
    for fec,(slug,cid) in roster.items():
        source=f'https://www.fec.gov/data/candidate/{fec}/?cycle=2026'
        f=dict(committee=cid,fec=fec,source=source)
        row=summary.get(fec)
        if row and row['Coverage_End_Date'] and row['Coverage_Start_Date']:
            try:
                totals={k:base.amount(row[v[0]]) for k,v in base.MONEY.items()}
                start,end=[base.day(row[k],'%m/%d/%Y') for k in ('Coverage_Start_Date','Coverage_End_Date')]
                if '2025-01-01'<=start<=end<='2026-12-31' and sum(round(totals[k]*100) for k in list(base.MONEY)[3:])<=round(totals['receipts']*100):
                    f.update(totals,**{'from':start,'to':end})
            except ValueError:pass
        w=web.get(fec)
        if 'to' not in f and w and w[27]:
            end=base.day(w[27],'%m/%d/%Y')
            if '2025-01-01'<=end<='2026-12-31':
                f.update(receipts=float(w[5]),spending=float(w[7]),cash=float(w[10]),individual=float(w[17]),otherCommittee=float(w[25]),to=end)
        if groups[slug]:
            f['donors']=dict(**dates,coverage='full-processed-pas2',cycle=2026,entries=groups[slug])
        entries=[dict(code=k,state=states[k],amount=v) for k,v in sorted(geo.get(slug,{}).items(),key=lambda kv:-kv[1]) if k in states and v>0]
        if entries:f['geography']=dict(entries=entries,retrieved=filedate('indiv26.zip'),bulk=True)
        f['outside']=dict(entries=[dict(id=k,name=master.get(k,k),direction=d,amount=float(v)) for (k,d),v in outside[fec].most_common() if v>0])
        f['historical']={y:a[slug] for y,a in historical.items() if slug in a}
        result[slug]=f
    save('finance',result)
if sys.argv[2]=='finance':finance()
def roll_data(incremental=False):
    roster=[(m['slug'],m['id'],None,None,m['district']) for m in members]
    base.SENATE_IDS.update(read('content/national-senate-ids.json'))
    archive={}
    for key,session in read('content/candidate-roll-archive.json')['sessions'].items():
        office,year=key.split('-')
        prior={}
        expected=session['expected']
        if incremental:
            previous=unpack(key)
            prior={v['number']:v for v in previous['rows']}
            expected=max(expected,previous['expected'])
            if year=='2026':
                if office=='house':
                    index=base.fetch(cache,'house-index.html',base.HOUSE_INDEX,limit=10_000_000)
                    latest=base.house_window(index.read_text(),2026)[0]
                else:
                    index=base.fetch(cache,'senate-index.xml',base.SENATE_INDEX,limit=10_000_000)
                    root=ET.parse(index).getroot()
                    if root.findtext('congress')!='119' or root.findtext('session')!='2':
                        raise ValueError('Wrong Senate index')
                    latest=max(int(v.findtext('vote_number')) for v in root.findall('votes/vote'))
                if latest<expected or latest>5000:raise ValueError('Invalid roll count '+key)
                expected=latest
        rows=[]
        for n in range(expected,0,-1):
            if n in prior and (year=='2025' or n<=expected-4):
                rows.append(prior[n])
                continue
            path=cache/f'{office[0]}-{year}-{n}.xml'
            vote=research.official_roll(cache,office,int(year),n,roster)
            if len(vote['votes'])<(350 if office=='house' else 75):raise ValueError(key+str(n))
            # Store only exceptions to the snapshot party, including midterm switches.
            xml=ET.parse(path)
            affiliations={v.get('name-id'):v.get('party') for v in xml.findall('.//legislator')} if office=='house' else {v.findtext('lis_member_id'):v.findtext('party') for v in xml.findall('.//member')}
            vote['affiliations']={m['slug']:affiliations.get(base.SENATE_IDS.get(m['id'],m['id'])) or '?' for m in members if m['slug'] in vote['votes'] and affiliations.get(base.SENATE_IDS.get(m['id'],m['id']))!=m['party']}
            rows.append(vote)
        archive[key]=dict(expected=expected,rows=rows)
    save('votes',dict(sessions=archive))
if sys.argv[2]=='votes':roll_data()
def parse_report(r,seat):
    import subprocess
    doc=cache/(r['id']+'.pdf')
    if not doc.exists():return ''
    raw=subprocess.run(['pdftotext','-raw',str(doc),'-'],capture_output=True,timeout=25).stdout.decode('utf8',errors='replace')
    if 'Filing ID #'+r['id'] not in raw or 'State/District: '+seat not in raw or 'Status: Member' not in raw:return ''
    return raw
band=r'\$([\d,]+)\s*-\s*\$([\d,]+)'
def bounds(match):
    a,b=[int(x.replace(',','')) for x in match.groups()[-2:]]
    return dict(low=a,high=b) if 0<a<b<=50000000 else None
def aggregate_bands(rows):
    return dict(count=len(rows),low=sum(x['low'] for x in rows),high=sum(x['high'] for x in rows)) if rows else None
def security_name(name):
    # Wrapped company names may leave just the reported symbol.
    if re.fullmatch(r'\([A-Z.\-]{1,8}\)',name):return 'Ticker '+name[1:-1]
    return name
def personal():
    index=filings()
    result={}
    states=read('public/data/states.json')
    for m in members:
        slug=m['slug']
        if slug not in index:continue
        seat=states[m['code']][0]+str(m['district']).zfill(2)
        docs=sorted({r['id']:r for r in index[slug]}.values(),key=lambda r:r['filed'],reverse=True)
        reports=[r for r in docs if r['kind']=='P']
        annual=next((r for r in docs if r['kind']=='O'),None)
        record=dict(ptrReports=reports,transactions=[],filings=[r for r in docs if r['kind']!='P'])
        result[slug]=record
        for r in reports:
            text=parse_report(r,seat)
            for hit in re.finditer(r'([^\n]{1,120}?)\s*\[ST\]\s+([PSE])(?:\s+\(partial\))?\s+(\d\d/\d\d/\d{4})\s+\d\d/\d\d/\d{4}\s+'+band,text):
                name,action,date=hit.groups()[:3]
                name=re.sub(r'^(SP|JT|DC) ','',name.strip())
                if not re.search(r'\([A-Z.\-]{1,8}\)$',name) or not bounds(hit):continue
                day=base.day(date,'%m/%d/%Y')
                if day>r['filed']:continue
                record['transactions'].append(dict(asset=security_name(name),action={'P':'Purchase','S':'Sale','E':'Exchange'}[action],date=day,source=r['url'],filed=r['filed'],**bounds(hit)))
        record['transactions'].sort(key=lambda x:x['date'],reverse=True)
        if not annual or any(r['kind']=='A' for r in docs):continue
        text=parse_report(annual,seat)
        if 'Filing Year: 2025' not in text or 'Filing Type: Annual Report' not in text or 'S A:' not in text:continue
        section=re.split(r'\nS [B-I]:',text.split('S A:',1)[1])[0]
        liabilities=text.split('S D:')[-1].split('S E:')[0] if 'S D:' in text and 'S E:' in text else ''
        assets=[bounds(x) for x in re.finditer(r'\[[A-Z]{2}\]\s+(?:(?:SP|JT|DC)\s+)?'+band,section) if bounds(x)]
        debt=[bounds(x) for x in re.finditer(band,liabilities) if bounds(x)]
        stocks=[]
        for x in re.finditer(r'([^\n]{1,150}?)\s*\[ST\]\s+(?:(SP|JT|DC)\s+)?'+band,section):
            name=x[1].strip()
            if not bounds(x) or not re.search(r'\([A-Z.\-]{1,8}\)$',name):continue
            stocks.append(dict(name=security_name(name),owner={'SP':'Spouse','JT':'Joint','DC':'Dependent child',None:'Member'}[x[2]],**bounds(x)))
        record['annual']=dict(year=2025,filed=annual['filed'],source=annual['url'],assets=aggregate_bands(assets),liabilities=aggregate_bands(debt),major=sorted(stocks,key=lambda x:-x['high'])[:5])
        # Only show a range for reports where every marked stock has a bounded row.
        if stocks and len(stocks)==section.count('[ST]'):
            record['stock']=dict(year=2025,filed=annual['filed'],source=annual['url'],review='primary',holdings=stocks,automated=True)
    save('personal',result)
if sys.argv[2]=='personal':personal()
def publish():
    import gzip
    out=Path('content/national-research')
    out.mkdir(exist_ok=True)
    data=load('finance')
    personal_data=load('personal')
    bill_data=load('bills')
    archive=load('votes')
    by_state=collections.defaultdict(dict)
    def write(name,value):
        encoded=json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
        (out/(name+'.json.gz')).write_bytes(gzip.compress(encoded,compresslevel=6,mtime=0))
    for m in members:
        slug=m['slug']
        by_state[m['code']][slug]=dict(finance=data.get(slug),personal=personal_data.get(slug,{}),legislative=bill_data[m['id']])
    assert len(by_state)==49 and len(data)>=510 and len(personal_data)>=380
    for code,group in by_state.items():write(code,group)
    for key,session in archive['sessions'].items():write(key,session)
    save_date=filedate('pas226.zip')
    (out/'snapshot.json').write_text(json.dumps(dict(asOf=save_date,sessions=list(archive['sessions'])),indent=2)+'\n')
if sys.argv[2]=='publish':publish()
OUT=Path('content/national-research')
def unpack(key):
    return json.loads(gzip.decompress((OUT/(key+'.json.gz')).read_bytes()))

def store_group(key, data):
    raw=json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode()
    path=OUT/(key+'.json.gz')
    tmp=path.with_suffix('.tmp')
    tmp.write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
    tmp.replace(path)

def refresh_finance():
    files=['cn26.zip','cm26.zip','pas226.zip','oth26.zip','indiv26.zip','weball26.zip','candidate_summary_2026.csv']
    batch([(f,'https://www.fec.gov/files/bulk-downloads/2026/'+f) for f in files])
    for year in (2020,2022,2024):
        y=year%100
        batch([(s+str(y)+'.zip',f'https://www.fec.gov/files/bulk-downloads/{year}/{s}{y}.zip') for s in ['cn','cm','pas2','oth']])
        pac(year)
    pac(2026)
    geography()
    finance()

def refresh_bills():
    batch([(f'BILLSTATUS-119-{t}.zip',f'https://www.govinfo.gov/bulkdata/BILLSTATUS/119/{t}/BILLSTATUS-119-{t}.zip') for t in BILLS])
    bills()

def refresh_personal():
    batch([(f'{y}.zip',f'https://disclosures-clerk.house.gov/public_disc/financial-pdfs/{y}FD.zip') for y in [2025,2026]])
    batch(sorted({(r['id']+'.pdf',r['url']) for docs in filings().values() for r in docs if r['kind']!='A'}))
    personal()
def apply_source(source):
    snapshot=read(OUT/'snapshot.json')
    if source=='votes':
        sessions=load('votes')['sessions']
        if set(sessions)!=set(snapshot['sessions']):raise ValueError('Missing session')
        for key,session in sessions.items():
            if session['expected']<unpack(key)['expected'] or [v['number'] for v in session['rows']]!=list(range(session['expected'],0,-1)):
                raise ValueError('Incomplete session '+key)
        for key,session in sessions.items():
            if session!=unpack(key):store_group(key,session)
        return
    data=load(source)
    field='legislative' if source=='bills' else source
    if source=='finance':
        date=filedate('pas226.zip')
        if date<snapshot['asOf'] or len(data)<510:raise ValueError('Finance coverage regressed')
        snapshot['asOf']=date
    if source=='personal' and len(data)<380:raise ValueError('Disclosure coverage incomplete')
    if source=='bills' and not any(v['sponsored'] for v in data.values()):raise ValueError('Empty bills')
    groups={code:unpack(code) for code in {m['code'] for m in members}}
    if len(groups)!=49:raise ValueError('Roster mismatch')
    changed=set()
    for m in members:
        record=groups[m['code']][m['slug']]
        old=record[field]
        new=data.get(m['id'] if source=='bills' else m['slug'])
        if new is None:
            if old or source=='bills':raise ValueError('Missing record '+m['slug'])
            continue
        if old and source=='finance':
            if new.get('to','')<old.get('to','') or any(k in old and k not in new for k in ('donors','geography')):
                raise ValueError('Finance regression '+m['slug'])
        if old and source=='personal':
            for key in ('ptrReports','filings'):
                if not {v['id'] for v in old.get(key,[])}.issubset(v['id'] for v in new[key]):
                    raise ValueError('Missing filing '+m['slug'])
        if new!=old:
            changed.add(m['code'])
            record[field]=new
    for code in sorted(changed):store_group(code,groups[code])
    if source=='finance':
        (OUT/'snapshot.json').write_text(json.dumps(snapshot,indent=2)+chr(10))

sources={'finance':refresh_finance,'bills':refresh_bills,'personal':refresh_personal,'votes':lambda:roll_data(True)}
def refresh():
    if dt.date.today()>=dt.date(2027,1,3):
        raise SystemExit('Review the next Congress before updating the archive.')
    failed=[]
    for name,minutes in [('finance',35),('bills',15),('personal',25),('votes',10)]:
        print('Checking',name,flush=True)
        try:
            subprocess.run([sys.executable,__file__,str(cache),'source',name],timeout=minutes*60,check=True)
            apply_source(name)
            status='verified'
        except (subprocess.SubprocessError,ValueError,KeyError) as error:
            failed.append(name)
            status='failed validation or download: '+str(error)
        print(name,status,flush=True)
        if os.getenv('GITHUB_STEP_SUMMARY'):
            with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as summary:
                print('-',name,status,file=summary)
    if failed:raise SystemExit(2)

if sys.argv[2]=='source':sources[sys.argv[3]]()
if sys.argv[2]=='refresh':refresh()
