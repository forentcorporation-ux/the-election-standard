import { number, points, lead, escapeHTML as e, seriesLine } from './insight-story.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const cache = new Map();
async function local(url) {
  if (!cache.has(url)) {
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    cache.set(
      url,
      fetch(url)
        .then((r) => {
          if (!r.ok) throw Error('Unavailable');
          return r.json();
        })
        .catch((err) => {
          cache.delete(url);
          throw err;
        }),
    );
  }
  return cache.get(url);
}
function edges(path) {
  const result = new Set();
  for (const part of path.split('M')) {
    const vertices = part.match(/-?[\d.]+[ ,]-?[\d.]+/g) || [];
    if (part.endsWith('Z')) vertices.push(vertices[0]);
    for (let i = 1; i < vertices.length; i++)
      if (vertices[i - 1] !== vertices[i]) result.add([vertices[i - 1], vertices[i]].sort().join('/'));
  }
  return result;
}
export function compareAreas(lookup, geo, id, year) {
  const own = lookup[id]?.find((r) => r[0] === year);
  if (!own || !geo[id]) return { neighbors: [], peers: [] };
  const border = edges(geo[id][1]);
  const series = lookup[id]
    .filter((r) => r[0] <= year && r[2] === own[2] && r[5] === own[5])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3);
  const neighbors = [],
    peers = [];
  for (const [key, rows] of Object.entries(lookup)) {
    if (key === id) continue;
    const now = rows.find((r) => r[0] === year && r[5] === own[5]);
    if (!now) continue;
    if (geo[key] && [...edges(geo[key][1])].some((x) => border.has(x))) neighbors.push({ key, row: now });
    if (series.length < 3) continue;
    const matches = series.map((a) => rows.find((b) => b[0] === a[0] && b[2] === now[2] && b[5] === a[5]));
    if (matches.every(Boolean))
      peers.push({
        key,
        row: now,
        diff: matches.reduce((sum, b, i) => sum + Math.abs(b[1] - series[i][1]), 0) / 3,
      });
  }
  return {
    neighbors,
    peers: peers.sort((a, b) => a.diff - b.diff).slice(0, 3),
    years: series.map((r) => r[0]),
  };
}
async function geography(root, d) {
  if (!d.focus || !/^\d{2}$/.test(d.code) || ['02', '09'].includes(d.code)) return;
  const target = root.querySelector('.is-geo');
  const [geo, catalog] = await Promise.all([
    local('/data/governor/geo-' + d.code + '.json'),
    local(`/data/routes/${d.office}-${d.year}.json`),
  ]);
  const state = catalog.states[d.code];
  if (!geo[d.focus] || !state?.areas[d.focus] || !root.isConnected) return;
  const route = (id) =>
    `/${d.office}/${d.year}/${state.slug}/${state.areas[id].slug}${d.raceId != null && ['senate', 'house'].includes(d.office) ? '?race=' + encodeURIComponent(d.raceId) : ''}`;
  const paths = Object.entries(geo)
    .map(([id, [name, path]]) => {
      const shape = `<path fill="${id === d.focus ? '#ffd27b' : '#385877'}" stroke="#132336" stroke-width=".4" d="${e(path)}"><title>${e(name)}</title></path>`;
      return state.areas[id]
        ? `<a href="${e(route(id))}" aria-label="${e(state.areas[id].name)}">${shape}</a>`
        : shape;
    })
    .join('');
  const name = state.areas[d.focus].name;
  target.hidden = false;
  target.innerHTML = `<div><h4>${d.local ? 'Selected area' : 'Closest D–R margin'} · ${e(name)}</h4><svg aria-label="${e(name)} in gold" role="group">${paths}</svg></div><div><h4>${e(state.name)} · ${d.year}</h4><p>Gold marks ${e(name)}. Select a mapped reporting area to open its returns. Reference outlines may differ from historical boundaries.</p><a href="${e(route(d.focus))}">View ${e(name)} ↗</a></div>`;
  const svg = target.querySelector('svg'),
    b = svg.getBBox();
  svg.setAttribute('viewBox', [b.x - 1, b.y - 1, b.width + 2, b.height + 2].join(' '));
  if (!d.local || d.office === 'house' || d.basis !== 'candidate votes' || d.raceId != null) return;
  const info = await local(`/data/routes/history/peers-${d.office}-${d.code}.json`);
  const { neighbors, peers, years } = compareAreas(info, geo, d.focus, d.year);
  const list = (items) =>
    items
      .filter((a) => state.areas[a.key])
      .map(
        (a) =>
          `<a href="${e(route(a.key))}">${e(a.row[2])}<strong>${e(a.diff == null ? lead(a.row[1]) : points(a.diff))}</strong></a>`,
      )
      .join('');
  if (neighbors.length || peers.length)
    target.lastElementChild.innerHTML =
      (neighbors.length ? `<h4>Map neighbors · D–R margin</h4>${list(neighbors)}` : '') +
      (peers.length
        ? `<h4>Similar voting histories</h4><p>Mean margin difference · ${years.join(', ')}</p>${list(peers)}`
        : '');
}
function animate(card) {
  if (reduced()) return;
  card.classList.add('is-enter');
  const el = card.querySelector('.is-big');
  if (!el) return;
  const final = el.textContent,
    n = parseFloat(final.replaceAll(',', ''));
  if (!Number.isFinite(n)) return;
  const start = performance.now();
  el.setAttribute('aria-label', final);
  function tick(now) {
    const p = Math.min(1, (now - start) / 520),
      v = n * (1 - (1 - p) ** 3);
    el.textContent =
      p === 1
        ? final
        : final.endsWith('pp')
          ? v.toFixed(2) + ' pp'
          : (n > 0 ? '+' : '') + number(Math.round(v));
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
function dialog(root, title) {
  const modal = document.createElement('dialog');
  modal.className = 'is-dialog';
  modal.setAttribute('aria-label', title);
  modal.innerHTML = `<header><strong>${e(title)}</strong><button aria-label="Close">×</button></header>`;
  modal.querySelector('button').onclick = () => modal.close();
  modal.onclose = () => modal.remove();
  root.append(modal);
  modal.showModal();
  return modal;
}
function compare(root, d) {
  const modal = dialog(root, 'Compare elections');
  const history = d.history;
  modal.insertAdjacentHTML(
    'beforeend',
    `<select aria-label="Compare with year">${history
      .slice(0, -1)
      .reverse()
      .map((r) => `<option>${r.year}</option>`)
      .join('')}</select><div></div>`,
  );
  const select = modal.querySelector('select');
  select.onchange = () => {
    const prev = history.find((r) => r.year === Number(select.value)),
      current = history.at(-1);
    modal.lastElementChild.innerHTML =
      `<p>${e(d.place)} · ${prev.year} vs. ${current.year}</p>` +
      [prev, current]
        .map(
          (r) =>
            `<div class="is-compare"><b>${r.year} · ${e(r.winner)}</b><span>${e(points(r.margin))} win</span></div><p>${number(r.total)} votes ${Number.isFinite(r.dr) ? ' · ' + e(lead(r.dr)) : ''}</p>`,
        )
        .join('') +
      `<p>Change in votes · ${number(current.total - prev.total)}</p><a href="${e(prev.url)}">Open ${prev.year} results ↗</a>`;
  };
  select.onchange();
}
async function actions(root, d) {
  const bar = document.createElement('div');
  bar.className = 'is-actions';
  bar.innerHTML = `<button>Share election</button><button>Copy link</button><button>Download graphic</button>${d.history?.length > 1 ? '<button>Compare elections</button>' : ''}<output aria-live="polite"></output>`;
  root.parentElement.append(bar);
  const [share, copy, download, versus] = bar.querySelectorAll('button'),
    out = bar.querySelector('output');
  const link = () => location.href.split('#')[0];
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link());
      out.textContent = 'Link copied';
    } catch {
      out.textContent = link();
    }
  };
  share.onclick = async () => {
    if (!navigator.share) return copy.click();
    try {
      await navigator.share({ title: d.title, text: d.summary, url: link() });
    } catch (err) {
      if (err.name !== 'AbortError') copy.click();
    }
  };
  if (versus) versus.onclick = () => compare(root, d);
  download.onclick = async () => {
    const modal = dialog(root, 'Download election graphic');
    try {
      const { preview } = await import('./insight-export.js');
      await preview(modal, d, root);
    } catch {
      modal.insertAdjacentHTML(
        'beforeend',
        '<p>Preview unavailable. Try again or copy the election link.</p>',
      );
    }
  };
}
function enhance(root) {
  if (root.classList.contains('is-ready')) return;
  const d = JSON.parse(root.dataset.story);
  root.classList.add('is-ready');
  d.history = (d.series || []).map(([year, party, winner, total, margin, dr, dem, rep, url]) => ({
    year,
    party,
    winner,
    total,
    margin,
    dr,
    dem,
    rep,
    url,
  }));
  const strip = root.querySelector('.is-years');
  // Expose the exact marker data on touch and keyboard without relying on hover.
  root.querySelectorAll('.is-pair span').forEach((el) => {
    const mark = el.textContent.startsWith('○') ? 'i' : 'b';
    const dot = el.closest('.is-card').querySelector('.is-scale ' + mark);
    const text =
      el.textContent.slice(2, el.textContent.length - el.lastElementChild.textContent.length) +
      ' · ' +
      el.lastElementChild.textContent;
    dot.title = text;
    dot.setAttribute('aria-label', text);
    dot.setAttribute('role', 'img');
    el.tabIndex = 0;
    el.title = text;
    for (const ev of ['pointerenter', 'focus', 'click'])
      el.addEventListener(ev, () => {
        dot.parentNode.querySelectorAll('.is-active').forEach((mark) => mark.classList.remove('is-active'));
        dot.classList.add('is-active');
      });
  });
  if (strip) {
    const rank = root.querySelector('.is-rank');
    const position = () => {
      strip.scrollLeft = strip.scrollWidth;
    };
    position();
    requestAnimationFrame(position);
    strip
      .querySelectorAll('a')
      .forEach((a, i) => a.style.setProperty('--delay', Math.min(6, strip.children.length - i) * 40 + 'ms'));
    if (rank)
      requestAnimationFrame(() => {
        rank.scrollLeft = (rank.querySelector('[aria-current]')?.offsetLeft || 0) - rank.clientWidth / 2;
      });
    root
      .querySelectorAll('[data-step]')
      .forEach(
        (b) =>
          (b.onclick = () =>
            strip.scrollBy({
              left: b.dataset.step * strip.clientWidth * 0.85,
              behavior: reduced() ? 'instant' : 'smooth',
            })),
      );
    const sel = root.querySelector('select'),
      plot = root.querySelector('.is-plot'),
      out = root.querySelector('output');
    function show(year) {
      const r = d.history.find((r) => r.year === Number(year));
      if (!r) return;
      const metric = sel.value;
      const selected =
        metric === 'dr'
          ? Number.isFinite(r.dr)
            ? lead(r.dr)
            : 'Unavailable'
          : metric === 'total'
            ? number(r.total) + ' votes'
            : metric === 'margin'
              ? points(r.margin) + ' win'
              : r[metric].toFixed(2) + '%';
      out.innerHTML = `<a href="${e(r.url)}">${e(r.winner)} · ${r.year} ↗</a> · ${e(selected)} · ${e(sel.selectedOptions[0].textContent)}`;
    }
    sel.onchange = () => {
      plot.innerHTML = seriesLine(d.history, sel.value);
      show(d.year);
    };
    for (const ev of ['focusin', 'pointerover', 'click'])
      root.addEventListener(ev, (event) => {
        const year = event.target.closest('[data-year]')?.dataset.year;
        if (year) show(year);
      });
    show(d.year);
  }
  actions(root, d);
  const enter = (el) => animate(el);
  root.querySelectorAll('.is-bars i').forEach((bar) => {
    const axis = bar.parentElement.nextElementSibling;
    for (const ev of ['pointerenter', 'click'])
      bar.addEventListener(ev, () => {
        axis.dataset.readout = bar.title;
      });
  });
  const targets = root.querySelectorAll('.is-card,.is-lede');
  if (typeof IntersectionObserver === 'undefined') {
    targets.forEach(enter);
    geography(root, d).catch(() => {});
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        enter(entry.target);
        if (entry.target === root) {
          if (strip) strip.scrollLeft = strip.scrollWidth;
          geography(root, d).catch(() => {});
        }
      }),
    { rootMargin: '80px' },
  );
  targets.forEach((el) => io.observe(el));
  io.observe(root);
  return () => io.disconnect();
}
export function watchInsights(section, signal) {
  if (!section?.querySelector || typeof MutationObserver === 'undefined') return;
  let stop;
  const render = () => {
    stop?.();
    const root = section.querySelector('.is-story');
    stop = root ? enhance(root) : null;
  };
  const watcher = new MutationObserver(render);
  watcher.observe(section, { childList: true });
  render();
  signal?.addEventListener(
    'abort',
    () => {
      stop?.();
      watcher.disconnect();
    },
    { once: true },
  );
}
