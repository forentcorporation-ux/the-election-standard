// Dates are embedded in the HTML at build time; no visitor API requests.
export function electionDateKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function refreshSchedule(banner, today = electionDateKey()) {
  const events = [...banner.querySelectorAll('[data-election-date]')];
  const upcoming = events.filter(event => event.dataset.electionDate >= today);
  for (const event of events) event.hidden = event.dataset.electionDate < today;
  upcoming.forEach((event, index) => event.classList.toggle('upcoming-extra', index >= 3));
  const button = banner.querySelector('[data-upcoming-toggle]');
  button.hidden = upcoming.length <= 3;
  banner.querySelector('.upcoming-empty').hidden = upcoming.length > 0;
}

if (typeof document !== 'undefined') {
  for (const banner of document.querySelectorAll('[data-upcoming-banner]')) {
    refreshSchedule(banner);
    banner.querySelector('[data-upcoming-toggle]').addEventListener('click', event => {
      const button = event.currentTarget;
      const expanded = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(expanded));
      button.innerHTML = expanded ? 'Fewer dates <span aria-hidden="true">↑</span>' : 'More dates <span aria-hidden="true">↓</span>';
      banner.classList.toggle('is-expanded', expanded);
    });
    // Refresh after midnight or when returning to a long-open homepage.
    setInterval(() => refreshSchedule(banner), 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshSchedule(banner);
    });
  }
}
