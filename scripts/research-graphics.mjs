// Charts use the same archived figures as the study cards and tables.
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);
const number = new Intl.NumberFormat('en-US');
export const voteCount = value => `${number.format(value)} ${value===1?'vote':'votes'}`;
const magnitude = value => Math.abs(value)<1&&value!==0 ? Number(Math.abs(value).toFixed(3)) : Number(Math.abs(value).toFixed(1));
// Keep margins clear when an archived tabulation may differ from a later ruling.
export const closeGap = row => row.office==='Governor' ? row.value>0&&row.value<.01 ? 'Under 0.01 points' : points(row.value) : voteCount(row.voteGap);
export const metricNumber = value => value.toFixed(value>0&&value<.01?3:2);
export const points = value => `${magnitude(value)} ${magnitude(value)===1?'point':'points'}`;
const tone = text => /Republican|^R$|^rep$/i.test(text) ? 'red' : /Democrat|^D$|^dem$/i.test(text) ? 'blue' : 'neutral';
const bounds = (value, min, max) => Math.max(min, Math.min(max, value));
const block = (kind, caption, markup) => `<div class="insight-graphic insight-${kind}" data-insight-graphic>${markup}<span class="insight-caption">${escape(caption)}</span></div>`;
const bars = rows => {
  const max = Math.max(0.01,...rows.map(row => row.value));
  return rows.map(({label,value}) => `<div class="insight-bar-row">
    <span>${escape(label)}</span><strong>${points(value)}</strong>
    <span class="insight-track" aria-hidden="true"><i class="insight-fill" style="--size:${value/max*100}%"></i></span>
  </div>`).join('');
};
const axis = `<div class="insight-axis"><span>Republican margin</span><span>Democratic margin</span></div>`;
const signedMargin = value => magnitude(value)===0?'Even':`${value<0?'Republican':'Democratic'} +${magnitude(value)}`;
const marginStory = value => magnitude(value)===0?'an even split':`a ${value<0?'Republican':'Democratic'} lead of ${points(value)}`;
const winLabel = party => tone(party)==='red'?'Republican':tone(party)==='blue'?'Democratic':'same-party';

export function researchStory(key,rows,reference){
  const top=rows[0];
  const stories={
    'competitive-counties':()=>['Close counties','Where are presidential races consistently close?',
      `${top.name} averaged a gap of ${points(top.value)} between Democrats and Republicans across ${top.count} elections.`,'Compare the closest counties'],
    'political-shifts':()=>['County shifts','Which county shifted the most?',
      `${top.name} went from ${marginStory(reference.from)} in ${reference.firstYear} to ${marginStory(reference.to)} in ${top.year}.`,'Explore the biggest shifts'],
    'swing-states':()=>['Battlegrounds','Which state keeps coming down to the wire?',
      `${top.name} finished within five points in ${reference.filter(row=>Math.abs(row.value)<5).length} of ${reference.length} presidential elections.`,'Compare the states'],
    'voting-streaks':()=>['Voting streaks','Where does the same party keep winning?',
      `${top.name} logged ${top.value} straight ${winLabel(top.detail)} presidential wins in the available results through ${top.year}.`,'See the longest streaks'],
    'closest-presidential':()=>['Presidential history','How close has the popular vote gotten?',
      `The ${top.year} presidential popular vote was separated by just ${points(top.value)} in the archive.`,'Compare the closest races'],
    'closest-senate-governor':()=>['Narrow victories','What does a razor-thin win look like?',
      `In ${top.year}, ${top.name}’s ${top.office.toLowerCase()} candidates were separated by ${closeGap(top).toLowerCase()} in the archived tally.`,'See the narrowest margins'],
    'county-state-differences':()=>['County vs. state','Where did a county vote most differently from its state?',
      `${top.name} averaged ${marginStory(reference.county)} while its state averaged ${marginStory(reference.state)} in the same ${top.count} elections.`,'Compare counties with their states'],
    'state-realignments':()=>['State shifts','Which state moved furthest?',
      `${top.name} shifted ${points(top.value)} ${top.detail.toLowerCase()} from ${reference.firstYear} to ${top.year}.`,'Explore shifts by state']
  };
  const [topic,question,finding,action]=stories[key]();
  return {topic,question,finding,action};
}

