"""Offline arithmetic audit of every shipped result family. No external certification implied.
Run after build.py: python scripts/audit-election-data.py [--write]
"""
import collections, hashlib, json, math, re, sys
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
COUNTS=collections.Counter()
FINDINGS=collections.defaultdict(list)

def read(p):
    return json.loads(p.read_text())

def add(kind, path, **details):
    FINDINGS[kind].append({'path':str(path.relative_to(ROOT)),**details})

def numeric(values,path,integer=True,**context):
    for value in values:
        if value is not None and (not isinstance(value,(int,float)) or isinstance(value,bool) or not math.isfinite(value) or value<0 or (integer and not isinstance(value,int))):
            add('invalid_numeric',path,value=value,**context)

def audit():
    for folder in ['congress','governor']:
        for path in sorted((ROOT/'dist/data'/folder).glob('*.json')):
            if not re.fullmatch(r'(house|senate)-\d{4}\.json' if folder=='congress' else r'\d{4}\.json',path.name):continue
            for state,records in read(path).items():
                records=records if isinstance(records,list) else [records]
                ids=[r.get('id','0') for r in records]
                if len(set(ids))!=len(ids):add('duplicate_contest_id',path,state=state)
                for race in records:
                    COUNTS[folder+'_contests']+=1
                    if len(race['candidates'])>=2 and race['candidates'][0][1]==race['candidates'][1][1]:COUNTS['same_party_leading_pairs']+=1
                    ctx={'state':state,'race':race.get('id','0')}
                    numeric([race['total'],*[c[3] for c in race['candidates']]],path,**ctx)
                    total=sum(c[3] or 0 for c in race['candidates'])
                    if total!=race['total']:
                        add('unitemized_source_total',path,**ctx,total=race['total'],candidateSum=total,difference=race['total']-total)
                        allowed={('house-2012.json','09','3'):1,('house-2016.json','09','1'):1,('senate-2002.json','27','0'):3}
                        if allowed.get((path.name,state,race.get('id','0')))!=race['total']-total:add('new_unexplained_total_gap',path,**ctx)
                    if total>race['total']:add('candidate_sum_exceeds_total',path,**ctx,total=race['total'],candidateSum=total)
                    if race.get('ballotAccounting'):add('separated_ballot_categories',path,**ctx,accounting=race['ballotAccounting'])
                    if race.get('countyReconciliation'):add('county_state_reconciliation',path,**ctx,**race['countyReconciliation'])
                    if race.get('special'):COUNTS['special_contests']+=1
                    if race.get('round'):COUNTS['labeled_rounds']+=1
                    if race.get('rankedChoice'):
                        COUNTS['ranked_choice_final_pairs']+=1
                        final=race['rankedChoice']
                        numeric([final['total'],*[c[3] for c in final['candidates']]],path,**ctx)
                        if final['total']>race['total']:add('ranked_choice_round_basis_error',path,**ctx)
                        if sum(c[3] for c in final['candidates'])!=final['total']:add('ranked_choice_total_error',path,**ctx)
                    for area,values in race.get('counties',{}).items():
                        COUNTS[folder+'_county_records']+=1
                        numeric(values,path,**ctx,area=area)
                        candidates=race.get('countyCandidates',{}).get(area)
                        if candidates:
                            COUNTS['itemized_county_records']+=1
                            numeric([c[3] for c in candidates],path,**ctx,area=area)
                            expected=[sum(c[3] for c in candidates if c[1]==party) for party in ['R','D']]+[sum(c[3] for c in candidates if c[1] not in ['R','D'])]
                            if expected!=values:add('county_candidate_total_error',path,**ctx,area=area,stored=values,itemized=expected)
    # Presidential [Republican, Democratic, total] records and known named minor candidates.
    for path in sorted((ROOT/'dist/data').glob('*.json')):
        if not re.fullmatch(r'\d{4}-(state|\d{2})\.json',path.name):continue
        d=read(path)
        records=list(d.items()) if path.stem.endswith('state') else [(r[0],r[2:5]) for r in d['rows']]
        for area,values in records:
            COUNTS['presidential_records']+=1
            numeric(values,path,area=area)
            if len(values)!=3 or sum(values[:2])>values[2]:add('presidential_total_error',path,area=area,values=values)
            named=d.get('candidates',{}).get(area,[]) if isinstance(d,dict) else []
            if sum(c['votes'] for c in named)+sum(values[:2])>values[2]:add('presidential_named_exceeds_total',path,area=area)
        if d.get('voteBasis')=='two-party-only':add('limited_presidential_basis',path,reason=d['voteBasisNote'],areas=len(records))
    # Combined regular House county files, which need not equal one selected district.
    for path in sorted((ROOT/'dist/data/congress').glob('house-counties-*.json')):
        for state,areas in read(path).items():
            for area,values in areas.items():
                COUNTS['combined_house_county_records']+=1
                numeric(values,path,state=state,area=area)
    # Chamber composition is a dated snapshot, never the sum of special + regular election wins.
    for path in sorted((ROOT/'dist/data').glob('legislature-*.json')):
        d=read(path)
        for chamber,values in d.get('chambers',{}).items():
            COUNTS['chamber_snapshots']+=1;numeric(values,path,chamber=chamber)
        for race in d.get('races',[]):
            COUNTS['legislative_races']+=1
            cs=race['candidates']
            if race.get('shareBasisNote'):COUNTS['legislative_contests_withheld_shares']+=1
            if cs and all(c.get('votes') is not None for c in cs):
                t=sum(c['votes'] for c in cs)
                for c in cs:
                    if t and c.get('sourceShare',c.get('share')) is not None and abs(c.get('sourceShare',c.get('share'))-c['votes']/t*100)>.11:
                        add('legislative_share_denominator_review',path,district=race['district'],chamber=race.get('chamber'),candidate=c['name'],stored=c.get('sourceShare',c.get('share')),withheld=race.get('shareBasisNote') is not None,computedFromItemizedVotes=c['votes']/t*100)

            for candidate in race['candidates']:
                COUNTS['legislative_candidates']+=1
                numeric([candidate.get('votes')],path,district=race['district'])
                numeric([candidate.get('share')],path,integer=False,district=race['district'])
                if candidate.get('votes') is None:COUNTS['legislative_candidates_without_votes']+=1
                if candidate.get('share') is not None and candidate['share']>100:add('legislative_share_error',path,district=race['district'])
    wa=read(ROOT/'dist/data/wa-legislature.json')
    for year,races in wa.items():
        for race in races:
            COUNTS['wa_pilot_races']+=1
            values=[c['votes'] for c in race['candidates']]
            numeric(values,ROOT/'dist/data/wa-legislature.json',year=year,district=race['district'])
            total=sum(v or 0 for v in values)
            for c in race['candidates']:
                if c.get('share') is not None and total and abs(c['share']-c['votes']/total*100)>.02:
                    add('wa_pilot_share_discrepancy',ROOT/'dist/data/wa-legislature.json',year=year,district=race['district'],candidate=c['name'],stored=c['share'],computed=c['votes']/total*100)
    for path in sorted((ROOT/'dist/data').glob('*-state.json')):
        year=path.name[:4]
        if not year.isdigit():continue
        for state,statewide in read(path).items():
            local=ROOT/f'dist/data/{year}-{state}.json'
            if not local.exists():continue
            county=[sum(row[i+2] for row in read(local)['rows']) for i in range(3)]
            if county!=statewide:add('presidential_county_state_reconciliation',path,state=state,statewide=statewide,county=county)
    
    # Dated 2026 provider snapshot; county coverage is not assumed complete or concurrent.
    snap=ROOT/'dist/data/ap-midterms-2026.json'
    for race in read(snap)['races']:
        r=race.get('returns')
        if not r:continue
        COUNTS['snapshot_2026_contests']+=1
        numeric([r['total'],*[c[1] for c in r['candidates']]],snap,race=race.get('district',race.get('state')))
        if sum(c[1] for c in r['candidates'])!=r['total']:add('snapshot_candidate_total_error',snap,race=race.get('district'))
        if r.get('counted') is not None and not 0<=r['counted']<=100:add('reporting_percentage_error',snap,race=race.get('district'))
    for name,race in read(ROOT/'dist/data/midterm-counties-2026.json').items():
        for area,values in race['rows'].items():
            COUNTS['snapshot_2026_county_records']+=1
            numeric(values[1:],ROOT/'dist/data/midterm-counties-2026.json',race=name,area=area)
            if values[0] is not None and not 0<=values[0]<=100:add('reporting_percentage_error',snap,race=name,area=area)
    result={'scope':'Internal consistency of every stored result family; not independent verification of every tally or boundary. Raw source files retained in public/data; audited output is dist/data.','counts':dict(COUNTS),'findingCounts':{k:len(v) for k,v in FINDINGS.items()},'findings':dict(FINDINGS)}
    if '--write' in sys.argv:
        target=ROOT/'docs/audits/update-1-findings.json';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({'counts':result['counts'],'findingCounts':result['findingCounts']},indent=2))
    fatal=['new_unexplained_total_gap','invalid_numeric','duplicate_contest_id','candidate_sum_exceeds_total','ranked_choice_total_error','ranked_choice_round_basis_error','county_candidate_total_error','presidential_total_error','presidential_named_exceeds_total','legislative_share_error','snapshot_candidate_total_error','reporting_percentage_error']
    return 1 if any(FINDINGS[k] for k in fatal) else 0

if __name__=='__main__':sys.exit(audit())
