"""Exercise the actual publish/unpublish build, not only template output."""
from pathlib import Path
import subprocess,sys,json,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parent.parent
import os
os.chdir(root)
article=Path('content/articles/editor-check.md');cover=Path('public/uploads/editor-check.svg')
front='''---
title: Editor integration check
slug: editor-check
status: STATUS
date: '2026-11-29'
category: Analysis
type: Explainer
summary: A temporary publishing check.
cover: /uploads/editor-check.svg
imageAlt: Temporary test graphic
---

## Read the results

A **bold** sentence with a [map](/president.html).

- First item
- Second item

![Inline image](/uploads/editor-check.svg)

<script>alert('unsafe')</script><img src="/uploads/editor-check.svg" onerror="alert(1)">
'''
def build():subprocess.run([sys.executable,'scripts/build.py'],check=True,stdout=subprocess.DEVNULL)
def listed():return '\n'.join(Path(p).read_text() for p in ['dist/index.html','dist/news.html','dist/data/site-search.json','dist/sitemap.xml','dist/feed.xml'])
try:
    cover.write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="blue"/></svg>')
    article.write_text(front.replace('STATUS','draft'));build()
    assert 'editor-check' not in listed();assert not Path('dist/news-editor-check.html').exists()
    article.write_text(front.replace('STATUS','published'));build()
    page=Path('dist/news-editor-check.html').read_text()
    assert '<strong>bold</strong>' in page and '<li>First item</li>' in page
    assert 'onerror=' not in page and "<script>alert('unsafe')</script>" not in page
    for p in ['dist/index.html','dist/news.html','dist/data/site-search.json','dist/sitemap.xml','dist/feed.xml']:assert 'editor-check' in Path(p).read_text(),p
    assert 'https://theelectionstandard.com/news-editor-check.html' in page
    assert 'https://theelectionstandard.com/uploads/editor-check.svg' in page
    article.write_text(front.replace('STATUS','draft'));build()
    assert not Path('dist/news-editor-check.html').exists();assert 'editor-check' not in listed()
    print('Passed draft exclusion, publish, rich text, image, metadata, discovery, sanitization, and unpublish checks.')
finally:
    article.unlink(missing_ok=True);cover.unlink(missing_ok=True);build()
