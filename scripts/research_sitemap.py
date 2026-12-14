"""Register generated research pages in the existing static sitemap shard."""
from pathlib import Path
from xml.etree import ElementTree as ET

def add_research_pages(root: Path, origin: str):
    file = root / 'sitemaps/pages.xml'
    tree = ET.parse(file)
    namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    ET.register_namespace('', namespace)
    ns = '{' + namespace + '}'
    existing = {node.text for node in tree.iter(ns + 'loc')}
    for page in sorted((root / 'insights').rglob('index.html')):
        url = origin + '/' + page.parent.relative_to(root).as_posix() + '/'
        if url not in existing:
            entry = ET.SubElement(tree.getroot(), ns + 'url')
            ET.SubElement(entry, ns + 'loc').text = url
    tree.write(file, encoding='utf-8', xml_declaration=True)
