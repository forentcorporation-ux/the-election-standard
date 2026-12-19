"""Refresh only aggregate/public committee datasets. Run from repository root.
Usage: python scripts/refresh-candidate-donors.py --cache /tmp/tes-fec
Use a fresh cache directory to refresh data; existing files are reused. Optional FEC_API_KEY improves quota for geographic data. No individual records are retained.
"""
import argparse, collections, datetime as dt, json, os, pathlib, re, subprocess, zipfile
from decimal import Decimal
ROOT=pathlib.Path(__file__).resolve().parent.parent
SOURCE=ROOT/'content/candidate-finance.json'
ROSTER=ROOT/'content/candidate-profiles.json'
PAS='https://www.fec.gov/files/bulk-downloads/2026/pas226.zip'
CM='https://www.fec.gov/files/bulk-downloads/2026/cm26.zip'
OTH='https://www.fec.gov/files/bulk-downloads/2026/oth26.zip'
def get(cache,name,url):
 p=cache/name
 if not p.exists():
  tmp=p.with_suffix('.download')
  subprocess.run(['curl','-fsSL','--max-time','120',url,'-o',str(tmp)],check=True)
  tmp.replace(p)
 return p
def ziprows(path):
 with zipfile.ZipFile(path) as z:
  member=z.infolist()[0]
  with z.open(member) as f:
   for raw in f:
    yield raw.decode('utf-8',errors='replace').rstrip('\r\n').split('|')
def refund_totals(oth,roster,cycle=2026):
 # Campaign-reported committee refunds from the same processed FEC cycle.
 # Match filer and recipient IDs, keep distinct transaction IDs, and apply
 # signed corrections. Skip unmatched IDs; never offset another donor's gift.
 targets={committee:slug for slug,committee in roster.values()}
 ids={id.encode() for id in targets}
 chosen={}
 with zipfile.ZipFile(oth) as z:
  with z.open(z.infolist()[0]) as raw_rows:
   for raw in raw_rows:
    if raw[:9] not in ids:continue
    r=raw.decode('utf-8',errors='replace').rstrip('\r\n').split('|')
    if len(r)<21 or not re.fullmatch(r'C\d{8}',r[15]) or not r[16]:continue
    # OTH omits CAND_ID, so transaction and filing IDs are one column earlier.
    key=(r[0],r[16])
    rev=int(r[17] or '0')
    if key not in chosen or rev>chosen[key][0]:chosen[key]=(rev,r)
 sums=collections.defaultdict(lambda:collections.defaultdict(Decimal))
 for _,r in chosen.values():
  if r[5]!='22Z' or r[18].strip():continue
  try:
   date=dt.datetime.strptime(r[13],'%m%d%Y').date()
   if dt.date(cycle-1,1,1)<=date<=dt.date(cycle,12,31):
    sums[targets[r[0]]][r[15]]+=Decimal(r[14])
  except (ValueError,ArithmeticError):continue
 return sums

