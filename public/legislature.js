import {chamberPresentation} from './chamber-presentation.js?v=20261209';
import {syncExplorerLink} from './explorer-nav.js?v=cleanup1';
import {createWashingtonMap} from './wa-legislative-map.js';

const el = id => document.getElementById(id);
const picker = el('leg-state');
const format = new Intl.NumberFormat('en-US');
const escapeText = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const params = new URLSearchParams(location.search);
const yearPicker = el('election-year');
const years = Array.from({length:Number(yearPicker.max)-Number(yearPicker.min)+1},(_,i)=>Number(yearPicker.min)+i);
let timelineArchive, detailTimer, ticksState;
const availableYears = () => timelineArchive ? years.filter(value=>Object.values(timelineArchive.states[state]?.[value]?.chambers || {}).some(counts=>counts.some(n=>n>0))) : years;
const closestYear = value => availableYears().reduce((best,candidate)=>Math.abs(candidate-value)<=Math.abs(best-value) ? candidate : best,availableYears()[0] || value);
let year = years.includes(Number(params.get('year'))) ? Number(params.get('year')) : 2024;
let state = [...picker.options].some(option => option.value === params.get('state')) ? params.get('state') : 'WA';
let filter = ['house','senate'].includes(params.get('chamber')) ? params.get('chamber') : 'all';
let data;
let view = params.get('view') === 'map' ? 'map' : 'chamber';
const washingtonMap = createWashingtonMap(el('wa-district-map'), {params, escapeText, onChange:updateUrl});
const hasDistrictMap = () => state === 'WA' && year === 2024;
let request = 0;
const cache = new Map();

