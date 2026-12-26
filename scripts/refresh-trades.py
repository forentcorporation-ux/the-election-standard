"""Daily supplemental filings. Retain prior data on source errors."""
import csv, datetime as dt, gzip, io, json, re, subprocess, sys, unicodedata, zipfile
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError, URLError
from time import sleep

out = Path('content/trading')
today = dt.datetime.now(dt.timezone.utc).date()
clerk = 'https://disclosures-clerk.house.gov/public_disc/'
senate_url = 'https://raw.githubusercontent.com/LuxAlgo/market-trackers-data/main/congress/trades/snapshot.json.gz'
states = json.loads(Path('public/data/states.json').read_text())
people = json.loads(Path('content/national-profiles.json').read_text())['people']
aliases = {slug:names for _,_,slug,names in json.loads(Path('public/national-identities.js').read_text().split('export default ')[1].strip().rstrip(';'))}
for slug, bio, _, party, district, *_ in json.loads(Path('content/candidate-profiles.json').read_text())['members']:
    names = re.search(r"\['"+re.escape(slug)+r"',(.*?)\]", Path('public/candidate-profile-links.js').read_text())[1]
    office, *aliases[slug] = re.findall(r"'([^']+)'", names)
    people.append(dict(slug=slug,id=bio,office=office,code='53',district=district))
roster = {m['id']:m for m in people}

def download(url):
    for attempt in range(4):
        try:
            target=url
            if url==senate_url and attempt>=2:
                target=Request('https://api.github.com/repos/LuxAlgo/market-trackers-data/contents/congress/trades/snapshot.json.gz?ref=main',
                               headers={'Accept':'application/vnd.github.raw+json'})
            with urlopen(target,timeout=45) as f:
                data=f.read(30_000_001)
            break
        except (URLError,ConnectionError,TimeoutError) as exc:
            if attempt==3 or (isinstance(exc,HTTPError) and exc.code not in (408,429,500,502,503,504)):
                raise
            print('Temporary download failure, retrying:',exc)
            sleep(5*2**attempt)
    if len(data)>30_000_000:
        raise ValueError('oversize source')
    return data

def senate(rows):
    result = {}
    for row in rows:
        if row['chamber']!='senate' or row['assetType']!='stock' or not row['ticker']:
            continue
        p, member = row['provenance'], row['member']
        m = roster.get(member.get('bioguideId'))
        if not m or m['office']!='senate' or states[m['code']][0]!=member['state']:
            continue
        if p['needsReview'] or p['source']!='senate-efd' or p['sourceUrl']!='https://efdsearch.senate.gov/search/view/ptr/'+row['docId']+'/':
            continue
        if not re.fullmatch('[a-f0-9-]{36}',row['docId']) or not re.fullmatch('[A-Z.-]{1,8}',row['ticker']):
            continue
        if re.search(r'ETF|fund|iShares|Vanguard|First Trust|ActiveBeta|option|note |bond ',row['assetDescription'],re.I):
            continue
        low,high=row['amountRange']['min'],row['amountRange']['max']
        action={'buy':'Purchase','sell':'Sale','exchange':'Exchange'}.get(row['side'])
        if not action or not low or not high or not 0<low<high:
            continue
        if not '2025-01-03'<=row['transactedAt']<=row['filedAt']<=today.isoformat():
            continue
        result[row['id']]=dict(slug=m['slug'],asset=row['assetDescription']+' ('+row['ticker']+')',action=action,
            owner={'self':'Member','joint':'Joint','spouse':'Spouse','child':'Dependent child'}.get(row['owner'],'Unknown'),
            date=row['transactedAt'],filed=row['filedAt'],low=low,high=high,source=p['sourceUrl'])
    if not result:
        raise ValueError('no matched Senate disclosures')
    return result

def iso(s):
    return dt.datetime.strptime(s,'%m/%d/%Y').date().isoformat()

def parse(text,doc,seat,member,filed,url):
    if not all(s in text for s in ['Filing ID #'+doc,'State/District: '+seat,'Status: Member']):
        return []
    pattern=r'([^\n]{1,160}?)\s*\[ST\]\s+([PSE])(?:\s+\(partial\))?\s+(\d\d/\d\d/\d{4})\s+\d\d/\d\d/\d{4}\s+\$([\d,]+)\s*-\s*\$([\d,]+)'
    rows=[]
    for asset,side,date,lo,hi in re.findall(pattern,text):
        owner=re.match(r'^(SP|JT|DC)\s+',asset.strip())
        asset=re.sub(r'^(SP|JT|DC)\s+','',asset.strip())
        low,high=int(lo.replace(',','')),int(hi.replace(',',''))
        if not re.search(r'\([A-Z.-]{1,8}\)$',asset) or not 0<low<high or iso(date)>filed:
            continue
        rows.append(dict(slug=member['slug'],asset=asset,action={'P':'Purchase','S':'Sale','E':'Exchange'}[side],
            owner={'SP':'Spouse','JT':'Joint','DC':'Dependent child'}[owner[1]] if owner else 'Unknown',
            date=iso(date),filed=filed,low=low,high=high,source=url))
    return rows

def key(s):
    return re.sub('[^a-z]','',unicodedata.normalize('NFKD',s.lower()).encode('ascii','ignore').decode())