def aggregate(pas,cm,roster,oth,cycle=2026):
 committees={r[0]:r for r in ziprows(cm) if len(r)>=14}
 # PAS2 contains processed donor-side transaction records. Limit to direct
 # contribution code 24K, matched destination candidate AND principal committee.
 # Exclude memo records, independent expenditures, earmarks and unrelated transfers.
 targets={id:row[0] for id,row in roster.items()}
 chosen={}
 for r in ziprows(pas):
  if len(r)<22 or r[16] not in targets:continue
  slug=targets[r[16]]
  if r[15]!=roster[r[16]][1] or not r[17]:continue
  if r[0]==r[15] or not re.fullmatch(r'C\d{8}',r[0]):continue
  key=(r[0],r[17])
  rev=int(r[18] or '0')
  if key not in chosen or rev>chosen[key][0]:chosen[key]=(rev,slug,r)
 sums=collections.defaultdict(lambda:collections.defaultdict(Decimal))
 for _,slug,r in chosen.values():
  if r[5]!='24K' or r[19].strip():continue
  try:
   date=dt.datetime.strptime(r[13],'%m%d%Y').date()
   if not dt.date(cycle-1,1,1)<=date<=dt.date(cycle,12,31):continue
   sums[slug][r[0]]+=Decimal(r[14])
  except (ValueError,ArithmeticError):continue
 refunds=refund_totals(oth,roster,cycle)
 result={}
 for slug,committee in roster.values():
  rows=[]
  for id,amount in sorted(sums[slug].items(),key=lambda pair:(-pair[1],pair[0])):
   if amount<=0:continue
   c=committees.get(id)
   # Preserve FEC classification exactly, without guessing from committee names.
   rows.append({'id':id,'name':c[1] if c else id,'amount':float(amount),
                'committeeType':c[9] if c else None,'organizationType':c[12] if c else None,
                'refund':float(max(Decimal(0),refunds[slug].get(id,Decimal(0))))})
  result[slug]=rows
 return result
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--cache',type=pathlib.Path,default=ROOT/'cache/fec');parser.add_argument('--geo',action='store_true',help='Fetch aggregate state totals if not cached; requires FEC_API_KEY or DEMO_KEY quota');a=parser.parse_args()
 a.cache.mkdir(parents=True,exist_ok=True)
 seed=json.loads(SOURCE.read_text());profiles=json.loads(ROSTER.read_text())
 roster={r[2]:(r[0],seed['members'][r[0]]['committee']) for r in profiles['members']}
 pas=get(a.cache,'pas226.zip',PAS);cm=get(a.cache,'cm26.zip',CM);oth=get(a.cache,'oth26.zip',OTH)
 tops=aggregate(pas,cm,roster,oth)
 with zipfile.ZipFile(pas) as z: filedate=dt.date(*z.infolist()[0].date_time[:3]).isoformat()
 with zipfile.ZipFile(oth) as z: refunddate=dt.date(*z.infolist()[0].date_time[:3]).isoformat()
 with zipfile.ZipFile(cm) as z: cmdate=dt.date(*z.infolist()[0].date_time[:3]).isoformat()
 for slug,committee in roster.values():
  f=seed['members'][slug]
  f['donors']={'cycle':2026,'fileDate':filedate,'classificationDate':cmdate,'refundDate':refunddate,'coverage':'full-processed-pas2','entries':tops[slug]}
  path=a.cache/f'{committee}-state.json'
  if a.geo and not path.exists():
   from urllib.parse import urlencode
   query=urlencode({'api_key':os.getenv('FEC_API_KEY','DEMO_KEY'),'committee_id':committee,'cycle':2026,'per_page':100,'sort':'-total'})
   try:get(a.cache,path.name,'https://api.open.fec.gov/v1/schedules/schedule_a/by_state/?'+query)
   except subprocess.CalledProcessError:print(slug,'state API unavailable; retaining existing snapshot')
  if path.exists():
   d=json.loads(path.read_text())
   rows=d.get('results',[])
   if rows and d.get('pagination',{}).get('pages')==1:
    states=[{'state':r['state_full'] or r['state'],'code':r['state'],'amount':r['total'],'count':r['count']} for r in rows if r.get('state') and r.get('total',0)>0 and r.get('cycle')==2026 and r.get('committee_id')==committee]
    if states:f['geography']={'cycle':2026,'retrieved':dt.datetime.fromtimestamp(path.stat().st_mtime,dt.timezone.utc).date().isoformat(),'entries':sorted(states,key=lambda r:-r['amount'])}
 seed['donorSource']=PAS;seed['committeeSource']=CM;seed['refundSource']=OTH
 encoded=json.dumps(seed,indent=2)
 # Compact the repetitive committee records; other existing data stays pretty-printed.
 encoded=re.sub(r'(?m)^          \{\n(?:            [^\n]+\n)+          \}(,?)$',lambda m:'          '+json.dumps(json.loads(m.group(0).strip().rstrip(',')),ensure_ascii=True,separators=(',',':'))+m.group(1),encoded)
 SOURCE.write_text(encoded+'\n')
if __name__=='__main__':main()

