"""Build a reviewed 119th Congress snapshot from a local source cache.

Run with congress-legislators checkout (869220c8d07fd1edbe61c100219e636d08aa97a8)
and a directory of FEC candidate_summary_YEAR.csv saved as YEAR.csv and the
official XML for each archived roll (houseNUMBER.xml or senateNUMBER.xml).
Portraits are separately resized public-domain unitedstates/images files.
"""
from pathlib import Path
import csv, json, re, sys, unicodedata, yaml
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime

repo, cache = map(Path, sys.argv[1:])
def load(name):
    return yaml.load((repo / (name + '.yaml')).read_text(), Loader=yaml.SafeLoader)
def key(text):
    return re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFKD', text).encode('ascii','ignore').decode().lower()).strip('-')
states = {v[0]:k for k,v in json.load(open('public/data/states.json')).items()}
committees = defaultdict(list)
membership = load('committee-membership-current')
for c in load('committees-current'):
    for m in membership.get(c['thomas_id'], []):
        committees[m['bioguide']].append(c['name'] + (' · '+m['title'] if m.get('title') else ''))
cycles = {}
for year in [2020,2022,2024,2026]:
    with (cache / f'{year}.csv').open(encoding='latin1') as f:
        cycles[year] = {r['Cand_Id']:r for r in csv.DictReader(f)}
rolls = {}
archive = json.load(open('content/candidate-roll-archive.json'))['sessions']
for chamber in ['house','senate']:
    for row in archive[chamber+'-2026']['rows'][:12]:
        n = row['number']
        root = ET.parse(cache / f'{chamber}{n}.xml').getroot()
        assert root.findtext('.//congress') == '119'
        if chamber == 'house':
            assert int(root.findtext('.//rollcall-num')) == n and root.findtext('.//session')=='2nd'
            votes = {v.find('legislator').get('name-id'):v.findtext('vote') for v in root.findall('vote-data/recorded-vote')}
        else:
            assert int(root.findtext('vote_number')) == n and root.findtext('session')=='2'
            votes = {v.findtext('lis_member_id'):v.findtext('vote_cast') for v in root.findall('members/member')}
        rolls[chamber+str(n)] = {**{k:row[k] for k in ['date','title','question','url','outcome']},'votes':votes}
people = []
aliases = []
for m in load('legislators-current'):
    terms = m['terms']
    t = terms[-1]
    st = t['state']
    # Clerk vacancy, CA-34, December 3, 2026 (clerk.house.gov/Members/ViewVacancies).
    if m['id']['bioguide']=='G000585':continue
    if st not in states or st in ['DC','WA']:continue
    assert str(t['start']) <= '2026-12-20' < str(t['end'])
    office = 'house' if t['type']=='rep' else 'senate'
    ids, name = m['id'], m['name']
    bio = ids['bioguide']
    full = name['official_full']
    slug = key(full)
    reviewed = {
        'Gilbert Ray Cisneros, Jr.':'Gil Cisneros', 'Nicholas J. Begich III':'Nick Begich',
        'Abraham J. Hamadeh':'Abraham Abe Hamadeh', 'Johnny Olszewski, Jr.':'John Johnny O Olszewski',
        'Robert F. Onder, Jr.':'Bob Onder', 'Herbert C. Conaway, Jr.':'Herb Conaway',
        'Robert P. Bresnahan, Jr.':'Rob Bresnahan', 'Elizabeth Warren':'Elizabeth Ann Warren'
    }
    names = [full, reviewed.get(full,full)]
    for first in [name['first'],name.get('nickname')]:
        if first:
            names.extend([first+' '+name['last'],first+' '+name.get('middle','')+' '+name['last']])
    aliases.append([states[st],office,slug,list(dict.fromkeys(' '.join(s.split()) for s in names))])
    finance = []
    for year, rows in cycles.items():
        found = [rows[i] for i in ids.get('fec',[]) if i in rows and i.startswith(office[0].upper()) and rows[i]['Cand_Office_St']==st and rows[i]['Coverage_End_Date']]
        if len(found)!=1:continue
        r = found[0]
        end = datetime.strptime(r['Coverage_End_Date'],'%m/%d/%Y').date().isoformat()
        assert end<='2026-12-20'
        finance.append([year,r['Cand_Id'],end,*[float(r[k]) if r[k] else None for k in ['Total_Receipt','Total_Disbursement','Cash_On_Hand_COP','Individual_Contribution','Other_Committee_Contribution']]])
    people.append(dict(name=full,slug=slug,id=bio,code=states[st],office=office,party=t['party'][0],
        district=t.get('district'),start=str(t['start']),phone=t.get('phone'),address=t.get('address'),url=t.get('url'),
        committees=committees[bio],finance=finance,
        service=[[typ,min(str(x['start']) for x in terms if x['type']==typ),sum(x['type']==typ for x in terms)] for typ in sorted(set(x['type'] for x in terms))],
        votes={k:v['votes'][bio if office=='house' else ids.get('lis')] for k,v in rolls.items() if k.startswith(office) and (bio if office=='house' else ids.get('lis')) in v['votes'] and v['date']>=str(t['start'])}))
for v in rolls.values():del v['votes']
assert len(set(p['slug'] for p in people))==len(people)
Path('content/national-profiles.json').write_text(json.dumps(dict(asOf='2026-12-20',people=people,rolls=rolls),ensure_ascii=False,separators=(',',':')))
Path('public/national-identities.js').write_text('export default '+json.dumps(aliases,ensure_ascii=False)+';\n')
