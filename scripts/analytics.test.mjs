import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {analyticsPolicy} from '../worker/analytics-policy.js';

const source = readFileSync(new URL('../public/analytics.js', import.meta.url), 'utf8');
const disableKey = 'ga-disable-G-GYRC15XD5V';
const key = 'tes-analytics-consent';
const request = (cf, headers = {}, method = 'GET') => ({
  cf, method, headers: new Headers(headers)
});

test('edge classification is conservative and decisions cannot be shared by a cache', async () => {
  for (const [cf, headers, expected] of [
    [{country: 'US', regionCode: 'WA'}, {}, 'default'],
    [{country: 'US', regionCode: 'CA'}, {}, 'default'],
    [{country: 'US', regionCode: 'DC'}, {}, 'default'],
    [{country: 'US'}, {}, 'opt-in'],
    [{country: 'US', regionCode: 'PR'}, {}, 'opt-in'],
    [{country: 'DE', regionCode: 'BE'}, {}, 'opt-in'],
    [{country: 'GB'}, {}, 'opt-in'],
    [{country: 'CH'}, {}, 'opt-in'],
    [{country: 'CA'}, {}, 'opt-in'],
    [{country: 'BR'}, {}, 'opt-in'],
    [undefined, {'CF-IPCountry': 'US'}, 'opt-in'],
    [{country: 'XX'}, {}, 'opt-in'],
    [{country: 'US', regionCode: 'WA'}, {'Sec-GPC': '1'}, 'blocked'],
    [{country: 'DE'}, {DNT: '1'}, 'blocked'],
    [undefined, {'Sec-GPC': '1'}, 'blocked'],
  ]) {
    const response = analyticsPolicy(request(cf, headers));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Cache-Control'), /private, no-store/);
    assert.equal(response.headers.get('Cloudflare-CDN-Cache-Control'), 'no-store');
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
    assert.deepEqual(await response.json(), {mode: expected});
  }
  assert.equal(analyticsPolicy(request(undefined, {}, 'POST')).status, 405);
});

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; this.hidden = false; this.disabled = false; }
  append(...children) { this.children.push(...children); }
  setAttribute() {}
  focus() {}
}

async function boot({
  policy = 'default', stored = null, gpc = false, dnt = '0', badStorage = false,
  hostname = 'theelectionstandard.com', fail = false, pending = false
} = {}) {
  const head = new Element('head'), body = new Element('body'), footer = new Element('footer');
  const events = {};
  const storage = new Map(stored === null ? [] : [[key, stored]]);
  const originalLayer = [], originalGtag = () => {};
  const window = {dataLayer: originalLayer, gtag: originalGtag,
    addEventListener: (name, callback) => { events[name] = callback; }};
  let fetches = 0, resolve;
  const fetch = async (url, options) => {
    fetches++;
    assert.equal(url, '/analytics-policy.json');
    assert.equal(options.cache, 'no-store');
    if (fail) throw Error('offline');
    if (pending) await new Promise(r => { resolve = r; });
    return {ok: true, json: async () => ({mode: policy})};
  };
  const context = {
    window, navigator: {globalPrivacyControl: gpc, doNotTrack: dnt},
    location: {hostname, origin: 'https://' + hostname, pathname: '/senate/2006/delaware', search: '?private=test', hash: '#private'},
    document: {head, body, querySelector: () => footer, createElement: tag => new Element(tag)},
    localStorage: {
      getItem: k => { if (badStorage) throw Error('blocked'); return storage.get(k) ?? null; },
      setItem: (k, v) => { if (badStorage) throw Error('blocked'); storage.set(k, v); },
      removeItem: k => storage.delete(k)
    },
    fetch, AbortController, setTimeout, clearTimeout
  };
  vm.runInNewContext(source, context);
  await new Promise(r => setImmediate(r));
  const panel = body.children[0], settings = footer.children[0];
  const find = label => panel.children.find(el => el.textContent === label);
  return {head, panel, settings, window, context, storage, events,
    allow: () => find('Allow analytics').onclick(),
    decline: () => find('Decline analytics').onclick(),
    allowButton: () => find('Allow analytics'),
    fetches: () => fetches,
    release: async () => { resolve(); await new Promise(r => setImmediate(r)); },
    assertAdIntegration: () => { assert.equal(window.dataLayer, originalLayer); assert.equal(window.gtag, originalGtag); assert.equal(originalLayer.length, 0); }
  };
}

