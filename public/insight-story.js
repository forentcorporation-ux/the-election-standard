export function overview(d, place) {
  const totals = d.partyWins,
    n = d.outcomes.length,
    first = d.closest[0],
    office = d.office;
  if (!n) return '';
  const title = first ? `${first.name} had the closest audited race` : `${n} audited results in ${place}`;
  const summary = first
    ? `${first.outcome.winner.name} led by ${number(first.outcome.gap)} votes (${points(first.outcome.points)}).`
    : 'Only usable winning results are counted.';
  const meta = {
    title,
    summary,
    year: d.year,
    place,
    office,
    total: d.totalVotes,
    rows: [],
    history: [],
    aggregate: true,
  };
  return `<div class="is-story" data-story='${JSON.stringify(meta).replaceAll('&', '&amp;').replaceAll("'", '&#39;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}'><div class="is-lede"><h3>${e(title)}</h3><p>${e(summary)} ${d.pairs.length ? `${d.flips.length} winning-party changes across ${d.pairs.length} matched contests.` : ''}</p></div><div class="is-seats">${Object.entries(
    totals,
  )
    .filter(([, v]) => v)
    .map(([p, v]) => `<i style="width:${(100 * v) / n}%;background:${color(p)}"></i>`)
    .join('')}</div><div class="is-axis">${Object.entries(totals)
    .map(([p, v]) => `<span style="color:${color(p)}">${party(p)} ${v}</span>`)
    .join(
      '',
    )}</div><p>Regular contests won · ${office === 'presidential' ? 'state popular votes, including D.C. where available' : 'audited outcomes only'}</p></div>`;
}
export function historyItem(r, o, dr, url) {
  const total = r.denominator ?? r.total;
  const share = (p) => (r.rows.filter((v) => v.party === p).reduce((a, v) => a + v.votes, 0) * 100) / total;
  return {
    year: r.year,
    party: o.winner.party,
    winner: o.winner.name,
    total,
    margin: o.points,
    dr,
    dem: share('D'),
    rep: share('R'),
    url,
  };
}

// Shared by the static build, Worker and interactive explorer.
export const escapeHTML = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const e = escapeHTML,
  ok = Number.isFinite;
export const number = (n) => n.toLocaleString('en-US');
export const points = (n) =>
  Math.abs(n) > 0 && Math.abs(n) < 0.005 ? '<0.01 pp' : Math.abs(n).toFixed(2) + ' pp';
export const color = (p) =>
  p === 'D' ? '#63b4ff' : p === 'R' ? '#ff7882' : p === 'T' ? '#abbcd0' : '#b6a0ff';
const party = (p) => (p === 'D' ? 'Democratic' : p === 'R' ? 'Republican' : 'Other');
export const lead = (n) => (Math.abs(n) < 1e-8 ? 'Even' : (n > 0 ? 'D +' : 'R +') + points(n));
const toward = (n) => (n > 0 ? 'Democrats' : 'Republicans'),
  diff = (n) => (n > 0 ? '+' : '') + number(n);
export function limitedStory(r) {
  if (
    !r.final ||
    !Number.isSafeInteger(r.denominator) ||
    r.denominator <= 0 ||
    r.rows.some((v) => !Number.isSafeInteger(v.votes) || v.votes < 0 || v.grouped)
  )
    return '';
  const rows = r.rows.filter((v) => v.votes > 0).sort((a, b) => b.votes - a.votes);
  if (rows.length !== 1 && rows[0]?.votes !== rows[1]?.votes) return '';
  if (rows.reduce((sum, v) => sum + v.votes, 0) !== r.denominator) return '';
  const panel = story({ place: r.state, office: r.office, year: r.year, total: r.denominator, rows });
  return `<div class="insights-inner"><header class="insights-heading"><div><h2 id="state-insights-heading">Election Insights</h2><p>${e(r.state)} · ${r.year} · ${e(r.label)}</p></div><a href="/methodology#visual-methods">How we calculate this ↗</a></header>${panel}<p class="insight-coverage">Final recorded totals only. No margin, party change or historical ranking is inferred.</p></div>`;
}
const major = (p) => p === 'D' || p === 'R',
  gold = '#ffd27b',
  mint = '#70dfc6',
  lilac = '#c7b4ff';
const badge = (text, i, c) =>
  `<span style="color:${c}"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${['M3 15L9 9l3 3 5-8m-6 0h6v6', 'M2 6h15l-4-4M18 14H3l4 4', 'M4 3v14M16 3v14M7 10h6', 'M3 16V9m7 7V4m7 12v-5'][i]}"/></svg>${e(text)}</span>`;