def house(old):
    # Retain only index signatures and dates outside the published archive.
    cache=Path('.trade-index/seen.json')
    seen=json.loads(cache.read_text()) if cache.exists() else {}
    cutoff=(today-dt.timedelta(days=14)).isoformat()
    seats={states[m['code']][0]+str(m['district']).zfill(2):m for m in people if m['office']=='house'}
    result=old.copy()
    for year in range(2026,today.year+1):
        with zipfile.ZipFile(io.BytesIO(download(clerk+'financial-pdfs/'+str(year)+'FD.zip'))) as z:
            data=z.read(str(year)+'FD.txt').decode('utf-8-sig')
        rows=csv.DictReader(io.StringIO(data),delimiter='\t')
        if not {'StateDst','DocID','FilingType','FilingDate','First','Last','Prefix'}<=set(rows.fieldnames or []):
            raise ValueError('unknown House filing format')
        for row in rows:
            doc,seat=row['DocID'],row['StateDst']
            if row['FilingType']!='P' or row['Prefix']!='Hon.' or not doc.isdigit() or seat not in seats:
                continue
            m=seats[seat]
            if not row['FilingDate'] or not row['First'] or not row['Last']:
                continue
            filed=iso(row['FilingDate'])
            if not '2026-11-01'<=filed<=today.isoformat():
                continue
            if not any(key(n.split()[0])==key(row['First'].split()[0]) and re.sub('(jr|sr|iii|ii|iv)$','',key(n)).endswith(key(row['Last'])) for n in aliases[m['slug']]):
                continue
            signature=[m['slug'],row['First'],row['Last'],seat,filed]
            prev=seen.get(doc)
            if prev and prev[0]==signature and prev[1]>cutoff and prev[2]==(doc in old):
                continue
            if not prev and doc in old and old[doc][0]['filed']==filed:
                seen[doc]=[signature,today.isoformat(),True]
                continue
            url=clerk+f'ptr-pdfs/{year}/{doc}.pdf'
            text=subprocess.run(['pdftotext','-raw','-','-'],input=download(url),capture_output=True,timeout=25,check=True).stdout.decode('utf8','replace')
            trades=parse(text,doc,seat,m,filed,url)
            if trades:
                result[doc]=trades
            elif doc in old:
                raise ValueError('Could not verify a previously parsed filing '+doc)
            if 'Filing ID #'+doc in text and 'State/District: '+seat in text:
                seen[doc]=[signature,today.isoformat(),bool(trades)]
    if not result:
        raise ValueError('no matched House trades')
    cache.parent.mkdir(exist_ok=True)
    cache.write_text(json.dumps(seen))
    return result

def publish(path,old,data):
    if data==old:
        print(path,'unchanged')
        return False
    path.write_text(json.dumps(dict(checked=today.isoformat(),records=data),sort_keys=True,indent=1)+'\n')
    return True

def additional_senate(rows,old):
    # Exact, curated aliases only. Do not match on a surname.
    names={key(m['name']):m['slug'] for m in people if m['office']=='senate' and 'name' in m}
    names.update({'amitchellmcconnelljr':'mitch-mcconnell','thomashtuberville':'tommy-tuberville',
        'davidhmccormick':'david-mccormick','rafaelecruz':'ted-cruz','shellymcapito':'shelley-moore-capito',
        'shelleymcapito':'shelley-moore-capito','christopheracoons':'christopher-a-coons'})
    result=old.copy()
    matched=0
    for row in rows:
        if row.get('chamber')!='Senate' or row.get('asset_type')!='Stock':continue
        slug=names.get(key(row['member']))
        symbol=row.get('ticker') or ''
        if slug not in aliases or not re.fullmatch('[A-Z][A-Z.-]{0,7}',symbol):continue
        if not re.fullmatch(r'https://efdsearch\.senate\.gov/search/view/ptr/[a-f0-9-]{36}/',row['source']):continue
        if re.search(r'ETF|Fund|iShares|Vanguard|First Trust|ActiveBeta|option|note |bond|Avantis|trust series',row['asset'],re.I):continue
        if symbol in ('GEM','SPYM','TPYP','DALCX','WWSYX','RNWGX','AVUV','JMBS','GIGB','HYBB'):continue
        band=re.fullmatch(r'\$([0-9,]+) - \$([0-9,]+)',row['amount'])
        action={'Sale (Full)':'Sale','Sale (Partial)':'Sale','Purchase':'Purchase','Exchange':'Exchange'}.get(row['tx_type'])
        if not band or not action:continue
        low,high=[int(x.replace(',','')) for x in band.groups()]
        date,filed=iso(row['tx_date']),iso(row['filed_date'])
        if not 0<low<high or not '2025-01-03'<=date<=filed<=today.isoformat():continue
        result[row['id']]=dict(slug=slug,asset=row['asset'][:150]+' ('+symbol+')',action=action,
            owner={'Self':'Member','Joint':'Joint','Spouse':'Spouse','Dependent Child':'Dependent child'}.get(row['owner'],'Unknown'),
            date=date,filed=filed,low=low,high=high,source=row['source'])
        matched+=1
    if not matched:raise ValueError('No matched supplemental Senate filings')
    return result

def main():
    out.mkdir(exist_ok=True)
    failed=[]
    for chamber in ['house','senate','senate-extra']:
        path=out/(chamber+'.json')
        old=json.loads(path.read_text())['records'] if path.exists() else {}
        try:
            if chamber=='house':
                data=house(old)
            elif chamber=='senate-extra':
                data=additional_senate(json.loads(download('https://raw.githubusercontent.com/TomasGSarubbi/congress-trades-data/main/data/transactions.json')),old)
            else:
                data=senate(json.loads(gzip.decompress(download(senate_url))))
                if set(old)-set(data):
                    raise ValueError('Senate coverage regressed')
            publish(path,old,data)
        except Exception as exc:
            print(chamber,exc)
            failed.append(chamber)
    if failed:
        sys.exit(2)

if __name__=='__main__':
    main()