function shift(from,to,firstYear,lastYear){
  const scale=Math.max(5,Math.abs(from),Math.abs(to));
  const position = value=>50+value/scale*43;
  const start=position(from),end=position(to);
  return block('shift','Margin between Democrats and Republicans',`${axis}<div class="insight-shift-track" aria-hidden="true">
    <i class="insight-origin" style="--point:${start}%"></i>
    <i class="insight-travel ${to<from?'red':'blue'}" style="--start:${start}%;--end:${end}%"></i>
  </div><div class="insight-ends"><span><small>${firstYear}</small><strong>${signedMargin(from)}</strong></span><span><small>${lastYear}</small><strong>${signedMargin(to)}</strong></span></div>`);
}

export function researchGraphic(key, rows, reference){
  if(!rows.length)return '';
  const top=rows[0];
  switch(key){
    case 'competitive-counties':
      return block('competition','Average presidential margin · smaller is closer',bars(rows.slice(0,3).map(row=>({label:row.name,value:row.value}))));
    case 'political-shifts':
      return shift(reference.from,reference.to,reference.firstYear,top.year);
    case 'swing-states':
      return block('swing',`${top.name} · filled squares mark races under five points`,
        `<div class="insight-tiles">${reference.map(({year,value},i)=>`<span style="--step:${i}"><i class="${Math.abs(value)<5?'qualified':''}" aria-hidden="true"></i><small>${year}</small><span class="visually-hidden"> · ${Math.abs(value)<5?'within':'outside'} five points</span></span>`).join('')}</div>`);
    case 'voting-streaks':
      return block('streak',`${top.name} · ${top.value} consecutive comparable wins`,
        `<div class="insight-tiles">${reference.map((year,i)=>`<span style="--step:${i}"><i class="${tone(top.detail)} qualified" aria-hidden="true">${tone(top.detail)==='blue'?'D':tone(top.detail)==='red'?'R':'•'}</i><small>${year}</small></span>`).join('')}</div>`);
    case 'closest-presidential': {
      const races=rows.slice(0,4).sort((a,b)=>a.year-b.year);
      const largest=Math.max(...races.map(r=>r.value));
      return block('timeline','Four closest national popular votes',
        `<div class="insight-columns">${races.map(r=>`<span><strong>${points(r.value)}</strong><i style="--height:${r.value/largest*100}%" aria-hidden="true"></i><small>${r.year}</small></span>`).join('')}</div>`);
    }
    case 'closest-senate-governor': {
      const best=['Senate','Governor'].map(office=>rows.find(r=>r.office===office)).filter(Boolean);
      const max=Math.max(.01,...best.map(r=>r.value));
      return block('contests','Closest archived race by share of the vote',`<div class="insight-versus">${best.map(r=>`<span><small>${r.office} · ${r.year}</small><strong>${closeGap(r)}</strong><span>${escape(r.name)}</span>
        <i class="insight-gap" style="--gap:${r.value/max*70}%" aria-hidden="true"><b></b><b></b></i></span>`).join('')}</div>`);
    }
    case 'county-state-differences': {
      const scale=Math.max(5,Math.abs(reference.county),Math.abs(reference.state));
      const line=(label,value)=>`<div class="insight-margin-row"><span>${label}</span><strong>${signedMargin(value)}</strong>
        <span class="insight-shift-track" aria-hidden="true"><i class="insight-origin" style="--point:${50+value/scale*43}%"></i></span></div>`;
      return block('comparison',`${top.name} · average margins in the same elections`,axis+line('County',reference.county)+line('State',reference.state));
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
