"""Rebuild only the 1928–2002 Senate extension from pinned, offline source files.

Run manually from the repository root. Normal site builds never download data.
The 2004+ files are deliberately left untouched.
"""
import csv
import gzip
import json
import re
from collections import defaultdict
from pathlib import Path

INPUT = Path(__file__).parent / 'data/senate'
OUTPUT = Path('public/data/congress')
ZHANG = 'https://doi.org/10.7910/DVN/WBEYJN'
MEDSL = 'https://doi.org/10.7910/DVN/PEJ5QU'
NH_CASE = 'https://www.senate.gov/about/origins-foundations/electing-appointing-senators/contested-senate-elections/137Durkin_Wyman.htm'
BASS = 'https://history.house.gov/People/Listing/B/BASS%2C-Ross-%28B000223%29/'


def party_code(label):
    normalized = label.strip().upper()
    if normalized in {'DEMOCRAT', 'DEMOCRATIC', 'DEMOCRATIC-FARMER-LABOR', 'DEMOCRATIC-NONPARTISAN LEAGUE', 'DEMOCRAT (NOT IDENTIFIED ON BALLOT)'}:
        return 'D'
    if normalized in {'REPUBLICAN', 'REPUBLICAN (NOT IDENTIFIED ON BALLOT)'}:
        return 'R'
    return 'O'


def pretty(value):
    # Repair the one doubly encoded quotation in the source, without changing votes.
    value = value.strip().replace('â\x80\x9c', '“').replace('â\x80\x9d', '”')
    if not value:
        return ''
    value = value.title() if value.isupper() else value
    value = re.sub(r'\bMc([a-z])', lambda m: 'Mc'+m[1].upper(), value)
    return re.sub(r'\b(Iii|Ii|Iv)\b', lambda m: m[0].upper(), value)


def load(path):
    with gzip.open(path, mode='rt', newline='', encoding='utf-8-sig') as stream:
        return list(csv.DictReader(stream))


