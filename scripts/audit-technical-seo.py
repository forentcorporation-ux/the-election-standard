"""Validate the generated sitemap, metadata, and crawlable static links."""
import json
import os
import re
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path('dist')
ORIGIN = os.environ.get('SITE_URL', json.loads(Path('content/site.json').read_text())['origin']).rstrip('/')
HOST = urlsplit(ORIGIN).netloc
NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'

class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = []
        self.feed(html)
        self.schema = [json.loads(body) for body in re.findall(
            r'<script\b[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', html, re.S)]

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def values(self, tag, attr, match, result):
        return [attributes.get(result, '') for name, attributes in self.tags
                if name == tag and attributes.get(attr) == match]

def unique(values, context):
    duplicates = [value for value, count in Counter(values).items() if count > 1]
    assert not duplicates, (context, duplicates[:10])

def get_locations(file, kind, entry):
    root = ET.parse(file).getroot()
    assert root.tag == NS + kind, file
    assert len(root) <= 50_000 and file.stat().st_size < 50 * 1024 * 1024, file
    locations = [row.findtext(NS + 'loc') for row in root.findall(NS + entry)]
    assert all(locations), file
    return locations

def static_routes():
    pages = {}
    for file in ROOT.rglob('*.html'):
        route = '/' + file.relative_to(ROOT).as_posix().removesuffix('.html')
        if route.endswith('/index'):
            route = route[:-5]
        pages[route] = Page(file.read_text())
    return pages

def election_routes():
    paths = {'/elections'}
    for file in (ROOT / 'data/routes').glob('*-*.json'):
        catalog = json.loads(file.read_text())
        office, year = catalog['office'], catalog['year']
        prefix = f'/{office}/{year}'
        paths.add(prefix)
        for state in catalog['states'].values():
            state_path = prefix + '/' + state['slug']
            paths.add(state_path)
            paths.update(state_path + '/' + area['slug'] for area in state['areas'].values())
    return paths

def check():
    pages = static_routes()
    archive = election_routes()
    sitemap_urls = get_locations(ROOT / 'sitemap.xml', 'sitemapindex', 'sitemap')
    unique(sitemap_urls, 'sitemap shards')
    sitemapped = []
    for url in sitemap_urls:
        parsed = urlsplit(url)
        assert parsed.netloc == HOST and parsed.scheme == 'https' and not parsed.query and not parsed.fragment, url
        assert re.fullmatch(r'/sitemaps/[a-z0-9-]+\.xml', parsed.path), url
        sitemapped.extend(get_locations(ROOT / parsed.path.lstrip('/'), 'urlset', 'url'))
    unique(sitemapped, 'sitemap URLs')
    paths = set()
    for url in sitemapped:
        parsed = urlsplit(url)
        assert url == ORIGIN + parsed.path, url
        paths.add(parsed.path)
        assert parsed.path in archive or parsed.path in pages, url
    assert archive <= paths, sorted(archive - paths)[:10]
    processed_articles = 0
    descriptions = []
    for route in sorted(paths & pages.keys()):
        page = pages[route]
        assert page.values('link','rel','canonical','href') == [ORIGIN+route], route
        assert page.values('meta','property','og:url','content') == [ORIGIN+route], route
        assert not any('noindex' in value.lower() for value in page.values('meta','name','robots','content')), route
        description = page.values('meta','name','description','content')
        assert len(description)==1 and description[0], route
        descriptions.extend(description)
        for kind in ('og:title','og:description','og:image'):
            values = page.values('meta','property',kind,'content')
            assert len(values)==1 and values[0], (route,kind)
        assert len(page.values('meta','name','twitter:card','content'))==1, route
        if route.startswith('/news-'):
            assert len(page.schema)==1, route
            article, = page.schema
            assert article['@context']=='https://schema.org' and article['@type']=='Article', route
            assert article['mainEntityOfPage']==ORIGIN+route and article['headline'], route
            assert article['author']['name'] and article['publisher']['name'], route
            assert article['image'].startswith(ORIGIN+'/') and (ROOT/urlsplit(article['image']).path.lstrip('/')).is_file(), route
            date.fromisoformat(article['datePublished'])
            if article.get('dateModified'):
                assert date.fromisoformat(article['dateModified'])>=date.fromisoformat(article['datePublished']), route
            processed_articles+=1
    unique(descriptions, 'indexable static descriptions')
    links = 0
    internal = paths | set(pages)
    for route,page in pages.items():
        base = page.values('base','href','/','href')
        for tag, attrs in page.tags:
            href = attrs.get('href')
            if tag!='a' or not href:
                continue
            document = ORIGIN+route
            url = urlsplit(urljoin(document if not base else ORIGIN+'/',href))
            if url.netloc!=HOST:
                continue
            if 'data-report-issue' in attrs:
                assert url.path == '/contact' and not url.query and not url.fragment, (route,'noncanonical correction link',href)
            path = unquote(url.path)
            file = ROOT / path.lstrip('/')
            assert path in internal or file.is_file(), (route,'broken link',href)
            if url.fragment and path in pages:
                assert any(x.get('id') == unquote(url.fragment) for _,x in pages[path].tags), (route,'broken anchor',href)
            links+=1
    robots = (ROOT/'robots.txt').read_text().splitlines()
    assert not any(line.lower().startswith('disallow:') and line.split(':',1)[1].strip() for line in robots), robots
    assert 'Sitemap: '+ORIGIN+'/sitemap.xml' in robots, robots
    print(f'Technical SEO audit: {len(sitemap_urls):,} shards, {len(paths):,} distinct URLs, '
          f'{len(paths & pages.keys())} indexable static pages, {links:,} internal HTML links, '
          f'{processed_articles} Article JSON-LD records. All checks passed.')

if __name__ == '__main__':
    check()
