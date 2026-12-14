// Charts use the same archived figures as the study cards and tables.
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);
const pp = value => Number(value).toFixed(2) + ' pp';
const tone = text => /Republican|^R$|^rep$/i.test(text) ? 'red' : /Democrat|^D$|^dem$/i.test(text) ? 'blue' : 'neutral';
const bounds = (value, min, max) => Math.max(min, Math.min(max, value));
const block = (kind, caption, markup) => `<div class="insight-graphic insight-${kind}" data-insight-graphic>${markup}<span class="insight-caption">${escape(caption)}</span></div>`;
const bars = rows => {
  const max = Math.max(0.01,...rows.map(row => row.value));
  return rows.map(({label,value}) => `<div class="insight-bar-row">
    <span>${escape(label)}</span><strong>${pp(value)}</strong>
    <span class="insight-track" aria-hidden="true"><i class="insight-fill" style="--size:${value/max*100}%"></i></span>
  </div>`).join('');
};
const axis = `<div class="insight-axis"><span>Republican margin</span><span>Democratic margin</span></div>`;
const signedMargin = value => Math.abs(value) < .005 ? 'Even' : `${value < 0 ? 'R' : 'D'} +${Math.abs(value).toFixed(2)}`;

function shift(from,to,caption){
  const scale=Math.max(5,Math.abs(from),Math.abs(to));
  const position = value=>50+value/scale*43;
  const start=position(from),end=position(to);
  return block('shift',caption,`${axis}<div class="insight-shift-track" aria-hidden="true">
    <i class="insight-origin" style="--point:${start}%"></i>
    <i class="insight-travel ${to<from?'red':'blue'}" style="--start:${start}%;--end:${end}%"></i>
  </div><div class="insight-ends"><span>${signedMargin(from)}</span><span>${signedMargin(to)}</span></div>`);
}

export function researchGraphic(key, rows, reference){
  if(!rows.length)return '';
  const top=rows[0];
  switch(key){
    case 'competitive-counties':
      return block('competition','Average presidential margin · smaller is closer',bars(rows.slice(0,3).map(row=>({label:row.name,value:row.value}))));
    case 'political-shifts':
      return shift(reference.from,reference.to,`${top.name} · ${reference.firstYear} → ${top.year}`);
    case 'swing-states':
      return block('swing',`${top.name} · filled squares show margins under 5 pp`,
        `<div class="insight-tiles">${reference.map(({year,value},i)=>`<span style="--step:${i}"><i class="${Math.abs(value)<5?'qualified':''}" aria-hidden="true"></i><small>${year}</small><span class="visually-hidden"> · ${Math.abs(value)<5?'within':'outside'} five points</span></span>`).join('')}</div>`);
    case 'voting-streaks':
      return block('streak',`${top.name} · ${top.value} consecutive comparable wins`,
        `<div class="insight-tiles">${reference.map((year,i)=>`<span style="--step:${i}"><i class="${tone(top.detail)} qualified" aria-hidden="true">${tone(top.detail)==='blue'?'D':tone(top.detail)==='red'?'R':'•'}</i><small>${year}</small></span>`).join('')}</div>`);
    case 'closest-presidential': {
      const races=rows.slice(0,4).sort((a,b)=>a.year-b.year);
      const largest=Math.max(...races.map(r=>r.value));
      return block('timeline','Four closest national popular votes',
        `<div class="insight-columns">${races.map(r=>`<span><strong>${pp(r.value)}</strong><i style="--height:${r.value/largest*100}%" aria-hidden="true"></i><small>${r.year}</small></span>`).join('')}</div>`);
    }
    case 'closest-senate-governor': {
      const best=['Senate','Governor'].map(office=>rows.find(r=>r.office===office)).filter(Boolean);
      const max=Math.max(.01,...best.map(r=>r.value));
      return block('contests','Closest archived final margin by office',`<div class="insight-versus">${best.map(r=>`<span><small>${r.office} · ${r.year}</small><strong>${pp(r.value)}</strong><span>${escape(r.name)}</span>
        <i class="insight-gap" style="--gap:${r.value/max*70}%" aria-hidden="true"><b></b><b></b></i></span>`).join('')}</div>`);
    }
    case 'county-state-differences': {
      const scale=Math.max(5,Math.abs(reference.county),Math.abs(reference.state));
      const line=(label,value)=>`<div class="insight-margin-row"><span>${label}</span><strong>${signedMargin(value)}</strong>
        <span class="insight-shift-track" aria-hidden="true"><i class="insight-origin" style="--point:${50+value/scale*43}%"></i></span></div>`;
      return block('comparison',`${top.name} · mean margins in matched elections`,axis+line('County',reference.county)+line('State',reference.state));
    }
    case 'state-realignments': {
      const scale=Math.max(5,Math.abs(reference.from),Math.abs(reference.to));
      const y1=bounds(50-reference.from/scale*38,12,88),y2=bounds(50-reference.to/scale*38,12,88);
      return block('realignment',`${top.name} · statewide presidential margin`,`<div class="insight-slope" style="--first:${y1}%;--last:${y2}%" aria-hidden="true"><i></i><b></b><b></b></div>
        <div class="insight-ends"><span>${reference.firstYear} · ${signedMargin(reference.from)}</span><span>${top.year} · ${signedMargin(reference.to)}</span></div>`);
    }
    default:return '';
  }
}