function isOff(browser) {
  assert.equal(browser.head.children.length, 0);
  assert.equal(browser.window[disableKey], true);
}
function isOn(browser) {
  assert.equal(browser.head.children.length, 1);
  assert.equal(browser.window[disableKey], false);
  assert.match(browser.head.children[0].src, /G-GYRC15XD5V&l=tesAnalyticsDataLayer$/);
  const commands = browser.window.tesAnalyticsDataLayer.map(args => Array.from(args));
  assert.equal(commands[0][0], 'consent');
  assert.equal(commands[0][2].analytics_storage, 'granted');
  for (const k of ['ad_storage', 'ad_user_data', 'ad_personalization']) assert.equal(commands[0][2][k], 'denied');
  const config = commands.find(args => args[0] === 'config')[2];
  assert.equal(config.allow_google_signals, false);
  assert.equal(config.allow_ad_personalization_signals, false);
  assert.equal(config.page_location, 'https://theelectionstandard.com/senate/2006/delaware');
  browser.assertAdIntegration();
}

test('US visitor starts automatically without storing an implied yes or showing a banner', async () => {
  const b = await boot();
  isOn(b);
  assert.equal(b.panel.hidden, true);
  assert.equal(b.storage.has(key), false);
});
test('opt-in jurisdiction waits for an affirmative choice', async () => {
  const b = await boot({policy: 'opt-in'});
  isOff(b);
  assert.equal(b.panel.hidden, false);
  b.allow();
  isOn(b);
  assert.equal(b.storage.get(key), 'yes');
});
test('prior explicit yes works in opt-in regions; prior decline is remembered everywhere', async () => {
  isOn(await boot({policy: 'opt-in', stored: 'yes'}));
  for (const policy of ['default', 'opt-in']) {
    const b = await boot({policy, stored: 'no'});
    isOff(b);
    assert.equal(b.panel.hidden, true);
  }
});
test('GPC, DNT and header-only signals override an existing yes', async () => {
  for (const options of [{gpc: true}, {dnt: '1'}, {policy: 'blocked'}]) {
    const b = await boot({...options, stored: 'yes'});
    isOff(b);
    b.settings.onclick();
    assert.equal(b.allowButton().disabled, true);
    b.allow();
    isOff(b);
  }
});
test('withdrawal disables further measurement and can be reversed without duplicate tag', async () => {
  const b = await boot();
  isOn(b);
  b.settings.onclick();
  b.decline();
  assert.equal(b.window[disableKey], true);
  assert.equal(b.storage.get(key), 'no');
  b.settings.onclick();
  b.allow();
  isOn(b);
});
test('cross-tab withdrawal and restored page honor the latest choice', async () => {
  const b = await boot();
  b.storage.set(key, 'no');
  b.events.storage({key, newValue: 'no'});
  assert.equal(b.window[disableKey], true);
  b.storage.set(key, 'yes');
  b.events.storage({key, newValue: 'yes'});
  isOn(b);
  b.storage.set(key, 'no');
  b.events.pageshow();
  assert.equal(b.window[disableKey], true);
});
test('no third-party load during pending or failed policy check, even with prior yes', async () => {
  const b = await boot({pending: true, stored: 'yes'});
  isOff(b);
  await b.release();
  isOn(b);
  for (const options of [{fail: true}, {policy: 'invalid'}]) {
    const failed = await boot({...options, stored: 'yes'});
    isOff(failed);
    assert.equal(failed.allowButton().disabled, true);
  }
});
test('storage denied requires opt-in; nonproduction host does not initialize', async () => {
  const b = await boot({badStorage: true});
  isOff(b);
  assert.equal(b.panel.hidden, false);
  b.allow();
  isOn(b);
  b.decline();
  assert.equal(b.window[disableKey], true);
  const preview = await boot({hostname: 'preview.example.com'});
  assert.equal(preview.fetches(), 0);
  assert.equal(preview.head.children.length, 0);
});
test('loading the script twice does not duplicate tracking or controls', async () => {
  const b = await boot();
  vm.runInNewContext(source, b.context);
  isOn(b);
  assert.equal(b.fetches(), 1);
});
test('production wiring preserves existing routes and versions the loader', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.ok(config.assets.run_worker_first.includes('/analytics-policy.json'));
  assert.ok(config.assets.run_worker_first.includes('/elections/*'));
  assert.ok(config.assets.run_worker_first.includes('/senate/*'));
  const worker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  assert.match(worker, /if\(url.pathname==='\/analytics-policy\.json'\)return analyticsPolicy\(request\)/);
  const build = readFileSync(new URL('./build.py', import.meta.url), 'utf8');
  assert.match(build, /src="\/analytics\.js\?v=regional1"/);
  const privacy = readFileSync(new URL('./prepare-launch.py', import.meta.url), 'utf8');
  assert.match(privacy, /Google Analytics and your choices/);
  assert.match(privacy, /Global Privacy Control/);
  assert.doesNotMatch(privacy, /does not currently include Google AdSense advertising scripts, third-party analytics scripts/);
});
