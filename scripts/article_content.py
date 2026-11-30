"""Load editor-managed articles; keep drafts outside every public output."""
import re
from pathlib import Path
from datetime import date, datetime
from urllib.parse import urlsplit
import yaml
import markdown
import bleach

TOPICS = ['Election News', 'State & Local', 'Analysis', 'Government Explained']
TAGS = ['p','br','h2','h3','h4','strong','em','del','s','a','ul','ol','li','blockquote','pre','code','hr','img','table','thead','tbody','tr','th','td','sup','sub']
def safe_url(value):
    value = str(value or '').strip()
    if not value: return ''
    parsed = urlsplit(value)
    if parsed.scheme and parsed.scheme not in ('https','http','mailto'): raise ValueError('Use a web link, site path, or email link: '+value)
    if value.startswith('//') or '\\' in value: raise ValueError('Unsupported link: '+value)
    return value

def iso(value):
    if isinstance(value, datetime): return value.date().isoformat()
    if isinstance(value, date): return value.isoformat()
    return date.fromisoformat(str(value)).isoformat()

def load_articles():
    result=[]; slugs=set()
    for file in sorted(Path('content/articles').glob('*.md')):
        try:
            raw=file.read_text(encoding='utf-8')
            match=re.match(r'\A---\r?\n(.*?)\r?\n---\r?\n(.*)\Z',raw,re.S)
            if not match: raise ValueError('Missing YAML front matter')
            a=yaml.safe_load(match[1]) or {}; status=a.get('status','draft')
            if status not in ('draft','published'): raise ValueError('Status must be draft or published')
            if status=='draft': continue
            for field in ['title','slug','summary','category','type','date','cover','imageAlt']:
                if not isinstance(a.get(field), (str,date)) or not str(a[field]).strip(): raise ValueError('Missing '+field)
            if not re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*',a['slug']): raise ValueError('Slug must use lowercase words separated by hyphens')
            if a['slug'] in slugs: raise ValueError('Duplicate slug: '+a['slug'])
            slugs.add(a['slug'])
            if a['category'] not in TOPICS: raise ValueError('Unknown category')
            a['published']=iso(a['date']); a['updated']=iso(a['updated']) if a.get('updated') else ''
            if a['updated'] and a['updated']<a['published']: raise ValueError('Updated date precedes publication date')
            a['cover']=safe_url(a['cover'])
            if not a['cover'].startswith('/') or a['cover'].startswith('//'): raise ValueError('Choose an uploaded cover image')
            image=Path('dist')/a['cover'].lstrip('/')
            if '..' in Path(a['cover']).parts or not image.is_file(): raise ValueError('Cover image does not exist: '+a['cover'])
            if image.suffix.lower() not in ['.png','.jpg','.jpeg','.webp','.gif','.svg','.avif']: raise ValueError('Unsupported image type')
            a['caption']=str(a.get('caption') or ''); a['takeaway']=str(a.get('takeaway') or '')
            label=str(a.get('relatedLabel') or ''); link=safe_url(a.get('relatedUrl'))
            if bool(label)!=bool(link): raise ValueError('Fill both related link fields, or leave both blank')
            a['link']=[label,link]
            a['sources']=[[str(s['label']),safe_url(s['url'])] for s in a.get('sources',[]) if s.get('label') and s.get('url')]
            body=match[2].strip()
            if not body: raise ValueError('Published articles need article text')
            rendered=markdown.markdown(body,extensions=['extra','sane_lists'])
            a['bodyHtml']=bleach.clean(rendered,tags=TAGS,attributes={'a':['href','title'],'img':['src','alt','title'],'th':['scope'],'ol':['start']},protocols=['http','https','mailto'],strip=True)
            a['wordCount']=len(re.sub('<[^>]*>',' ',a['bodyHtml']).split())
            a['sections']=[]
            result.append(a)
        except Exception as error:
            raise ValueError(f'{file}: {error}') from error
    return sorted(result,key=lambda a:(a['published'],a['type']=='Map guide',a['slug']),reverse=True)
