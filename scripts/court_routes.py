"""Write standalone state court pages after shared navigation has been built."""
import json
import re
from html import escape
from xml.etree import ElementTree as ET

def write_courts(root, origin, states, ns):
    source = root / 'judiciary.html'
    template = source.read_text()
    courts = json.loads((root / 'courts.json').read_text())
    sitemap = root / 'sitemaps/pages.xml'
    pages = ET.parse(sitemap)
    folder = root / 'state/judiciary'
    folder.mkdir(parents=True, exist_ok=True)
    links = []
    for item in sorted(states.values(), key=lambda s: s['name']):
        code = item['abbreviation']
        if code not in courts:
            continue
        court = courts[code]
        path = '/state/judiciary/' + item['slug']
        court_name = court['court']
        title = escape(court_name if item['name'].lower() in court_name.lower() else item['name'] + ' ' + court_name)
        url = origin + path
        page = template.replace('State Judiciary ·', title + ' ·').replace(
            'id="court-title" aria-live="polite">State Judiciary', 'id="court-title" aria-live="polite">' + title)
        page = page.replace(origin + '/judiciary"', url + '"').replace('href="/judiciary#', 'href="' + path + '#')
        description = escape(f"Explore the {court['court']} of {item['name']}, including judicial selection, terms and the court’s history.", quote=True)
        for attribute, value in [
            ('name="description"', description),
            ('property="og:description"', description),
            ('property="og:title"', title + ' · The Election Standard')
        ]:
            pattern = rf'(<meta {attribute} content=")[^"]*"'
            page = re.sub(pattern, lambda match: match[1] + value + '"', page)
        (folder / (item['slug'] + '.html')).write_text(page)
        links.append(f'<a href="{path}">{escape(item["name"])}</a>')
        ET.SubElement(ET.SubElement(pages.getroot(),ns+'url'),ns+'loc').text = url
    source.write_text(template.replace('Loading courts…', '<div class="court-list">' + ''.join(links) + '</div>'))
    pages.write(sitemap, encoding='utf-8', xml_declaration=True)