export function classify(d) {
  const h = d.history || [],
    prev = h.find((r) => r.year === d.previousYear),
    ranked = h.filter((t) => ok(t.margin));
  const m = d.margin,
    s = d.swing,
    w = d.winner,
    flags = [];
  const flip = prev && major(prev.party) && major(d.party) && prev.party !== d.party;
  const record = h.length >= 4 && h.every((t) => t.year === d.year || t.total < d.total);
  const positive = d.rows?.filter((r) => r.votes > 0).sort((a, b) => b.votes - a.votes) || [];
  const tied = positive.length >= 2 && positive[0].votes === positive[1].votes;
  if (tied) flags.push(badge('Tied leaders', 2, gold));
  if (positive.length === 1) flags.push(badge('One positive tally', 3, lilac));
  const close = ok(m) && m > 0 && m <= 1;
  const best = ranked.length >= 4 && ok(m) && ranked.every((t) => t.year === d.year || t.margin > m + 1e-8);
  const large = ok(s) && Math.abs(s) >= 10;
  if (close) flags.push(badge('Within 1 point', 2, gold));
  if (flip) flags.push(badge(party(d.party) + ' gain', 1, color(d.party)));
  if (large) flags.push(badge('Major swing', 0, color(s > 0 ? 'D' : 'R')));
  if (record) flags.push(badge('Vote high in series', 3, mint));
  if (d.streak >= 4) flags.push(badge(d.streak + ' straight wins', 3, color(d.party)));
  if (m >= 25) flags.push(badge('Wide margin', 2, lilac));
  if (!flip && prev && major(d.party) && prev.party === d.party)
    flags.push(badge(party(d.party) + ' hold', 1, color(d.party)));
  if (best) flags.push(badge('Closest in series', 2, gold));
  let title = w && ok(m) ? `${w} wins by ${points(m)}` : `${number(d.total)} recorded votes`,
    feature = 'result';
  if (tied) title = 'A tie at the top of the recorded vote';
  else if (positive.length === 1) title = 'One entry accounts for all recorded votes';
  else if (close)
    title = `Just ${number(d.gap)} ${d.gap === 1 ? 'vote separates' : 'votes separate'} the leaders`;
  else if (best) ((title = `The closest of ${ranked.length} comparable contests`), (feature = 'past'));
  else if (flip)
    ((title = `${d.place} flips from ${party(prev.party)} to ${party(d.party)}`), (feature = 'past'));
  else if (large)
    ((title = `A ${Math.abs(s).toFixed(2)}-point shift toward ${toward(s)}`), (feature = 'swing'));
  else if (ok(d.difference) && Math.abs(d.difference) >= 20)
    ((title = `${d.place} voted ${Math.abs(d.difference).toFixed(2)} points more ${d.difference > 0 ? 'Democratic' : 'Republican'} than ${d.office === 'house' ? 'the district' : d.state || 'the state'}`),
      (feature = 'place'));
  else if (record && d.change?.votes > 0)
    ((title = `The highest vote total in ${h.length} comparable contests`), (feature = 'volume'));
  else if (d.streak >= 4) ((title = `${d.streak} consecutive ${party(d.party)} wins`), (feature = 'past'));
  let summary =
    w && ok(m)
      ? `${w} finished ${number(d.gap)} ${d.gap === 1 ? 'vote' : 'votes'} ahead of ${d.runner} in ${d.place}.`
      : `The archive counts ${number(d.total)} votes in ${d.place} for ${d.year}.`;
  if (ok(s) && ok(d.dr))
    summary += ` The D–R margin moved from ${lead(d.dr - s)} in ${d.previousYear} to ${lead(d.dr)} in ${d.year}.`;
  else if (ok(d.difference))
    summary += ` The margin here was ${lead(d.dr)}, compared with ${lead(d.dr - d.difference)} overall.`;
  else if (d.change)
    summary += ` The recorded total changed by ${diff(d.change.votes)} votes since ${d.previousYear}.`;
  else if (tied) summary += ' The leading entries each recorded ' + number(positive[0].votes) + ' votes.';
  else if (positive.length === 1)
    summary += ' No winning margin can be measured from a single positive tally.';
  else summary += ` The count covers ${d.basis || 'recorded candidate votes'}.`;
  return { title, feature, flags: flags.slice(0, 3).join(''), summary };
}
const box = (key, title, html, accent) =>
  `<article class="is-card" data-slot="${key}" style="--accent:${accent}"><h4>${e(title)}</h4>${html}</article>`;
