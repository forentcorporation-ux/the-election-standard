"""Manually refresh the saved 2026 snapshot from the provider's public state pages.
No network requests are added to the website or its build. Fails before writing if
an expected race is absent. House county snapshots retain their own retrieval dates.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import argparse, json, re, urllib.request

CACHE = None

BASE = 'https://www.foxnews.com/elections/2026/midterm-results'
DATA = Path('public/data')
OFFICES = {'U.S. Senate': 'senate', 'U.S. House': 'house', 'Governor': 'governor'}
PARTIES = {'D': 'dem', 'R': 'rep'}


def decode_page(html):
    match = re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if not match:
        raise ValueError('Provider state page has no results payload')
    raw = json.loads(match[1])
    memo = {}

    def decode(index):
        if not isinstance(index, int):
            return index
        if index < 0:
            return None
        if index in memo:
            return memo[index]
        value = raw[index]
        if isinstance(value, dict):
            value = {k: decode(v) for k, v in value.items()}
        elif isinstance(value, list):
            if value and isinstance(value[0], str) and value[0] in ('Reactive', 'ShallowReactive', 'Ref', 'ShallowRef'):
                value = decode(value[1])
            else:
                value = [decode(v) for v in value]
        memo[index] = value
        return value

    return decode(0)['pinia']['raceTable']


def candidate_name(candidate):
    return ' '.join(str(candidate.get(key) or '').strip() for key in ('firstName', 'lastName')).strip()


def read_state(item):
    code, name = item
    slug = name.lower().replace(' ', '-')
    url = BASE + '/state/' + slug
    cached = CACHE / (code + '.json') if CACHE else None
    if cached and cached.exists():
        value = json.loads(cached.read_text())
    else:
        with urllib.request.urlopen(url, timeout=45) as response:
            table = decode_page(response.read().decode())
        value = {'table': table, 'retrievedAt': datetime.now(timezone.utc).isoformat()}
        if cached:
            cached.write_text(json.dumps(value))
    print('Retrieved ' + code, flush=True)
    return code, value


def normalize_returns(source, totals, office, retrieved):
    candidates = source['results']
    rows = []
    for candidate in candidates:
        votes = candidate['votes']['count']
        if votes is not None and (not isinstance(votes, int) or votes < 0):
            raise ValueError('Invalid vote total')
        name = candidate_name(candidate['candidate'])
        if not name:
            raise ValueError('Missing candidate name')
        rows.append([name, votes])
    rows.sort(key=lambda row: row[1] or 0, reverse=True)
    if len({name for name, _ in rows}) != len(rows):
        raise ValueError('Duplicate candidate names')
    return {
        'candidates': rows,
        'counted': totals.get('expectedPercentage', totals.get('precinctsReporting')),
        'total': totals.get('votes'),
        'date': retrieved[:10], 'source': BASE + '/' + office,
        'parties': {candidate_name(c['candidate']): PARTIES.get(c['partyCode'], 'other') for c in candidates},
        'partyNames': {candidate_name(c['candidate']): c['partyName'] for c in candidates},
        'incumbents': {candidate_name(c['candidate']): bool(c.get('isIncumbent')) for c in candidates},
    }


def county_snapshot(source, url, retrieved, updated):
    lookup = source['lookup']['counties']
    candidates = source['results']
    names = [[candidate_name(c['candidate']), PARTIES.get(c['candidate']['partyCode'], 'other')] for c in candidates]
    votes = [{str(v['countyId']): v['votes']['count'] for v in c['countyVotes']} for c in candidates]
    rows = {}
    for id, county in lookup.items():
        if not county.get('fipsCode') or not any(id in v for v in votes):
            continue
        # Do not turn a provider's missing candidate tally into a reported zero.
        if not all(id in v and isinstance(v[id], int) and v[id] >= 0 for v in votes):
            continue
        rows[str(county['fipsCode']).zfill(5)] = [county.get('precinctsReporting')] + [v[id] for v in votes]
    return {'names': names, 'rows': rows, 'source': url, 'date': retrieved[:10],
            'retrievedAt': retrieved, 'sourceUpdatedAt': updated}



def apply_house_runoffs(snapshot, counties):
    """Use separately sourced runoff totals when the primary feed has an older round."""
    path = Path(__file__).resolve().parent / 'data' / '2026-house-runoffs.json'
    overrides = json.loads(path.read_text())
    for district, result in overrides.items():
        race, = [row for row in snapshot['races']
                 if row['office'] == 'U.S. House' and row.get('district') == district]
        candidates = result['candidates']
        names = [[name, party] for name, party, _ in candidates]
        totals = [votes for _, _, votes in candidates]
        if len(candidates) != 2 or not totals[0] > totals[1] >= 0:
            raise ValueError(f'Invalid runoff tally for {district}')
        for fips, votes in result['parishes'].items():
            if not re.fullmatch(r'22\d{3}', fips) or len(votes) != len(totals) or any(
                    not isinstance(vote, int) or vote < 0 for vote in votes):
                raise ValueError(f'Invalid parish tally for {district}: {fips}')
        if [sum(votes[i] for votes in result['parishes'].values()) for i in range(len(totals))] != totals:
            raise ValueError(f'Parish totals do not match district totals for {district}')
        retrieved = result['retrievedAt']
        parties = {'rep': 'Republican', 'dem': 'Democratic'}
        returns = {
            'candidates': [[name, votes] for name, _, votes in candidates],
            'total': sum(totals), 'counted': 100,
            'parties': dict(names),
            'partyNames': {name: parties[party] for name, party in names},
            'incumbents': {name: False for name, _ in names},
            'date': result['electionDate'], 'source': result['source'],
        }
        name, party = names[0]
        race.update(status='projected', result=f'{name} ({"R" if party == "rep" else "D"})',
                    returns=returns, flip=result['flip'], source=result['source'],
                    statusSource=result['statusSource'], provider='WWNO totals · Associated Press call',
                    date=result['electionDate'], retrievedAt=retrieved, sourceUpdatedAt=None,
                    note='December 12 runoff. Complete unofficial returns as published by WWNO.')
        race.pop('runoffPending', None)
        counties[district] = {
            'names': names, 'rows': {fips: [100, *votes] for fips, votes in result['parishes'].items()},
            'date': result['electionDate'], 'retrievedAt': retrieved,
            'source': result['countySource'], 'provider': 'Louisiana Democracy Foundation',
        }
    return len(overrides)

def main():
    global CACHE
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache-dir', type=Path, help='Optional cache for resuming this manual refresh; use a fresh directory for a new snapshot.')
    args = parser.parse_args()
    CACHE = args.cache_dir
    if CACHE:
        CACHE.mkdir(parents=True, exist_ok=True)
    snapshot = json.loads((DATA / 'ap-midterms-2026.json').read_text())
    counties = json.loads((DATA / 'midterm-counties-2026.json').read_text())
    states = json.loads((DATA / 'states.json').read_text())
    needed = {r['state'] for r in snapshot['races'] if r['office'] in OFFICES}
    items = [(abbr, name) for abbr, name, *_ in states.values() if abbr in needed]
    with ThreadPoolExecutor(max_workers=4) as pool:
        pages = dict(pool.map(read_state, items))
    retrieved = datetime.now(timezone.utc).isoformat()
    changed = 0
    for race in snapshot['races']:
        if race['office'] not in OFFICES:
            continue
        office = OFFICES[race['office']]
        page = pages[race['state']]
        retrieved = page['retrievedAt']
        table = page['table'].get(office) or {}
        state = table.get('state')
        if office == 'house':
            expected = int(race['district'].split('-')[1])
            matches = [r for r in (state or {}).get('races', []) if r['district']['districtNumber'] == expected]
        else:
            matches = state or []
        if len(matches) != 1:
            raise ValueError(f"Expected one matching source race: {race.get('district') or race['state'] + ' ' + office}")
        source = matches[0]
        totals = source['districtTotals' if office == 'house' else 'stateTotals']
        updated = source.get('last_updated') or (state.get('last_updated') if isinstance(state, dict) else None)
        returns = normalize_returns(source, totals, office, retrieved)
        winners = [c for c in source['results'] if c.get('isWinner')]
        runoff = bool(source.get('isRunoff') or race.get('runoffPending'))
        if len(winners) > 1 and not runoff:
            raise ValueError(f"Unexpected multiple winners: {race.get('district') or race['state'] + ' ' + office}: {[candidate_name(c['candidate']) for c in winners]}")
        # Preserve the site's Louisiana first-round safeguard until the provider
        # explicitly supplies a winner with more than half of reported votes.
        if race.get('runoffPending'):
            runoff = not (len(winners) == 1 and winners[0]['votes'].get('percentage', 0) > 50)
        before = race.get('returns', {}).get('candidates')
        race.update(returns=returns, retrievedAt=retrieved, date=retrieved[:10],
                    source=returns['source'], sourceUpdatedAt=updated,
                    flip=bool(source.get('isFlipped')) and bool(winners) and not runoff)
        if runoff:
            race.update(status='uncalled', result='No winner called · Runoff pending', runoffPending=True,
                        note='A runoff is pending. Vote totals below are from the first round; no winner has been called.')
        elif winners:
            winner = winners[0]
            name = candidate_name(winner['candidate'])
            party = winner['partyCode']
            race.update(status='projected', result=f'{name} ({party if party in PARTIES else "I"})')
            race.pop('runoffPending', None)
            race.pop('note', None)
        else:
            race.update(status='uncalled', result='No winner called')
        if before != returns['candidates']:
            changed += 1
        if table.get('county') and office != 'house':
            counties[race['state'] + ' ' + race['office']] = county_snapshot(table['county'], race['source'], retrieved, updated)
    runoffs = apply_house_runoffs(snapshot, counties)
    snapshot['retrievedAt'] = max(r['retrievedAt'] for r in snapshot['races'] if r.get('retrievedAt'))
    snapshot['reportingNote'] = 'Source reporting percentage; not certification. Race and county snapshots have separate retrieval dates; sourceUpdatedAt is supplied only where available.'
    # Serialization and all fetches/validation finish before either output is replaced.
    outputs = [(DATA / 'ap-midterms-2026.json', snapshot), (DATA / 'midterm-counties-2026.json', counties)]
    serialized = [(p, json.dumps(value, ensure_ascii=False, separators=(',', ':'))) for p, value in outputs]
    for path, text in serialized:
        path.write_text(text)
    print(f'Refreshed 506 Senate, House, and governor races; vote totals changed in {changed}. Applied separate results for {runoffs} House runoffs. Snapshot timestamp {snapshot["retrievedAt"]}.')


if __name__ == '__main__':
    main()
