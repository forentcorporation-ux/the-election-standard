"""Finish article metadata and remove inherited host references."""
import os,json,re
from pathlib import Path
from html import escape
from datetime import date,datetime,timezone
from email.utils import format_datetime
import xml.etree.ElementTree as ET
cfg=json.loads(Path('content/site.json').read_text()); origin=os.environ.get('SITE_URL',cfg['origin']).rstrip('/')
articles=json.loads(Path('content/news.json').read_text())
old='https://ballot-atlas-s1t1z.axstina.chatgpt.site'
for path in Path('dist').glob('*.html'):
    text=path.read_text().replace(old,origin)
    text=text.replace('</head>','<link rel="alternate" type="application/rss+xml" title="The Election Standard articles" href="/feed.xml"></head>')
    if path.name.startswith('news-'):
        a=next(a for a in articles if path.name=='news-'+a['slug']+'.html')
        schema={'@context':'https://schema.org','@type':'Article','headline':a['title'],'description':a['summary'],'datePublished':a['published'],'author':{'@type':'Organization','name':cfg['name']},'publisher':{'@type':'Organization','name':cfg['name']},'image':origin+a['cover'],'mainEntityOfPage':origin+'/'+path.name,'articleSection':a['category']}
        author_name = str(a.get('author') or '').strip()
        if author_name:
            schema['author'] = {'@type': 'Person', 'name': author_name}
        if a['updated']:schema['dateModified']=a['updated']
        structured=json.dumps(schema,ensure_ascii=False).replace('<','\\u003c')
        text=re.sub(r'(<script type="application/ld\+json">).*?(</script>)',lambda m:m[1]+structured+m[2],text,flags=re.S)
    path.write_text(text)
feed=ET.Element('rss',version='2.0');channel=ET.SubElement(feed,'channel')
for k,v in [('title',cfg['name']),('link',origin+'/news.html'),('description','Election analysis, map guides, and government explained.')]:ET.SubElement(channel,k).text=v
for a in articles:
    item=ET.SubElement(channel,'item');url=origin+'/news-'+a['slug']+'.html'
    for k,v in [('title',a['title']),('link',url),('guid',url),('description',a['summary']),('category',a['category']),('pubDate',format_datetime(datetime.combine(date.fromisoformat(a['published']),datetime.min.time(),tzinfo=timezone.utc)))]:ET.SubElement(item,k).text=v
ET.ElementTree(feed).write('dist/feed.xml',encoding='utf-8',xml_declaration=True)
# Genuine publication/update dates only; never label a rebuild as an editorial revision.
ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
ET.register_namespace('',ns[1:-1]);tree=ET.parse('dist/sitemap.xml')
for row in tree.getroot():
    url=row.find(ns+'loc').text
    for a in articles:
        if url.endswith('/news-'+a['slug']+'.html'):ET.SubElement(row,ns+'lastmod').text=a['updated'] or a['published']
tree.write('dist/sitemap.xml',encoding='utf-8',xml_declaration=True)
