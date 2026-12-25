import { number, color, points } from './insight-story.js';
const formats = [
  [1080, 1080],
  [1080, 1350],
  [1080, 1920],
  [1600, 900],
];
const offices = {
  presidential: 'President',
  senate: 'U.S. Senate',
  house: 'U.S. House',
  governor: 'Governor',
};
function draw(canvas, d, svg, w, h) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d'),
    pad = w * 0.06,
    wide = w > h,
    tall = h > 1500,
    body = w - pad * 2;
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, '#1e3654');
  gradient.addColorStop(1, '#091422');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  function text(str, x, y, size, ink = '#f6faff', width = body, bold = 700) {
    ctx.font = `${bold} ${size}px system-ui`;
    ctx.fillStyle = ink;
    ctx.fillText(str, x, y, width);
  }
  function wrap(str, y, size, width, ink, lines) {
    ctx.font = `700 ${size}px system-ui`;
    const words = str.split(' ');
    let line = '',
      n = 0;
    for (const word of words) {
      if (line && ctx.measureText(line + ' ' + word).width > width && n < lines - 1) {
        text(line, pad, y, size, ink, width);
        line = '';
        y += size * 1.16;
        n++;
      }
      line += (line ? ' ' : '') + word;
    }
    text(line, pad, y, size, ink, width);
  }
  text('THE ELECTION STANDARD', pad, h * 0.073, 30, '#b7d6f4');
  text(
    `${d.year}   /   ${offices[d.office]}   /   ${d.place}${d.local ? ' · ' + d.state : ''}`,
    pad,
    h * 0.147,
    wide ? 46 : 38,
    '#ffd27b',
  );
  const map = svg?.viewBox.baseVal;
  const width = map && !tall ? body * 0.665 : body;
  wrap(d.title, h * 0.25, wide ? 58 : 52, width, '#fff', 3);
  if (map?.width) {
    const scale = Math.min((tall ? body : body * 0.29) / map.width, (h * 0.2) / map.height);
    ctx.save();
    ctx.translate(
      tall ? (w - map.width * scale) / 2 : w - pad - map.width * scale,
      h * (tall ? 0.345 : 0.19),
    );
    ctx.scale(scale, scale);
    ctx.translate(-map.x, -map.y);
    for (const el of svg.querySelectorAll('path')) {
      const p = new Path2D(el.getAttribute('d'));
      ctx.fillStyle = el.getAttribute('fill');
      ctx.fill(p);
      ctx.strokeStyle = '#142638';
      ctx.lineWidth = 1.3 / scale;
      ctx.stroke(p);
    }
    ctx.restore();
    const caption = d.local ? 'Gold · selected area' : 'Gold · closest D–R margin';
    text(
      caption,
      tall ? (w - map.width * scale) / 2 : w - pad - map.width * scale,
      (tall ? 0.345 : 0.19) * h + map.height * scale + 25,
      20,
      '#ffd27b',
      map.width * scale,
    );
  }
  const rows = d.rows || [],
    start = h * (tall ? 0.6 : 0.49);
  if (rows.length)
    rows.slice(0, 2).forEach((r, i) => {
      const y = start + i * h * (tall ? 0.085 : 0.125);
      text(
        r.name + (['D', 'R'].includes(r.party) ? ' (' + r.party + ')' : ''),
        pad,
        y,
        35,
        '#fff',
        body * 0.59,
      );
      text(
        number(r.votes) + '   ' + ((100 * r.votes) / d.total).toFixed(2) + '%',
        pad + body * 0.61,
        y,
        31,
        color(r.party),
        body * 0.39,
      );
      ctx.fillStyle = '#304562';
      ctx.fillRect(pad, y + 23, body, 19);
      ctx.fillStyle = color(r.party);
      ctx.fillRect(pad, y + 23, (body * r.votes) / d.total, 19);
    });
  else wrap(d.summary, start, 32, body, '#c0d5ed', 3);
  const stats = [number(d.total) + ' votes'];
  if (Number.isFinite(d.margin)) stats.push(points(d.margin) + ' margin');
  if (Number.isFinite(d.swing))
    stats.push(
      points(d.swing) +
        ' swing' +
        (d.swing ? ' to ' + (d.swing > 0 ? 'D' : 'R') : '') +
        ' vs ' +
        d.previousYear,
    );
  text(stats.join('   ·   '), pad, h * 0.813, 33, '#a8d6ff');
  text(
    'Source   /   The Election Standard election archive   ·   Recorded totals',
    pad,
    h * 0.894,
    23,
    '#b4c6df',
    body,
    500,
  );
  text('theelectionstandard.com' + location.pathname + location.search, pad, h * 0.95, 24);
}
export async function preview(modal, d, root) {
  const picker = document.createElement('select'),
    canvas = document.createElement('canvas'),
    bar = document.createElement('div'),
    save = document.createElement('a');
  picker.setAttribute('aria-label', 'Graphic format');
  bar.className = 'is-actions';
  canvas.setAttribute('aria-label', d.title);
  formats.forEach(([w, h], i) =>
    picker.add(new Option(['Square', 'Portrait', 'Story', 'Landscape'][i] + ' · ' + w + ' × ' + h, i)),
  );
  modal.append(picker, canvas, bar);
  let url,
    revision = 0;
  modal.addEventListener('close', () => {
    revision++;
    if (url) URL.revokeObjectURL(url);
  });
  picker.onchange = () => {
    const [w, h] = formats[picker.selectedIndex],
      token = ++revision;
    bar.replaceChildren();
    if (url) URL.revokeObjectURL(url);
    draw(canvas, d, root.querySelector('.is-geo svg'), w, h);
    canvas.toBlob((blob) => {
      if (token !== revision || !blob) return;
      url = URL.createObjectURL(blob);
      save.href = url;
      save.download = `election-${d.office}-${d.year}-${w}x${h}.png`;
      save.textContent = 'Save PNG';
      bar.append(save);
      const files = [new File([blob], save.download, { type: 'image/png' })];
      if (navigator.canShare?.({ files })) {
        const button = document.createElement('button');
        button.textContent = 'Share image';
        button.onclick = () => navigator.share({ files }).catch(() => {});
        bar.append(button);
      }
    }, 'image/png');
  };
  picker.onchange();
}