function spectrum(from, to, a, b, movement) {
  const x = 50 - from / 2,
    y = 50 - to / 2;
  return `<div class="is-axis"><span>D</span><b>Even</b><span>R</span></div><div class="is-scale" style="--x:${x}%;--y:${y}%"><i></i><b></b><em></em>${movement && Math.abs(x - y) > 4 ? `<u style="left:${(x + y) / 2}%">${y > x ? '›' : '‹'}</u>` : ''}</div><div class="is-pair"><span>○ ${e(a)}<strong>${e(lead(from))}</strong></span><span>● ${e(b)}<strong>${e(lead(to))}</strong></span></div>`;
}
export function seriesLine(rows, key = 'margin') {
  const data = rows.filter((r) => ok(r[key]));
  if (data.length < 2) return '';
  const values = data.map((r) => r[key]),
    lo = Math.min(0, ...values),
    hi = Math.max(0, ...values),
    avg = values.reduce((a, b) => a + b) / values.length;
  const x = (r) => 12 + (396 * (r.year - data[0].year)) / (data.at(-1).year - data[0].year || 1),
    y = (n) => 12 + (104 * (hi - n)) / (hi - lo || 1);
  const fmt = (n) =>
    key === 'total'
      ? number(Math.round(n))
      : key === 'dr'
        ? lead(n)
        : n.toFixed(2) + (key === 'margin' ? ' pp' : '%');
  const sorted = data.slice().sort((a, b) => a[key] - b[key]);
  return `<svg class="is-line" viewBox="0 -16 420 160" role="img" aria-label="${e(data.map((r) => r.year + ' ' + fmt(r[key])).join(', '))}"><path stroke="#48617f" d="M12 ${y(0)}H408"/><path stroke="#ffd27b" stroke-dasharray="4 5" d="M12 ${y(avg)}H408"/><polyline pathLength="1" stroke="#a4c4ee" stroke-width="2" fill="none" points="${data.map((r) => x(r) + ',' + y(r[key])).join(' ')}"/>${data.map((r) => `<circle data-year="${r.year}" cx="${x(r)}" cy="${y(r[key])}" r="${r === rows.at(-1) ? 6 : 4}" stroke="#132238" stroke-width="2" fill="${color(r.party)}"><title>${r.year} · ${e(fmt(r[key]))}</title></circle>`).join('')}<g font-size="13" fill="#c4d1e3"><text x="10" y="-2">${e(fmt(hi))}</text><text x="10" y="139">${data[0].year}</text><text x="410" y="139" text-anchor="end">${data.at(-1).year}</text></g></svg><p><b style="color:${gold}">Mean ${e(fmt(avg))}</b> · ${key === 'margin' ? 'Closest' : 'Low'} ${sorted[0].year} (${e(fmt(Math.min(...values)))}) · ${key === 'margin' ? 'Widest' : 'High'} ${sorted.at(-1).year} (${e(fmt(Math.max(...values)))})</p>`;
}
function timeline(h) {
  const sorted = h.filter((r) => ok(r.margin)).sort((a, b) => a.margin - b.margin || a.year - b.year);
  const last = h.at(-1),
    rank = 1 + sorted.filter((r) => r.margin < last.margin - 1e-9).length;
  const link = (r, inner, attr = '') =>
    `<a href="${e(r.url)}" ${attr} style="--p:${color(r.party)};--int:${Math.min(62, 12 + (r.margin || 0))}%" data-year="${r.year}" title="${e(r.winner)} · ${r.year}">${inner}</a>`;
  const chart =
    sorted.length > 1 && ok(last.margin)
      ? `<h4>Historical competitiveness</h4><p><b>#${rank} of ${sorted.length}</b> by smallest winning margin · ties share rank</p><div class="is-rank">${sorted.map((r) => link(r, `<i></i><span>${r.year}</span>`, r === last ? 'aria-current="true"' : '')).join('')}</div><div class="is-axis"><span>Closest</span><span>Widest</span></div>`
      : '';
  const tiles = h
    .map((r, i) =>
      link(
        r,
        `<b>${r.year}</b><strong>${major(r.party) ? r.party : 'Other'} ${ok(r.margin) ? '+' + r.margin.toFixed(1) : ''}</strong><span>${e(r.winner)}</span>${i && major(r.party) && major(h[i - 1].party) && r.party !== h[i - 1].party ? '<small>Party change</small>' : ''}`,
        r === last ? 'aria-current="page"' : '',
      ),
    )
    .join('');
  const metrics = {
    margin: 'Winning margin',
    dr: 'D–R margin',
    dem: 'Democratic %',
    rep: 'Republican %',
    total: 'Recorded votes',
  };
  const keys = Object.keys(metrics).filter((k) => h.filter((r) => ok(r[k])).length > 1);
  return box(
    'past',
    'Political history',
    `<div class="is-tools" data-enhance><button data-step="-1" aria-label="Earlier elections">←</button><button data-step="1" aria-label="Later elections">→</button></div><div class="is-years">${tiles}</div><p>D blue · R red · Other purple. Stronger color means a wider win in points. Available contests only, ${h[0].year}–${last.year}. Gaps may omit elections.</p>${chart}<h4>Competitiveness over time</h4><select data-enhance aria-label="Historical measure">${keys.map((k) => `<option value="${k}">${metrics[k]}</option>`).join('')}</select><div class="is-plot">${seriesLine(h, keys[0])}</div><output aria-live="polite"></output>`,
    gold,
  );
}

