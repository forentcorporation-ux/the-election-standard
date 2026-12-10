"""Render a source-linked homepage schedule at build time, with no API calls."""
import json
from datetime import date, datetime
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo


def upcoming_events(data, today):
    return sorted((event for event in data['elections'] if date.fromisoformat(event['date']) >= today),
                  key=lambda event: (event['date'], event['state']))


def render_upcoming(data=None, today=None):
    if data is None:
        data = json.loads(Path('content/upcoming-elections.json').read_text())
    if today is None:
        today = datetime.now(ZoneInfo('America/New_York')).date()
    rows = []
    for index, event in enumerate(upcoming_events(data, today)):
        day = date.fromisoformat(event['date'])
        extra = ' upcoming-extra' if index >= 3 else ''
        rows.append(f'''<a class="upcoming-event{extra}" data-election-date="{day.isoformat()}" href="{escape(event['source'], quote=True)}" aria-label="{escape(event['state'] + ': ' + event['title'] + ', ' + day.strftime('%B %d, %Y') + '. Official election information', quote=True)}">
<time class="upcoming-date" datetime="{day.isoformat()}"><span>{day.strftime('%b')}</span><strong>{day.day}</strong><small>{day.year}</small></time>
<span class="upcoming-copy"><strong>{escape(event['state'])}</strong><span>{escape(event['title'])}</span><small class="upcoming-description">{escape(event['description'])}</small></span><span class="upcoming-arrow" aria-hidden="true">↗</span></a>''')
    empty = '' if not rows else ' hidden'
    return f'''<section class="upcoming-banner" aria-labelledby="upcoming-heading" data-upcoming-banner>
<div class="upcoming-heading"><div><span class="upcoming-eyebrow">LOOKING AHEAD</span><h2 id="upcoming-heading">Upcoming elections</h2></div><button class="upcoming-toggle" type="button" aria-expanded="false" aria-controls="upcoming-events" data-upcoming-toggle hidden>More dates <span aria-hidden="true">↓</span></button></div>
<div class="upcoming-events" id="upcoming-events">{''.join(rows)}</div>
<p class="upcoming-empty"{empty}>More election dates will be added as they are verified.</p>
<p class="upcoming-note">{escape(data['coverage'])} <span>Verified <time datetime="{escape(data['verified'])}">{date.fromisoformat(data['verified']).strftime('%b %d, %Y').replace(' 0', ' ')}</time> · Official sources linked above.</span></p>
<noscript><p class="upcoming-note">Schedule as of this page’s build. Check official sources for the latest dates.</p></noscript>
</section>'''