function chamberName(key) {
  if (state === 'NE') return 'Unicameral Legislature';
  if (key === 'senate') return 'State Senate';
  if (['CA','NV','NY','WI'].includes(state)) return 'State Assembly';
  if (['MD','VA','WV'].includes(state)) return 'House of Delegates';
  if (state === 'NJ') return 'General Assembly';
  return 'State House';
}
function seatPoints(total) {
  const rings = total <= 60 ? 4 : total <= 120 ? 6 : total <= 210 ? 8 : 11;
  const radii = Array.from({length:rings},(_,index) => 51 + index * 82 / (rings-1));
  const sum = radii.reduce((a,b) => a+b,0);
  let allocated = 0;
  return radii.flatMap((radius,row) => {
    const count = row === rings-1 ? total-allocated : Math.round(total * radius / sum);
    allocated += count;
    return Array.from({length:count},(_,index) => {
      const angle = Math.PI * (index+.5)/count;
      return {angle,x:150-radius*Math.cos(angle),y:145-radius*Math.sin(angle)};
    });
  }).sort((a,b) => a.angle-b.angle);
}
function chart(key,counts) {
  const [dem,rep,other,vacant] = counts;
  const total = counts.reduce((a,b) => a+b,0);
  const name = chamberName(key);
  const categories = [
    ['dem','Democratic',dem],['rep','Republican',rep],
    ['other',state === 'NE' ? 'Nonpartisan' : 'Other / unresolved',other],['vacant','Vacant',vacant],
  ].filter(([, ,count]) => count);
  const distribution = categories.flatMap(([color,,count]) => Array(count).fill(color));
  const radius = total > 210 ? 3 : total > 120 ? 4 : total > 60 ? 5 : 6;
  const dots = seatPoints(total).map(({x,y},index) =>
    `<circle class="chamber-seat ${distribution[index]}" data-group="${distribution[index]}" style="--delay:${Math.round(470*index/total)}ms" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${radius}"/>`).join('');
  const label = categories.map(([,party,count]) => count+' '+party).join(', ');
  const presentation=chamberPresentation(counts,{historical:data.historical,size:data.sizes?.[key],state});
  const count = data.raceCounts?.[key] ?? data.races.filter(race => race.chamber === key).length;
  function groupButton(color,party,n,primary=false){
    const pct=total?(100*n/total).toFixed(1):'0.0';
    const detail=data.historical?'of reported wins':'of seats';
    return `<button type="button" class="${primary?'score-party score-'+(color==='other'?'nonpartisan':color):'seat-extra'}" data-group="${color}" data-share="${pct}%" data-label="${party}" aria-pressed="false" aria-label="${party}, ${n}, ${pct}% ${detail}"><span>${party}</span><strong>${n}</strong></button>`;
  }
  return `<article class="card chamber-card is-${presentation.tone}" data-chamber-key="${key}">
    <div class="chamber-heading"><h2>${name}</h2><span class="chamber-status ${presentation.tone}">${presentation.status}</span></div>
    <p class="seat-context">${presentation.context}</p>
    <div class="chamber-scoreboard" aria-label="${name} seat totals">
      ${state==='NE'?groupButton('other','Nonpartisan',other,true):groupButton('dem','Democratic',dem,true)+`<div class="score-total"><span>${total} ${data.historical?'reported wins':'total seats'}</span></div>`+groupButton('rep','Republican',rep,true)}
    </div>
    <div class="party-counts"${other&&state!=='NE'||vacant?'':' hidden'}>${categories.filter(([color])=>color==='other'&&state!=='NE'||color==='vacant').map(args=>groupButton(...args)).join('')}</div>
    <div class="seat-readout" aria-live="polite" data-unit="${data.historical?'reported wins':'seats'}">Select a total or a dot to see its share</div>
    <svg viewBox="0 0 300 154" role="img" aria-label="${name}, ${label}. ${presentation.context}.">
      <path class="seat-arc" d="M9 145A141 141 0 0 1 291 145M106 145A44 44 0 0 1 194 145"/>${dots}<text x="150" y="123" class="seat-center">${presentation.center}</text><text x="150" y="138" class="seat-caption">${presentation.caption}</text>
    </svg>
    <div class="chamber-bottom"><span>${presentation.footer}</span>${count ? `<button type="button" data-show-races="${key}"${data.timelineOnly ? ' disabled' : ''}>View ${count} ${count === 1 ? 'race' : 'races'} <span aria-hidden="true">⌄</span></button>` : '<span>No races listed</span>'}</div>
  </article>`;
}
function raceCard(race) {
  const {district,position,candidates} = race;
  const winners = candidates.filter(c => c.won ?? (state === 'WA' && c === candidates[0]));
  const winnerText = winners.length ? winners.map(c => c.name).join(', ') : 'Winner unavailable';
  const top = winners.length === 1 ? winners[0] : null;
  const runnerUp = top && candidates.filter(c => c !== top && Number.isInteger(c.votes) && !/^write.ins?$/i.test(c.name)).sort((a,b)=>b.votes-a.votes)[0];
  const margin = runnerUp && top.share != null && runnerUp.share != null && top.share >= runnerUp.share ? (top.share-runnerUp.share).toFixed(2)+' pp margin' : '';
  const summary = [top?.share != null ? top.share.toFixed(2)+'%' : '', margin, winners.length>1 ? 'Multiple seats' : ''].filter(Boolean).join(' · ');
  const label = [chamberName(race.chamber),position ? 'Position '+position : '',race.special ? 'Special election' : '',race.round || '',race.date || ''].filter(Boolean).join(' · ');
  return `<details class="race"><summary>
    <span><b>District ${escapeText(district)}</b><small>${label}</small></span>
    <span><b>${escapeText(winnerText)}</b><small>${summary}</small></span>
    <span class="chevron" aria-hidden="true">⌄</span></summary>
    <div class="candidate-lines">${candidates.map(candidate => `<div class="candidate-line"><span><b>${escapeText(candidate.name === 'WRITE-IN' ? 'Write-ins' : candidate.name)}</b><small>${[escapeText(candidate.party),winners.includes(candidate) ? 'Elected' : ''].filter(Boolean).join(' · ')}</small></span><span>${candidate.votes == null ? '—' : format.format(candidate.votes)+' votes'}</span><span>${candidate.share == null ? '—' : candidate.share.toFixed(2)+'%'}</span></div>`).join('')}
    ${race.shareBasisNote?`<p class="archive-note">${escapeText(race.shareBasisNote)}</p>`:''}
    <a class="race-source" href="${escapeText(race.source)}">Election source ↗</a></div>
  </details>`;
}
function updateUrl() {
  const url = new URL(location.href);
  url.search = '';
  if (state !== 'WA') url.searchParams.set('state',state);
  if (year !== 2024) url.searchParams.set('year',year);
  if (filter !== 'all') url.searchParams.set('chamber',filter);
  if (hasDistrictMap() && view === 'map') {
    url.searchParams.set('view','map');
    washingtonMap.writeParams(url.searchParams);
  }
  history.replaceState(null,'',url);
  const fips = picker.selectedOptions[0].dataset.fips;
  syncExplorerLink('compare',fips,year);
  syncExplorerLink('overview',fips,year);
  syncExplorerLink('president', fips, year);
  syncExplorerLink('governor', fips, year);
  syncExplorerLink('house', fips, year);
  syncExplorerLink('senate', fips, year);
}
function renderRaces() {
  if (!data) return;
  document.querySelectorAll('[data-chamber]').forEach(button => {
    button.hidden = button.dataset.chamber === 'house' && state === 'NE';
    button.setAttribute('aria-pressed',button.dataset.chamber === filter);
  });
  const query = el('race-search').value.trim().toLowerCase();
  const districtQuery = /^(?:district|ld)\s+(.+)$/.exec(query);
  const races = data.races.filter(race => {
    if (filter !== 'all' && race.chamber !== filter) return false;
    const district = String(race.district).toLowerCase();
    return districtQuery ? district === districtQuery[1] : !query || district === query ||
      race.candidates.some(candidate => candidate.name.toLowerCase().includes(query));
  });
  const withVotes = races.filter(race => race.candidates.some(candidate => candidate.votes != null)).length;
  el('race-count').textContent = `${races.length} ${races.length === 1 ? 'race' : 'races'}` +
    (withVotes < races.length ? ' · ' + format.format(withVotes) + ' with vote totals' : '');
  const empty = data.races.length ? 'No races match your filters.' : data.sources.some(([label]) => label !== 'NCSL chamber snapshot') || data.special ? 'District-level returns are not available here for this state and year.' : 'No state legislative races are listed for this state and year.';
  el('race-list').innerHTML = races.length ? races.map(race => raceCard(race)).join('') : '<p class="empty-races">'+empty+'</p>';
  el('race-list').scrollTop = 0;
  updateUrl();
}
function renderView() {
  const enabled = Boolean(data && hasDistrictMap());
  const showMap = enabled && view === 'map';
  el('legislature-views').hidden = !enabled;
  el('wa-district-map').hidden = !showMap;
  el('election-context').hidden = true;
  el('chambers').hidden = showMap;
  el('st-simulator').hidden = showMap;
  el('races').hidden = showMap;
  document.querySelectorAll('[data-leg-view]').forEach(button =>
    button.setAttribute('aria-pressed',button.dataset.legView === view));
  if (showMap && !data.timelineOnly) washingtonMap.show(data.races);
}
function renderChambers() {
  renderSimulator();
  const container=el('chambers');
  const keys=Object.keys(data.chambers).sort();
  if (!keys.length) {
    container.innerHTML='<p class="card chamber-card">No chamber election wins are listed for this state and year.</p>';
    return;
  }
  const current=new Map([...container.querySelectorAll('[data-chamber-key]')].map(card=>[card.dataset.chamberKey,card]));
  for (const key of keys) {
    const template=document.createElement('template');template.innerHTML=chart(key,data.chambers[key]);
    const next=template.content.firstElementChild;
    const card=current.get(key);
    if (!card) {container.append(next);continue;}
    card.className=next.className;
    delete card.dataset.pinned;
    delete card.dataset.highlight;
    const oldSvg=card.querySelector('svg'), newSvg=next.querySelector('svg');
    const existing=[...oldSvg.querySelectorAll('circle')];
    const incoming=[...newSvg.querySelectorAll('circle')];
    for (let index=0;index<Math.max(existing.length,incoming.length);index++) {
      const before=existing[index],after=incoming[index];
      if (!after) before.remove();
      else if (!before) oldSvg.insertBefore(after,oldSvg.querySelector('text'));
      else for (const attribute of after.attributes) before.setAttribute(attribute.name,attribute.value);
    }
    oldSvg.setAttribute('aria-label',newSvg.getAttribute('aria-label'));
    for (const selector of ['.seat-center','.seat-caption']) oldSvg.querySelector(selector).textContent=newSvg.querySelector(selector).textContent;
    for (const selector of ['.chamber-heading','.seat-context','.chamber-scoreboard','.party-counts','.seat-readout','.chamber-bottom']) card.querySelector(selector).replaceWith(next.querySelector(selector));
    current.delete(key);
  }
  for (const card of current.values()) card.remove();
  for (const child of [...container.children]) if (!child.dataset.chamberKey) child.remove();
}
function syncTimeline() {
  const stops=availableYears();
  const first=stops[0] || years[0],last=stops.at(-1) || years.at(-1);
  yearPicker.min=first;yearPicker.max=last;
  if (ticksState!==state) {
    el('timeline-ticks').replaceChildren();
    for (const value of stops) {
      const button=document.createElement('button');button.type='button';button.dataset.year=value;
      button.textContent=value;button.setAttribute('aria-label','Show '+value+' legislative data');
      button.className=(value===first || value===last || (value%4===0 && last-value>2)) ? 'is-major' : '';
      button.style.left=((value-first)/Math.max(1,last-first)*100)+'%';
      el('timeline-ticks').append(button);
    }
    ticksState=state;
  }
  yearPicker.value=year;
  yearPicker.setAttribute('aria-valuetext',year+' · '+(year<=2022 ? 'seats won in the election' : 'full chamber snapshot'));
  el('timeline-year').textContent=year;
  el('chamber-timeline').style.setProperty('--timeline-progress',((year-first)/Math.max(1,last-first)*100)+'%');
  for (const button of el('timeline-ticks').querySelectorAll('button')) button.setAttribute('aria-pressed',String(Number(button.dataset.year)===year));
  el('timeline-coverage').textContent=year<=2022
    ? 'Historical election returns: graphics show seats won, not the full chamber. Full chamber snapshots begin in 2023.'
    : 'Full chamber snapshot · Latest archived year: '+years.at(-1)+'. Snapshot dates appear below.';
}
function renderContext() {
  el('election-context').hidden = true;
}