export function story(d) {
  const { title, feature, flags, summary } = classify(d);
  const h = d.history || [],
    s = d.swing,
    items = {},
    change = d.change;
  const rows = d.rows?.filter((r) => r.votes > 0).sort((a, b) => b.votes - a.votes) || [];
  if (rows.length && rows.reduce((a, r) => a + r.votes, 0) === d.total) {
    const bars = rows.map(
      (r) =>
        `<div class="is-candidate" style="--p:${color(r.party)}"><div><b>${e(r.name)} <small>${e(major(r.party) ? r.party : r.label || '')}</small></b><span>${number(r.votes)} <strong>${((100 * r.votes) / d.total).toFixed(2)}%</strong></span></div><div class="is-track"><i style="width:${(100 * r.votes) / d.total}%"></i></div></div>`,
    );
    items.result = box(
      'result',
      ok(d.margin) ? 'Winning margin' : 'Vote distribution',
      `${ok(d.margin) ? `<strong class="is-big">${e(points(d.margin))}</strong> · ${number(d.gap)} votes` : ''}${bars.slice(0, 3).join('')}${bars.length > 3 ? `<details><summary>All other entries (${bars.length - 3})</summary>${bars.slice(3).join('')}</details>` : ''}<p>Recorded votes · ${number(d.total)} · center tick 50%</p>`,
      color(d.party),
    );
  }
  if (ok(s) && ok(d.dr))
    items.swing = box(
      'swing',
      `Political ${d.local || d.office === 'house' ? 'shift' : 'swing'} · ${d.previousYear} → ${d.year}`,
      `<strong class="is-big">${e(points(s))}</strong><p>${Math.abs(s) < 0.005 ? 'Essentially unchanged' : 'Toward ' + toward(s)} · D–R ${d.local ? 'recorded vote' : 'two-party'} margin</p>${spectrum(d.dr - s, d.dr, d.previousYear, d.year, true)}`,
      s === 0 ? lilac : color(s > 0 ? 'D' : 'R'),
    );
  if (ok(d.difference))
    items.place = box(
      'place',
      'Compared with the broader contest',
      `<strong class="is-big">${e(points(d.difference))}</strong><p>Difference in D–R margin · recorded votes</p>${spectrum(d.dr - d.difference, d.dr, 'Overall', 'Here', false)}`,
      lilac,
    );
  if (change) {
    const data =
      h.length > 1 && h.some((r) => r.year === d.previousYear)
        ? h
        : [
            { year: d.previousYear, total: d.total - change.votes },
            { year: d.year, total: d.total },
          ];
    const max = Math.max(...data.map((r) => r.total));
    items.volume = box(
      'volume',
      'Change in recorded votes',
      `<strong class="is-big">${diff(change.votes)}</strong><p>${change.percent > 0 ? '+' : ''}${change.percent.toFixed(1)}% since ${d.previousYear} · counts, not turnout</p><div class="is-bars">${data.map((r) => `<i title="${r.year} · ${number(r.total)}" style="height:${(100 * r.total) / max}%"></i>`).join('')}</div><div class="is-axis"><span>${data[0].year} · ${number(data[0].total)}</span><span>${d.year} · ${number(d.total)}</span></div>`,
      change.votes < 0 ? gold : mint,
    );
  }
  if (h.length > 1) items.past = timeline(h);
  const order = [...new Set([feature, ...Object.keys(items)])].filter((k) => items[k]);
  const meta = {
    year: d.year,
    place: d.place,
    state: d.state,
    local: d.local,
    office: d.office,
    code: d.code,
    focus: d.focus,
    raceId: d.raceId,
    basis: d.basis,
    total: d.total,
    margin: d.margin,
    swing: d.swing,
    rows: rows.slice(0, 2),
    previousYear: d.previousYear,
    title,
    summary,
    series: h.map((r) => [r.year, r.party, r.winner, r.total, r.margin, r.dr, r.dem, r.rep, r.url]),
  };
  return `<div class="is-story" data-story='${JSON.stringify(meta).replaceAll('&', '&amp;').replaceAll("'", '&#39;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}'><div class="is-lede"><div class="is-tags">${flags}</div><h3>${e(title)}</h3><p>${e(summary)}</p></div><div class="is-grid">${order.map((k) => items[k]).join('')}</div><div class="is-geo" hidden></div></div>`;
}
