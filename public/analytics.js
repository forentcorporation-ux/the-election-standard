(() => {
  if (location.hostname !== 'theelectionstandard.com' || window.__tesAnalytics) return;
  window.__tesAnalytics = true;

  const id = 'G-GYRC15XD5V';
  const key = 'tes-analytics-consent';
  const disableKey = 'ga-disable-' + id;
  const hasSignal = () => navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1';
  let choice = null, canStore = false, loaded = false, mode = 'pending';
  window[disableKey] = true;
  try {
    const stored = localStorage.getItem(key);
    choice = stored === 'yes' || stored === 'no' ? stored : null;
    localStorage.setItem(key + '-check', '1');
    localStorage.removeItem(key + '-check');
    canStore = true;
  } catch {}

  function permitted() {
    return !hasSignal() && (mode === 'default' || mode === 'opt-in') &&
      choice !== 'no' && (choice === 'yes' || (mode === 'default' && canStore));
  }

  function start() {
    if (!permitted()) return;
    window[disableKey] = false;
    if (loaded) return;
    loaded = true;
    // Keep measurement commands separate from the site's advertising integration.
    window.tesAnalyticsDataLayer = window.tesAnalyticsDataLayer || [];
    function gtag() { window.tesAnalyticsDataLayer.push(arguments); }
    gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', id, {
      allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: location.origin + location.pathname
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id + '&l=tesAnalyticsDataLayer';
    document.head.append(script);
  }

  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Analytics preferences');
  panel.style.cssText = 'position:fixed;bottom:12px;left:12px;right:12px;max-width:460px;padding:16px;background:#fff;color:#172033;border:1px solid #bbb;border-radius:12px;z-index:9999;box-shadow:0 4px 20px #0003;font:14px system-ui';
  panel.hidden = true;
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  panel.append(message);
  const privacy = document.createElement('a');
  privacy.href = '/privacy';
  privacy.textContent = 'Privacy policy';
  panel.append(privacy);
  const button = (label, action) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.style.cssText = 'margin:4px;padding:8px 12px;cursor:pointer';
    el.onclick = action;
    panel.append(el);
    return el;
  };
  const allow = button('Allow analytics', () => choose('yes'));
  const decline = button('Decline analytics', () => choose('no'));
  button('Close', () => { panel.hidden = true; settings.focus(); });

  function render() {
    const blocked = mode === 'blocked' || hasSignal();
    allow.disabled = blocked || mode === 'pending' || mode === 'unavailable';
    decline.disabled = false;
    message.textContent = blocked ? 'Analytics is off because your browser sent an opt-out signal.' :
      mode === 'pending' ? 'Checking analytics preferences…' :
      mode === 'unavailable' ? 'Analytics is off because we could not check your regional privacy settings. Try again on your next visit.' :
      permitted() ? 'Google Analytics is on to help us understand website usage. You can turn it off here.' :
      choice === 'no' ? 'Google Analytics is off. You can choose to allow it.' :
      'Allow optional Google Analytics to help us understand website usage?';
    if (!canStore && !blocked && mode !== 'pending' && mode !== 'unavailable')
      message.textContent += ' Your browser may not remember your choice; it will apply on this page only.';
  }
  function apply() {
    if (permitted()) start();
    else window[disableKey] = true;
    render();
  }
  function choose(value) {
    if (value === 'yes' && allow.disabled) return;
    choice = value;
    try { localStorage.setItem(key, value); }
    catch { canStore = false; }
    apply();
    panel.hidden = true;
    settings.focus();
  }
  document.body.append(panel);
  const settings = document.createElement('button');
  settings.type = 'button';
  settings.textContent = 'Analytics preferences';
  settings.onclick = () => { apply(); panel.hidden = false; };
  (document.querySelector('footer') || document.body).append(settings);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    choice = event.newValue === 'yes' || event.newValue === 'no' ? event.newValue : null;
    apply();
  });
  window.addEventListener('pageshow', () => {
    // A restored page must re-read a withdrawal made in another tab.
    try {
      const stored = localStorage.getItem(key);
      if (canStore) choice = stored === 'yes' || stored === 'no' ? stored : null;
    } catch { canStore = false; }
    apply();
  });

  async function initialize() {
    if (hasSignal()) {
      mode = 'blocked';
    } else {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch('/analytics-policy.json', {
          cache: 'no-store', credentials: 'same-origin', signal: controller.signal
        });
        if (!response.ok) throw new Error('Analytics policy unavailable');
        const policy = await response.json();
        if (!['default', 'opt-in', 'blocked'].includes(policy.mode)) throw new Error('Invalid analytics policy');
        mode = policy.mode;
      } catch { mode = 'unavailable'; }
      finally { clearTimeout(timeout); }
    }
    apply();
    if (!hasSignal() && (mode === 'opt-in' || (mode === 'default' && !canStore)) && choice === null)
      panel.hidden = false;
  }
  render();
  initialize();
})();