function renderSelection({delay=0}={}) {
  const token=++request;
  clearTimeout(detailTimer);
  year=closestYear(year);
  const key=year+'-'+state;
  picker.value=state;
  const stateName=picker.selectedOptions[0].textContent;
  el('legislature-heading').textContent=stateName+"’s Legislature";
  if (state==='NE' && filter==='house') filter='all';
  syncTimeline();
  const compact=timelineArchive?.states[state]?.[year];
  if (compact) {
    data={...compact,races:[],sources:[],timelineOnly:true};
    renderContext();
    renderChambers();
    renderView();
  }
  el('races').setAttribute('aria-busy','true');
  el('race-count').textContent='Updating district results…';
  el('state-sources').replaceChildren();
  updateUrl();
  detailTimer=setTimeout(()=>loadSelection(token,key),delay);
}
async function loadSelection(token,key) {
  if (token!==request) return;
  try {
    if (!cache.has(key)) cache.set(key,fetch('./data/legislature-'+key+'.json').then(response=>{
      if (!response.ok) throw new Error('Legislative returns unavailable');
      return response.json();
    }).catch(error=>{cache.delete(key);throw error;}));
    const result=await cache.get(key);
    if (token!==request) return;
    data=result;
    renderContext();
    renderChambers();
    el('state-sources').innerHTML=data.sources.length ? '<p>Selected state sources: '+data.sources.map(([label,url])=>`<a href="${escapeText(url)}">${escapeText(label)}</a>`).join(' · ')+'</p>' : '';
    renderView();
    el('races').setAttribute('aria-busy','false');
    renderRaces();
  } catch(error) {
    if (token===request) {
      el('race-count').textContent='District results could not load. Try another year.';
      el('race-list').replaceChildren();
      el('races').setAttribute('aria-busy','false');
    }
    console.error(error);
  }
}
picker.addEventListener('change',() => {
  state = picker.value;
  el('race-search').value = '';
  renderSelection();
});
yearPicker.addEventListener('input',()=>{
  const target=Number(yearPicker.value);
  const stops=availableYears();
  year=stops.includes(target) ? target : target>year ? stops.find(value=>value>=target) ?? stops.at(-1) : [...stops].reverse().find(value=>value<=target) ?? stops[0];
  view='chamber';
  renderSelection({delay:130});
});
yearPicker.addEventListener('change',()=>renderSelection());
el('timeline-ticks').addEventListener('click',event=>{
  const button=event.target.closest('[data-year]');if(!button)return;
  year=Number(button.dataset.year);view='chamber';renderSelection();
});
document.querySelectorAll('[data-chamber]').forEach(button => button.addEventListener('click',() => {
  filter = button.dataset.chamber;
  renderRaces();
}));
el('race-search').addEventListener('input',renderRaces);
el('legislature-views').addEventListener('click',event => {
  const button = event.target.closest('[data-leg-view]');
  if (!button || button.dataset.legView === view) return;
  view = button.dataset.legView;
  renderView();
  updateUrl();
});
el('chambers').addEventListener('click',event => {
  const button = event.target.closest('[data-show-races]');
  if (!button) return;
  filter = button.dataset.showRaces;
  el('race-search').value = '';
  renderRaces();
  el('races-title').focus();
});
fetch('./data/chamber-timeline.json').then(response=>{
  if(!response.ok)throw new Error('Timeline metadata unavailable');return response.json();
}).then(archive=>{timelineArchive=archive;renderSelection();}).catch(error=>{
  console.error(error);renderSelection();
});