def main():
    groups = defaultdict(list)
    for filename in ['1920-1974-senate.csv.gz', '1976-2002-senate.csv.gz']:
        for row in load(INPUT / filename):
            year = int(row['year'])
            if not 1928 <= year < 2004:
                continue
            code = str(int(row['state_fips'])).zfill(2)
            assert row['office'].upper() == 'US SENATE'
            assert row['stage'].upper() in {'GEN', 'PRE'}
            assert row['mode'].upper() == 'TOTAL'
            # District and term identify simultaneous contests, not House districts.
            key = (year, code, row['district'], row['special'].upper() == 'TRUE', row.get('special_termend', ''), row['stage'].upper())
            groups[key].append(row)

    archive = defaultdict(lambda: defaultdict(list))
    for (year, code, district, special, term, stage), rows in sorted(groups.items()):
        candidates = defaultdict(list)
        for row in rows:
            name = row['candidate'].strip()
            if name in {'', 'NA'}:
                name = 'Unallocated write-ins'
            candidates[name].append(row)
        merged = []
        for name, lines in candidates.items():
            codes = {party_code(r['party']) for r in lines}
            cross_endorsed = {'D', 'R'}.issubset(codes)
            if cross_endorsed:
                assert (year, code, name) == (1968, '50', 'GEORGE D. AIKEN'), (year, code, name, codes)
            party = 'R' if cross_endorsed else 'D' if 'D' in codes else 'R' if 'R' in codes else 'O'
            labels = list(dict.fromkeys(pretty(r['party']) for r in lines if r['party'] not in {'', 'NA'}))
            label = 'Democratic' if party == 'D' else 'Republican' if party == 'R' else ' / '.join(labels) or 'Other / write-in'
            if cross_endorsed:
                label = 'Republican · also on Democratic ballot line'
            votes = [int(r['candidatevotes']) for r in lines]
            assert all(v >= -1 for v in votes)
            value = sum(votes) if all(v >= 0 for v in votes) else None
            merged.append([pretty(name), party, label, value, all(r['writein'].upper() == 'TRUE' for r in lines)])
        merged.sort(key=lambda c: -(c[3] or 0))
        if year >= 1976:
            totals = {int(r['totalvotes']) for r in rows}
            assert len(totals) == 1, (year, code, totals)
            total = totals.pop()
        else:
            total = sum(c[3] or 0 for c in merged)
        notes = []
        itemized = sum(c[3] or 0 for c in merged)
        if total > itemized:
            notes.append(f'The published statewide total includes {total-itemized:,} votes not itemized by candidate in this source.')
        if year == 1968 and code == '50':
            notes.append('Republican George Aiken appeared on both Republican and Democratic ballot lines. His votes are combined as one candidate, rather than counted as two opponents.')
        if total == 1 and len(merged) == 1 and merged[0][3] == 1:
            # MEDSL's older release uses 1/1 to denote these unopposed LA races.
            # It is an election record, not evidence that only one ballot was cast.
            total = 0
            merged[0][3] = None
            notes.append('Uncontested election: the source uses a 1/1 placeholder. Actual vote totals are unavailable.')
        if not total:
            notes.append('Candidate recorded by the source; no usable vote tally is supplied. No vote share is calculated.')
        race = {'id': '', 'district': '0', 'special': special,
                'round': 'First round' if stage == 'PRE' else '', 'total': total,
                'candidates': merged, 'source': ZHANG if year < 1976 else MEDSL,
                'coverage': 'Statewide returns only; county returns are not included in this historical extension.'}
        if term:
            race['termEnd'] = int(term)
        if year == 1964 and code == '47' and district == '2':
            race.update(special=True, termEnd=1967, statusSource=BASS)
            notes.append('Ross Bass was elected in a special election to the term ending January 3, 1967; the source CSV incorrectly labels this contest regular.')
        if year == 1974 and code == '33':
            race.update(outcome='disputed', statusSource=NH_CASE)
            notes.append('Disputed 1974 election. The stored certified tally put Wyman ahead by two votes, but the Senate declared the seat vacant and a new election was held in 1975. This contest is not counted as a decided win.')
        if notes:
            race['notes'] = notes
        if year == 1968 and code == '50':
            race['statusSource'] = 'https://www.senate.gov/artandhistory/history/common/image/VT_Aiken_George.htm'
        archive[year][code].append((district, stage, race))

    race_count = 0
    for year, states in sorted(archive.items()):
        output = {}
        for code, records in sorted(states.items()):
            records.sort(key=lambda item: (item[2]['special'], item[1] == 'PRE', item[0], item[2].get('termEnd', 0)))
            multiple_regular = sum(not r['special'] and stage != 'PRE' for _, stage, r in records) > 1
            for i, (district, stage, race) in enumerate(records):
                race['id'] = str(i)
                if multiple_regular and not race['special']:
                    race['seatLabel'] = 'Seat '+district
                if stage == 'GEN' and any(s == 'PRE' and r['special'] == race['special'] for _, s, r in records):
                    race['round'] = 'Runoff'
            output[code] = [r for _, _, r in records]
            race_count += len(records)
        (OUTPUT / f'senate-{year}.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':'))+'\n')
    index = json.loads((OUTPUT / 'senate-index.json').read_text())
    index['years'] = {str(y): list(archive[y]) for y in sorted(archive)} | {y: states for y, states in index['years'].items() if int(y) >= 2004}
    index['sources'] = [['Sai Zhang, House Clerk compilation (1928–1974)', ZHANG], ['MIT Election Data and Science Lab (1976–2002)', MEDSL]]
    index['coverage'] = '1928–2002: statewide returns in recorded general election years, including specials held in those years; intervening odd-year specials are not complete. County returns begin with the existing 2004+ archive.'
    (OUTPUT / 'senate-index.json').write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(f'Imported {race_count} Senate contest records across {len(archive)} election years (1928–2002).')


if __name__ == '__main__':
    main()
    import runpy
    runpy.run_path(str(Path(__file__).with_name('import-senate-counties.py')), run_name='__main__')
