"""Generate the landing page, news archive and article pages."""
import json
import hashlib
import math
from datetime import date
import re
from html import escape
from pathlib import Path
from upcoming_elections import render_upcoming

dist = Path('dist')
content = json.loads(Path('content/news.json').read_text())
topics = ['Election News', 'State & Local', 'Analysis', 'Government Explained']
articles = sorted(content,key=lambda article: article.get('published',''),reverse=True)
slugs = [article['slug'] for article in articles]
assert len(slugs) == len(set(slugs))
assert all(re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug) for slug in slugs)
assert all(article['category'] in topics for article in articles)

shell = (dist/'president.html').read_text().split('<header class="top">',1)[1].split('<main',1)[0]
shell = '<header class="top">' + shell
shell = re.sub(r'<a class="method".*?</a>', '', shell)
shell = shell.replace(' aria-current="page"','')

def page(filename, title, description, active, body, scripts=''):
    nav = shell.replace(f'href="{active}">',f'href="{active}" aria-current="page">')
    document = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="icon" type="image/svg+xml" href="./brand-mark.svg?v=3">
<meta property="og:site_name" content="The Election Standard">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#10131e">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description)}">
<link rel="stylesheet" href="./style.css">
<link rel="stylesheet" href="./theme.css?v=standard3">
<link rel="stylesheet" href="./editorial.css?v=upcoming-20261209">
<script type="module" src="./site-search.js"></script>
{scripts}
</head>
<body class="editorial-page">
{nav}<main class="wrap">
{body}
</main>
</body>
</html>
'''
    (dist/filename).write_text(document)

def reading_time(article):
    return max(1,math.ceil(article['wordCount']/180))

def image_tag(article, eager=False):
    return f'<img src="{escape(article["cover"])}" alt="" width="1200" height="720" loading="{("eager" if eager else "lazy")}" decoding="async">'

def article_card(article, archive=False, variant=''):
    category=escape(article['category'])
    attribute=f' data-news-category="{category}" data-news-slug="{article["slug"]}"' if archive else ''
    return f'''<article class="editorial-card news-card {variant}"{attribute}>
<a class="news-card-image" href="./news-{article['slug']}.html" tabindex="-1" aria-hidden="true">{image_tag(article,variant=='lead-story')}</a>
<div class="news-card-copy"><div class="editorial-meta"><span>{escape(article['type'])}</span><span>{category}</span></div>
<h3><a href="./news-{article['slug']}.html">{escape(article['title'])}</a></h3>
<p>{escape(article['summary'])}</p>
<div class="news-card-foot"><time datetime="{article['published']}">{date.fromisoformat(article['published']).strftime('%b %d, %Y').replace(' 0',' ')}</time><span>{reading_time(article)} min read</span></div></div>
</article>'''

(dist/'illustrations').mkdir(exist_ok=True)

def tool_art(kind):
    # Editorial illustrations, not a second set of election results.
    states = json.loads((dist/'data/states.json').read_text())
    def illustration_path(path):
        # Simplified coastline for small editorial illustrations only.
        def simplify(points):
            if len(points)<3: return points
            a,b=points[0],points[-1]
            dx,dy=b[0]-a[0],b[1]-a[1]
            def distance(p):
                t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy))) if dx or dy else 0
                return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2
            i=max(range(1,len(points)-1),key=lambda i:distance(points[i]))
            if distance(points[i])<=4: return [a,b]
            return simplify(points[:i+1])[:-1]+simplify(points[i:])
        rings=[]
        for ring in path.split('Z'):
            points=[tuple(map(float,p)) for p in re.findall(r'(-?[0-9.]+),(-?[0-9.]+)',ring)]
            if len(points)<3: continue
            points=simplify(points+[points[0]])[:-1]
            if len(points)>=3: rings.append('M'+'L'.join(f'{x:.1f},{y:.1f}' for x,y in points)+'Z')
        return ''.join(rings)
    def mini_map(x, y, width, height, variant=0):
        paths = ''.join(f'<path d="{illustration_path(v[2])}" fill="{["#5e9bf1", "#b76a87", "#7197c6", "#506987"][(i+variant)%4]}" stroke="#17233b" stroke-width="2"/>' for i,v in enumerate(states.values()))
        scale = min(width/1040,height/625)
        tx,ty = x+(width-1040*scale)/2+68*scale,y+(height-625*scale)/2
        return f'<g transform="translate({tx:.3f} {ty:.3f}) scale({scale:.5f})">{paths}</g>'
    if kind == 'federal':
        body = mini_map(24,2,264,144)+'<circle cx="248" cy="116" r="20" fill="#d9e5ff"/><path d="M237 117h22m-19-4h16m-16 9v-9m7 9v-9m7 9v-9m-17-4 11-7 11 7Z" fill="none" stroke="#263858" stroke-width="2"/>'
    elif kind == 'results':
        body = '<text x="22" y="61" fill="#edf3ff" font-size="42" font-weight="800" letter-spacing="-2">2026</text><path d="M24 79h256M24 104h256M24 129h256" stroke="#334564" stroke-width="10" stroke-linecap="round"/><path d="M24 79h149M24 104h113M24 129h189" stroke="#5ca9ff" stroke-width="10" stroke-linecap="round"/><path d="M187 79h93M151 104h129M227 129h53" stroke="#f47c89" stroke-width="10" stroke-linecap="round"/><path d="m234 36 8 8 17-18" fill="none" stroke="#c2d6f9" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    elif kind == 'state':
        import math
        seats = ''
        for radius,n in [(37,10),(56,14),(75,18)]:
            for i in range(n):
                theta = math.pi+i*math.pi/(n-1)
                x,y = 154+radius*math.cos(theta),122+radius*math.sin(theta)
                seats += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="5" fill="{("#62aaff" if i<n*.53 else "#f47c89")}"/>'
        body = seats+'<path d="M133 123h42" stroke="#d3e1fb" stroke-width="3" stroke-linecap="round"/><path d="M146 32h16m-8-10v10" stroke="#849ecb" stroke-width="2"/>'
    else:
        body = mini_map(8,15,135,108)+mini_map(167,15,135,108,1)+'<path d="M155 18v114" stroke="#7188af" stroke-dasharray="3 5"/><circle cx="155" cy="74" r="15" fill="#d7e4fc"/><path d="M149 70h12m-12 7h12" stroke="#293f64" stroke-width="2"/>'
    (dist/'illustrations'/f'{kind}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 310 150">{body}</svg>')
    version = hashlib.sha256((dist/'illustrations'/f'{kind}.svg').read_bytes()).hexdigest()[:10]
    return f'<img class="home-tool-art" src="./illustrations/{kind}.svg?v={version}" alt="" width="310" height="150" loading="lazy">'

def tool_card(title, description, url, kind, label):
    return f'''<a class="editorial-card home-tool tool-{kind}" href="{url}">
