"""Build from tracked assets + editor content. Run from repository root."""
import os, shutil, subprocess, sys, json
from pathlib import Path
from urllib.parse import urlsplit
from research_sitemap import add_research_pages
root=Path(__file__).resolve().parent.parent
os.chdir(root)
config=json.loads(Path('content/site.json').read_text())
origin=os.environ.get('SITE_URL',config['origin']).rstrip('/')
u=urlsplit(origin)
if u.scheme!='https' or not u.netloc or u.path or u.query or u.fragment:
    raise SystemExit('SITE_URL must be an HTTPS origin, such as https://theelectionstandard.com')
Path('dist').mkdir(exist_ok=True)
shutil.rmtree('dist');shutil.copytree('public','dist')
# Keep superseded photographs out of public builds until reuse rights are documented.
for filename in ('texas-2026-election-cover.webp','images.jpg','van-hollen-schumer-senate-leadership.jpg'):
    (Path('dist/uploads')/filename).unlink(missing_ok=True)
from archive_2026 import build_archive, publish_archive
build_archive()
subprocess.run(['node',str(root/'scripts'/'normalize-election-data.mjs')],check=True)
# This is a generated cache; Markdown is the source of truth.
from article_content import load_articles
articles=load_articles()
Path('content/news.json').write_text(json.dumps(articles,ensure_ascii=False,indent=2,default=str)+'\n')
env={**os.environ,'SITE_URL':origin}
for command in ['prepare-editorial.py','prepare-launch.py','prepare-search.py','finalize-editorial.py','prepare-routes.py']:
    subprocess.run([sys.executable,str(root/'scripts'/command)],env=env,check=True)
subprocess.run(['node',str(root/'scripts'/'prepare-election-insights.mjs')],env=env,check=True)
subprocess.run(['node',str(root/'scripts'/'prepare-state-insights.mjs')],env=env,check=True)
subprocess.run(['node',str(root/'scripts'/'prepare-national-analysis.mjs')],env=env,check=True)
subprocess.run([sys.executable,str(root/'scripts'/'audit-election-data.py')],env=env,check=True)
subprocess.run(['node',str(root/'scripts'/'prepare-research.mjs')],env=env,check=True)
add_research_pages(Path('dist'), origin)
subprocess.run(['node',str(root/'scripts'/'prepare-candidate-profiles.mjs')],env=env,check=True)
subprocess.run(['node',str(root/'scripts'/'prepare-home.mjs')],env=env,check=True)
publish_archive()
# Install the same consent-aware analytics loader on generated and static pages.
for page in Path('dist').rglob('*.html'):
    html=page.read_text(encoding='utf-8')
    if '/analytics.js' not in html and '</head>' in html:
        page.write_text(html.replace('</head>', '<script defer src="/analytics.js?v=regional1"></script></head>', 1), encoding='utf-8')
subprocess.run([sys.executable,str(root/'scripts'/'check-launch.py')],env=env,check=True)
subprocess.run([sys.executable,str(root/'scripts'/'audit-technical-seo.py')],env=env,check=True)
subprocess.run([sys.executable,str(root/'scripts'/'audit-content-quality.py')],env=env,check=True)
print(f'Built {len(articles)} published articles for {origin}; drafts are excluded.')

