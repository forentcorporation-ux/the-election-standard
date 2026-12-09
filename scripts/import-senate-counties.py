"""Attach verified 1990–2002 regular Senate county returns from offline inputs.

Do not run at request time. Rejected state-years stay statewide-only and are
recorded in the import audit. Never scale votes to make the sources agree.
"""
import csv
import gzip
import json
from collections import defaultdict
from pathlib import Path

BASE = Path(__file__).parent / 'data/senate'
OUT = Path('public/data/congress')
SOURCE = 'https://doi.org/10.5281/zenodo.22976553'
NOTE = ('County returns: Paul Heideman (2026), v1.0.0, CC BY 4.0; '
        'derived from Algara & Amlani. Democratic and Republican nominees are '
        'itemized; remaining candidates are grouped, not individually identified. '
        'Minor differences from the separate statewide source are retained without adjustment.')


def main():
    with gzip.open(BASE / '1990-2002-county-returns.csv.gz', 'rt') as f:
        rows = list(csv.DictReader(f))
    groups = defaultdict(list)
    for r in rows:
        groups[int(r['year']), r['state_fips']].append(r)
    audit = {'source': SOURCE, 'accepted': [], 'excluded': []}
    names_path = OUT / 'county-names.json'
    names = json.loads(names_path.read_text())
    total_counties = 0
    for year in range(1990, 2004, 2):
        path = OUT / f'senate-{year}.json'
        states = json.loads(path.read_text())
        for state, races in states.items():
            # These years had no county returns before this import. Make reruns
            # deterministic without touching statewide candidate totals.
            for race in races:
                if race.get('countySource') == SOURCE:
                    for key in ['counties', 'countyCandidates', 'countySource', 'countyNote', 'countyOtherGrouped']:
                        race.pop(key, None)
                    race['coverage'] = 'Statewide returns only; county returns are unavailable.'
            local = groups.get((year, state), [])
            if not local:
                continue
            options = [r for r in races if not r['special'] and r['round'] != 'First round']
            reason = None
            race = options[0] if len(options) == 1 else None
            if not race or not race['total']:
                reason = 'No unambiguous regular contest with a usable statewide tally.'
            sums = defaultdict(int)
            counties = defaultdict(list)
            for row in local:
                votes = int(row['votes'])
                assert votes >= 0 and row['stage'] == 'general'
                assert row['county_fips'].startswith(state)
                counties[row['county_fips']].append(row)
                sums[{'DEM': 'D', 'REP': 'R', 'OTHER': 'O'}[row['party_group']]] += votes
            if race and not reason:
                expected = {p: sum(c[3] or 0 for c in race['candidates'] if c[1] == p) for p in 'DRO'}
                # Conservative reconciliation gate: reject possible wrong rounds,
                # fusion-line mismatches and material transcription errors.
                if any(abs(sums[p] - expected[p]) > max(20, expected[p] * .001) for p in 'DRO'):
                    reason = 'County party totals differ materially from the separate statewide archive.'
                if any(sums[p] and len([c for c in race['candidates'] if c[1] == p and not c[4]]) != 1 for p in 'DR'):
                    reason = 'Major-party nominee cannot be mapped unambiguously.'
            if reason:
                audit['excluded'].append({'year': year, 'state': state, 'reason': reason})
                continue
            votes_by_county = {}
            for fips, records in sorted(counties.items()):
                parts = {p: sum(int(r['votes']) for r in records if r['party_group'] == p) for p in ['REP', 'DEM', 'OTHER']}
                if not sum(parts.values()):
                    continue
                votes_by_county[fips] = list(parts.values())
                if fips not in names:
                    labels = {r['county_name'] for r in records}
                    assert len(labels) == 1
                    names[fips] = labels.pop()
            race.update(counties=votes_by_county, countyOtherGrouped=True,
                        countySource=SOURCE, countyNote=NOTE,
                        coverage='Statewide returns with historical county returns where available; other contests may be statewide-only.')
            total_counties += len(votes_by_county)
            audit['accepted'].append({'year': year, 'state': state, 'counties': len(votes_by_county),
                                      'countyTotal': sum(sums.values()), 'statewideTotal': race['total']})
        path.write_text(json.dumps(states, ensure_ascii=False, separators=(',', ':')) + '\n')
    index_path = OUT / 'senate-index.json'
    index = json.loads(index_path.read_text())
    index['sources'] = [r for r in index.get('sources', []) if r[1] != SOURCE] + [['Paul Heideman, historical Senate county returns (CC BY 4.0)', SOURCE]]
    index['coverage'] = '1928–2002 statewide returns; selected 1990–2002 regular contests also have county returns. Earlier years and excluded contests remain statewide-only. Odd-year specials are incomplete.'
    index_path.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')) + '\n')
    names_path.write_text(json.dumps(names, ensure_ascii=False, separators=(',', ':')) + '\n')
    (BASE / 'county-import-audit.json').write_text(json.dumps(audit, indent=2) + '\n')
    print(f'Added {total_counties:,} county-contest records across {len(audit["accepted"])} state-years; excluded {len(audit["excluded"])} for review.')


if __name__ == '__main__':
    main()