<div class="home-tool-visual">{tool_art(kind)}<span class="home-tool-label">{label}</span></div>
<div class="home-tool-copy"><h3>{title}</h3><p>{description}</p><span class="home-tool-open">Explore</span></div>
</a>'''

tools = ''.join([
    tool_card('2026 Results','Follow House, Senate, and governor races with vote totals and reporting coverage.','./midterms.html','results','The latest races'),
    tool_card('Federal Elections','Explore presidential elections since 1928, plus U.S. House and Senate results.','./president.html','federal','America, county by county'),
    tool_card('State Explorer','Discover who controls each state, its voting history, and its legislature.','./states.html','state','Your state government'),
    tool_card('Compare Elections','Put two presidential elections side by side and see where the vote shifted.','./compare.html','compare','Two elections. A new perspective.'),
])
latest = ''.join(article_card(article) for article in articles[:3])
page('index.html','U.S. Election Results and County Maps | The Election Standard',
     'Explore presidential results since 1928, county election maps, 2026 House, Senate and governor races, plus vote-volume, swing and comparison tools.', './', f'''
<section class="home-hero">
<div class="home-intro"><span class="news-eyebrow home-tagline">See how America voted.</span><h1>U.S. election results.<br>County by county.</h1><p>An independent election research platform combining historical returns, original statistical analysis and interactive maps. Explore presidential results since 1928 and discover how America’s vote changes over time.</p>
<div class="editorial-actions"><a class="editorial-primary" href="./midterms.html">Explore 2026 results</a><a class="editorial-secondary" href="/insights/">Discover Election Insights ↗</a></div></div>
<a class="home-map-preview" href="./president.html" aria-label="Open the 2024 presidential election map">
<div class="home-map-heading"><strong>2024 presidential vote</strong><span aria-hidden="true">↗</span></div>
<svg id="home-map" viewBox="-68 0 1040 625" aria-hidden="true"></svg>
<div class="home-map-legend"><span class="dem-text">● Democratic</span><span class="rep-text">● Republican</span><span>Open map</span></div>
</a>
</section>
{render_upcoming()}
<section class="home-section" aria-labelledby="explore-heading"><div class="editorial-section-heading"><h2 id="explore-heading">Explore The Standard</h2><a href="./builder.html">Build a mock map ↗</a></div><div class="home-tools">{tools}</div></section>
<section class="home-section home-guide" aria-labelledby="election-results-heading">
<div class="home-guide-intro"><span class="news-eyebrow">THE RESULTS, WITH CONTEXT</span><h2 id="election-results-heading">Election maps that put the numbers in perspective.</h2><p>The Election Standard brings U.S. election results, county vote totals, and state government information into one place. Start with an election map, select a state, and explore available county returns to see candidate names, vote shares, and winning margins.</p></div>
<div class="home-guide-grid">
<section aria-labelledby="presidential-archive-heading"><h3 id="presidential-archive-heading">Presidential results since 1928</h3><p>Explore the <a href="./president.html">presidential election archive</a> from 1928 through 2024. County election maps show where candidates won and how close each contest was. Historical county coverage varies, so check the source notes before comparing results across years.</p></section>
<section aria-labelledby="election-map-tools-heading"><h3 id="election-map-tools-heading">Compare elections, swing, and vote volume</h3><p><a href="./compare.html">Compare two presidential elections</a> to follow changes in vote share and margin. On a state map, switch to vote-volume bubbles to see how many votes counties contributed, or use swing arrows to see the direction and size of a shift.</p></section>
<section aria-labelledby="federal-state-results-heading"><h3 id="federal-state-results-heading">Federal races and state government</h3><p>Browse the saved <a href="./midterms.html">2026 House, Senate, and governor results</a> with candidate totals, race calls, and source reporting percentages where available. Visit the <a href="./states.html">State Explorer</a> for government control snapshots, or read our <a href="./news.html">election guides and political analysis</a> for more context.</p></section>
</div>
<p class="home-guide-coverage">Know what you’re viewing: historical and county coverage varies; the 2026 results are a saved snapshot, not a live feed. Read <a href="/methodology">Methodology &amp; Coverage</a> for sources and limitations.</p>
</section>
<section class="home-section" aria-labelledby="latest-heading"><div class="editorial-section-heading"><h2 id="latest-heading">Original reporting &amp; analysis</h2><a href="./news.html">All articles ↗</a></div>
<p class="home-editorial-deck">Independent political analysis, election explainers and stories behind the numbers.</p><div class="editorial-grid">{latest}</div></section>
<footer id="sources" class="editorial-footer"><a href="/methodology">Data &amp; methodology</a><a href="./news.html">News</a></footer>
''','<script type="module" src="./home.js"></script><script type="module" src="/upcoming-elections.js?v=20261209"></script>')

filters=''.join(f'<button type="button" data-news-filter="{escape(topic)}" aria-pressed="{str(topic=="All").lower()}">{escape(topic)}</button>' for topic in ['All',*topics])
featured=(article_card(articles[0],variant='lead-story')+'<div class="news-featured-side">'+''.join(article_card(a,variant='side-story') for a in articles[1:3])+'</div>') if articles else ''
cards=''.join(article_card(a,archive=True) for a in articles)
page('news.html','News & Analysis · The Election Standard',
     'Election maps, state government, and the stories behind the vote. Explore original guides and sourced explainers from The Election Standard.','./news.html',f'''