// Hypothetical transfers never change the historical seat chart or race data.
function renderSimulator(){
  const host=el('st-simulator');
  const keys=Object.keys(data.chambers).filter(k=>data.chambers[k][0]+data.chambers[k][1]>0);
  if(data.historical||state==='NE'||!keys.length){host.replaceChildren();return}
  const stamp=state+year+JSON.stringify(data.chambers);
  if(host.firstElementChild?.dataset.snapshot===stamp)return;
  const keepOpen=host.querySelector('details')?.open;
  host.innerHTML=`<details class="st-lab"><summary>What would shift a majority? <span>Try a seat swap</span></summary>
  <div class="st-lab-body"><div class="st-switch">${keys.map(k=>`<button>${chamberName(k)}</button>`).join('')}</div>
  <output aria-live="polite"></output>
  <div class="st-bar"><i></i><i></i><i></i></div>
  <div class="st-slider"><span>← To Democrats</span><input type="range" aria-label="Seats shifted toward Republicans"><span>To Republicans →</span><button>Reset</button></div>
  <small>Hypothetical party totals · Other seats and vacancies stay fixed. Coalition leadership can differ.</small></div></details>`;
  const lab=host.firstElementChild;
  lab.dataset.snapshot=stamp;
  lab.open=!!keepOpen;
  const slider=host.querySelector('input'),buttons=host.querySelectorAll('.st-switch button');
  function choose(key){
    const counts=data.chambers[key], [d,r]=counts;
    const {total,majority}=chamberPresentation(counts,{state});
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(keys[i]===key)));
    slider.min=-r;slider.max=d;slider.value=0;
    slider.oninput=()=>{
      const delta=Number(slider.value),blue=d-delta,red=r+delta;
      const outcome=blue>=majority?'Democratic majority':red>=majority?'Republican majority':'No party majority';
      slider.setAttribute('aria-valuetext',delta?Math.abs(delta)+' seats to '+(delta>0?'Republicans':'Democrats'):'Original totals');
      host.querySelector('output').value=`D ${blue}  ·  R ${red}  —  ${outcome} (${majority} needed)`;
      host.querySelectorAll('i').forEach((bar,i)=>bar.style.flex=String([blue,total-d-r,red][i]));
    };
    slider.oninput();
    host.querySelector('.st-slider button').onclick=()=>{slider.value=0;slider.oninput()};
  }
  buttons.forEach((button,i)=>button.onclick=()=>choose(keys[i]));
  choose(keys[0]);
}

