"""Build a crawlable source register from the citations actually shipped with the site."""
from collections import defaultdict
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import json, re

CITATION_KEYS = {'source', 'sources', 'countySource', 'localSource', 'nationalSource', 'flipSource', 'statusSource'}
PUBLISHERS = {
    'ballotpedia.org': 'Ballotpedia', 'doi.org': 'Research datasets (DOI records)',
    'en.wikipedia.org': 'Wikipedia (secondary compilations)',
    'www.foxnews.com': 'Fox News election results', 'assets.foxnews.com': 'Fox News map geometry',
    'apnews.com': 'Associated Press (dated state chamber reports)',
    'results.vote.wa.gov': 'Washington Secretary of State', 'www.leg.wa.gov': 'Washington State Legislature',
    'www.elections.alaska.gov': 'Alaska Division of Elections',
    'www.maine.gov': 'Maine Secretary of State', 'www.nj.gov': 'New Jersey state government',
    'documents.ncsl.org': 'National Conference of State Legislatures',
    'www.electionwrld.com': 'Election Wrld', 'politylab.org': 'Polity Lab',
    'www.fec.gov': 'Federal Election Commission', 'github.com': 'Public election data archives on GitHub',
    'electiondata.dev': 'Election Data', 'www.census.gov': 'U.S. Census Bureau',
    'www.presidency.ucsb.edu': 'The American Presidency Project',
}


def collect_sources(root):
    citations = defaultdict(set)
    portraits = defaultdict(set)

    def values(value, target, label=''):
        if isinstance(value, str):
            if urlsplit(value).scheme in ('http', 'https') and urlsplit(value).netloc:
                target[value].add(label)
        elif isinstance(value, list):
            if len(value) == 2 and all(isinstance(v, str) for v in value) and value[1].startswith(('http://', 'https://')):
                values(value[1], target, value[0])
            else:
                for child in value:
                    values(child, target)
        elif isinstance(value, dict):
            for child in value.values():
                values(child, target)

    def walk(value):
        if isinstance(value, dict):
            for key, child in value.items():
                if key in CITATION_KEYS:
                    values(child, citations)
                elif key == 'photoSource':
                    values(child, portraits)
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    for path in sorted((root / 'data').rglob('*.json')):
        if 'routes' not in path.relative_to(root / 'data').parts:
            walk(json.loads(path.read_text()))

    class Links(HTMLParser):
        def __init__(self):
            super().__init__(); self.url = None; self.text = []
        def handle_starttag(self, tag, attrs):
            if tag == 'a':
                self.url = dict(attrs).get('href'); self.text = []
        def handle_data(self, text):
            if self.url:
                self.text.append(text)
        def handle_endtag(self, tag):
            if tag == 'a' and self.url:
                values(self.url, citations, ''.join(self.text).strip()); self.url = None

    for path in sorted(root.glob('*.html')):
        # Only explorer source notes; navigation and article links are not data citations.
        for footer in re.findall(r'<footer id="sources">(.*?)</footer>', path.read_text(), re.S):
            Links().feed(footer)
    return citations, portraits


def render_source_register(root):
    citations, portraits = collect_sources(root)

    def groups(records):
        by_publisher = defaultdict(list)
        for url, labels in sorted(records.items()):
            host = urlsplit(url).netloc
            publisher = PUBLISHERS.get(host, host)
            label = next(iter(sorted((s for s in labels if len(s) > 12), key=lambda s: (-len(s), s))), '')
            if not label:
                label = unquote(urlsplit(url).path.rstrip('/').rsplit('/', 1)[-1]).replace('_', ' ') or publisher
            by_publisher[publisher].append('<li><a href="'+escape(url, quote=True)+'">'+escape(label)+'</a><small>'+escape(url)+'</small></li>')
        return ''.join('<details class="source-register-group"><summary>'+escape(name)+' <span>('+str(len(rows))+')</span></summary><ul>'+''.join(rows)+'</ul></details>' for name, rows in sorted(by_publisher.items()))

    return ('<p>This register lists the '+str(len(citations))+' distinct data and geography citations recorded in the shipped archive and explorer source notes. Expand a publisher to see its individual datasets or state pages. A citation identifies provenance; it does not mean that we independently checked every figure or that the publisher endorses this site.</p>'
            + groups(citations)
            + '<details class="source-register-group"><summary>Governor portrait credits ('+str(len(portraits))+')</summary><p>These are image credits, separate from election-result sources. An image credit is not a claim of ownership or a reuse license.</p>'+groups(portraits)+'</details>')