<section class="news-intro"><div><span class="news-eyebrow">THE STANDARD EXPLAINS</span><h1>Understand the vote.<br><em>Know your government.</em></h1><p>Go beyond the headline with visual guides to elections, the maps behind the numbers, and the government closest to you.</p></div><div class="news-edition"><span>THE ELECTION STANDARD</span><strong>News &amp; analysis</strong><small>Independent guides. Clear explanations.</small></div></section>
<section id="news-featured" class="news-featured" aria-label="Featured map guides">{featured}</section>
<section class="news-library" aria-labelledby="stories-heading"><div class="editorial-section-heading"><h2 id="stories-heading">Latest stories</h2><span class="news-library-note">Election literacy, one story at a time.</span></div>
<div class="news-controls"><div class="news-filters" role="group" aria-label="Article topic">{filters}</div><div class="control"><label for="news-query">Search the newsroom</label><input type="search" id="news-query" placeholder="Try maps, districts, or governors"></div></div>
<p id="news-status" role="status"></p><div id="news-empty" class="news-empty" hidden><h3>No stories found</h3><p>Try a broader search or another topic.</p><button type="button" id="news-reset" class="editorial-secondary">Show all stories</button></div>
<section class="editorial-grid news-story-grid" aria-label="All articles">{cards}</section><button type="button" id="news-more" class="editorial-secondary" hidden>Load more stories</button></section>
<aside class="news-explains"><span class="news-eyebrow">THE STANDARD EXPLAINS</span><h2>Less jargon. More understanding.</h2><p>Our first collection is a library of map guides and civic explainers. Each article separates what a graphic shows from what it can’t tell you—and links you to the tools and sources to explore further.</p><a class="editorial-secondary" href="./states.html">Explore your state</a></aside>
<footer class="editorial-footer"><a href="./">The Election Standard home</a><a href="./president.html#sources">Election data &amp; methodology</a><span>Guides and explainers are labeled by article type.</span></footer>
''','<script type="module" src="./news.js?v=news20261122"></script>')

for article in articles:
    title=escape(article['title']);summary=escape(article['summary'])
    author_name = str(article.get('author') or '').strip()
    byline = '<a href="/about#greg-ashby">Greg Ashby</a>' if author_name == 'Greg Ashby' else escape(author_name or 'The Election Standard')
    author = {'@type': 'Person', 'name': author_name} if author_name else {'@type': 'Organization', 'name': 'The Election Standard'}
    published=date.fromisoformat(article['published']).strftime('%B %d, %Y').replace(' 0',' ')
    headings=[]
    def heading(match):
        i=len(headings); text=re.sub('<[^>]+>','',match[2]); headings.append((i,text))
        return f'<h{match[1]} id="section-{i}">{match[2]}</h{match[1]}>'
    sections=re.sub(r'<h([234])>(.*?)</h\1>',heading,article['bodyHtml'],flags=re.S)
    toc=''.join(f'<a href="#section-{i}">{escape(h)}</a>' for i,h in headings)
    updated=(f'<span>Updated <time datetime="{article["updated"]}">{article["updated"]}</time></span>' if article['updated'] else '')
    takeaway=(f'<aside class="article-takeaway"><span class="news-eyebrow">THE TAKEAWAY</span><p>{escape(article["takeaway"])}</p></aside>' if article['takeaway'] else '')
    related_tool=(f'<div class="article-tool"><h2>See it for yourself</h2><a class="editorial-primary" href="{escape(article["link"][1])}">{escape(article["link"][0])}</a></div>' if article['link'][1] else '')
    sources_html=(f'<section class="article-sources" id="article-sources"><h2>Sources &amp; further reading</h2><ul>'+''.join(f'<li><a href="{escape(url)}">{escape(label)}</a></li>' for label,url in article['sources'])+'</ul></section>' if article['sources'] else '')
    if article['sources']:toc+='<a href="#article-sources">Sources &amp; further reading</a>'
    sources=''.join(f'<li><a href="{escape(url)}">{escape(label)}</a></li>' for label,url in article['sources'])
    related=[a for a in articles if a['slug']!=article['slug'] and a['category']==article['category']][:2]
    if len(related)<2:related += [a for a in articles if a['slug']!=article['slug'] and a not in related][:2-len(related)]
    label,href=article['link']
    structured=json.dumps({'@context':'https://schema.org','@type':'Article','headline':article['title'],'description':article['summary'],'datePublished':article['published'],'author':author,'publisher':{'@type':'Organization','name':'The Election Standard'},'articleSection':article['category']},ensure_ascii=False).replace('<','\u003c')
    page('news-'+article['slug']+'.html',article['title']+' · The Election Standard',article['summary'],'./news.html',f'''