function highlightGroup(card,group){
  const readout=card.querySelector('.seat-readout');
  const buttons=[...card.querySelectorAll('button[data-group]')];
  const active=buttons.find(b=>b.dataset.group===group);
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.group===card.dataset.pinned));
  if(active)card.dataset.highlight=group;
  else delete card.dataset.highlight;
  const text=active?active.dataset.label+' · '+active.querySelector('strong').textContent+' of '+card.querySelectorAll('.chamber-seat').length+' '+readout.dataset.unit+' · '+active.dataset.share:'Select a total or a dot to see its share';
  if(readout.textContent!==text)readout.textContent=text;
}
const chamberGrid=el('chambers');
for(const type of ['pointerover','pointerout','click','keydown']){
  chamberGrid.addEventListener(type,event=>{
    const target=event.target.closest('[data-group]');
    const card=target?.closest('.chamber-card');
    if(!card)return;
    const group=target.dataset.group;
    if(type==='keydown'){
      if(event.key!=='Escape')return;
      delete card.dataset.pinned;
    }else if(type==='click'){
      if(card.dataset.pinned===group)delete card.dataset.pinned;
      else card.dataset.pinned=group;
    }else{
      if(event.pointerType!=='mouse'||target.contains(event.relatedTarget))return;
      if(type==='pointerover')return highlightGroup(card,group);
    }
    highlightGroup(card,card.dataset.pinned);
  });
}
