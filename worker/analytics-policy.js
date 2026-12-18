// Conservative allowlist: ordinary audience measurement only, not ad consent.
// All other countries, territories and missing/invalid geolocation require opt-in.
const US_REGIONS = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));

export function analyticsPolicy(request) {
  const headers = {'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, max-age=0', 'Cloudflare-CDN-Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex'};
  if (request.method !== 'GET') {
    return new Response(null, {status: 405, headers: {...headers, Allow: 'GET'}});
  }
  const signal = request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1';
  const mode = signal ? 'blocked' :
    request.cf?.country === 'US' && US_REGIONS.has(request.cf?.regionCode) ? 'default' : 'opt-in';
  // Return a policy decision only; never return the IP or location itself.
  return new Response(JSON.stringify({mode}), {headers});
}