<article class="news-article"><a class="news-back" href="./news.html">All stories</a><header class="article-header"><div class="editorial-meta"><span>{escape(article['type'])}</span><span>{escape(article['category'])}</span></div><h1>{title}</h1><p class="article-deck">{summary}</p><div class="article-byline"><span>By <strong>{byline}</strong></span><time datetime="{article['published']}">{published}</time>{updated}<span>{reading_time(article)} min read</span><button type="button" class="article-copy" id="article-copy">Copy link</button><span id="copy-status" role="status"></span></div></header>
<figure class="article-figure"><img src="{escape(article['cover'])}" alt="{escape(article['imageAlt'])}" width="1200" height="720" fetchpriority="high"><figcaption>{escape(article['caption'])}</figcaption></figure>
<div class="article-layout"><div class="article-content">{takeaway}{sections}{related_tool}{sources_html}</div><aside class="article-contents"><nav aria-label="In this article"><span class="news-eyebrow">IN THIS ARTICLE</span>{toc}</nav></aside></div></article>
<section class="article-related" aria-labelledby="related-heading"><div class="editorial-section-heading"><h2 id="related-heading">Keep exploring</h2><a href="./news.html">All stories</a></div><div class="editorial-grid">{''.join(article_card(a) for a in related)}</div></section><footer class="editorial-footer"><a href="./news.html">News &amp; analysis</a><a href="./president.html#sources">Election data &amp; methodology</a></footer>
''',f'<script type="application/ld+json">{structured}</script><script type="module" src="./article.js?v=news20261122"></script>')
