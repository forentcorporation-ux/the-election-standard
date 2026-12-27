"""Focused checks for launch pages, public metadata, reports, and asset links."""
import json,re,xml.etree.ElementTree as ET
from pathlib import Path
from html.parser import HTMLParser
from source_catalog import collect_sources
from urllib.parse import urlsplit,unquote
root=Path('dist');errors=[];pages=list(root.glob('*.html'));checked=0
class Page(HTMLParser):
 def __init__(self):super().__init__();self.ids=[];self.links=[];self.elements=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs);self.elements.append((tag,a))
  if 'id' in a:self.ids.append(a['id'])
  for k in ['src','href']:
   if k in a:self.links.append(a[k])
dynamic_routes=set()
for shard in (root/'sitemaps').glob('*.xml'):
 for loc in ET.parse(shard).findall('.//{*}loc'):
  if loc.text:
   dynamic_routes.add(urlsplit(loc.text).path.rstrip('/'))
parsed={}
for f in pages:
 p=Page();p.feed(f.read_text());parsed[f.name]=p
for f in pages:
 p=parsed[f.name];s=f.read_text()
 if len(set(p.ids))!=len(p.ids):errors.append((f.name,'duplicate IDs'))
 for link in p.links:
  u=urlsplit(link)
  if u.scheme or u.netloc:continue
  name=unquote(u.path).removeprefix('./') or f.name
  if name=='/':name='index.html'
  if name.startswith('/'):name=name[1:]
  target=root/name
  if not target.exists() and not Path(name).suffix:
   name += '.html'
   target=root/name
  if not target.exists():
   if u.path.rstrip('/') in dynamic_routes:
    checked+=1;continue
   errors.append((f.name,'missing asset',link));continue
  if u.fragment and name.endswith('.html') and name in parsed and u.fragment not in parsed[name].ids:errors.append((f.name,'missing anchor',link))
  checked+=1
 if '<main' in s:
  assert 'class="skip-link"' in s,f.name
  assert 'class="site-footer"' in s,f.name
  for name in ['about','methodology','contact','privacy','terms','corrections','editorial-standards']:
   assert f'href="/{name}"' in s,(f.name,name)
 if f.name not in ['profiles.html']:
  for kind in ['rel="canonical"','property="og:image"','name="twitter:card"']:assert kind in s,(f.name,kind)
for f in ['contact.js','site-info.js']:
 s=(root/f).read_text();assert 'fetch(' not in s,'Reports must not be posted to an undisclosed backend'
assert 'mailto:forentcorporation@gmail.com' in (root/'contact.js').read_text()
assert 'not a certification record' in (root/'results-2026.html').read_text()
assert not (root/'midterms.html').exists() and '/midterms /results-2026 301' in (root/'_redirects').read_text()
assert '/midterms' not in (root/'index.html').read_text()
assert '/results-2026' in dynamic_routes and '/midterms' not in dynamic_routes
for office in ['house','senate','governor']:
 assert '/'+office+'/2026' in dynamic_routes
assert 'Austin Arthur' in (root/'about.html').read_text()
assert (root/'images/austin-arthur.webp').exists()
# Required policy pages must survive generation, navigation, and source-register assembly.
for name in ['terms.html','corrections.html']:
 assert name in parsed, name
 assert len((root/name).read_text())>1500,name
method_links=set(parsed['methodology.html'].links)
for records in collect_sources(root):
 for url in records:assert url in method_links,('missing methodology citation',url)
privacy=(root/'privacy.html').read_text()
for term in ['Google','cookies','third-party','web beacons','IP address','https://adssettings.google.com/']:
 assert term in privacy,('missing privacy disclosure',term)
assert 'mailto:forentcorporation@gmail.com' in (root/'contact.html').read_text()
assert 'action=' not in (root/'contact.html').read_text(),'The report builder must not imply on-site delivery'
tree=ET.parse(root/'sitemap.xml');locations=tree.findall('.//{*}loc');assert len(locations)>=20
assert (root/'share-card.png').exists()
for e in errors:print('FAIL',*e)
assert not errors,f'{len(errors)} invalid local links'
print(f'Validated {len(pages)} HTML pages, {checked} local references, metadata, policy links, skip navigation, snapshot notice, sitemap and email-only report handling.')
