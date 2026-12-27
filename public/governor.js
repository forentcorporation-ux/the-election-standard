import {mountNationalAnalysis} from './national-analysis.js?v=20261214';
import {mountStateInsights} from './state-insights.js?v=local-insights1';
import {percentageTotal,ballotNote,candidateMargin} from './election-math.js';
import {syncElectionUrl,decodeElectionUrl,getYearPicker} from './election-routing.js?v=cleanup1';
import {candidateColor,countyCandidates} from './candidate-colors.js?v=party-fix-20261205';
import {resultHeading,attachMapResults,voteRows,voteShare} from './election-results.js';
import {createElectionMap,loadCities,marginFill} from './map-view.js?v=20261122';
import {syncExplorerLink} from './explorer-nav.js?v=cleanup1';

const el = id => document.getElementById(id);
attachMapResults(el('result-panel'));
const map = el('map');
const electionMap = createElectionMap(map,{voteVolume:true});
const yearPicker = getYearPicker(document);
const statePicker = el('state');
const query = el('query');
const num = new Intl.NumberFormat('en-US');
const fmt = value => num.format(value);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum = values => values.reduce((a,b) => a+b,0);
const percent = (votes,total) => total ? votes/total*100 : 0;
const partyClass = party => party === 'D' ? 'dem' : party === 'R' ? 'rep' : party ? 'other' : '';
const inkClass = party => partyClass(party) === 'other' ? 'gov-other-text' : partyClass(party)+'-text';
const partyName = {D:'Democratic',R:'Republican',O:'Other parties / write-ins'};
const params = (await decodeElectionUrl(new URL(location.href))).searchParams;
const cache = new Map();
let year, state, area, states, labels, archive, races, counties;
let request = 0;

function data(path) {
  if (!cache.has(path)) cache.set(path,fetch('./data/'+path+'.json').then(response => {
    if (!response.ok) throw new Error('Could not load '+path);
    return response.json();
  }).catch(error => {cache.delete(path); throw error;}));
  return cache.get(path);
}

const stateName = code => states[code][1];
const currentRace = () => races[state];
const namedRace = () => currentRace() && {...currentRace(),candidates:currentRace().candidates.map(c=>c.slice(0,4))};
const place = id => counties[id]?.[0] || id;
const winningCandidate = race => race.candidates.find(c => c[4]) || race.candidates[0];
const statewideMargin = candidateMargin;
function localResult(votes) {
  const [r,d,o] = votes;
  const total = sum(votes);
  const ordered = [['R',r],['D',d],['O',o]].sort((a,b) => b[1]-a[1]);
  const tied = ordered[0][1] === ordered[1][1];
  return {party:tied ? '' : ordered[0][0],margin:percent(ordered[0][1]-ordered[1][1],total),total,ordered};
}
const points = n => (n > 0 && n < .01 ? n.toFixed(3) : n.toFixed(2)) + ' pp';

function updateUrl() {
  const url = new URL(location.href);
  url.search = '';
  if (year !== 2024) url.searchParams.set('year',year);
  if (state) url.searchParams.set('state',state);
  if (area) url.searchParams.set('area',area);
  syncElectionUrl('governor',url);
  syncExplorerLink('compare',state,year);
  syncExplorerLink('overview',state,year);
  syncExplorerLink('president',state,year);
  syncExplorerLink('house', state, year);
  syncExplorerLink('senate', state, year);
  syncExplorerLink('legislature',state ? states[state][0] : '',year);
}

function renderTrail() {
  el('back').hidden = !state;
  el('back-label').textContent = area ? 'State view' : 'U.S. view';
  el('crumb').innerHTML = area
    ? `<button type="button" class="crumb-btn" data-statewide>${esc(stateName(state))}</button><span class="slash">/</span><span>${esc(place(area))}</span>`
    : esc(state ? stateName(state) : 'United States');
}

function resultRows(items,total,grouped = false) {
  return voteRows(items.map(item => ({...item,color:candidateColor(namedRace(),item.name,item.party),party:partyClass(item.party),share:voteShare(item.votes,total)})),{grouped});
}
const stateInsights=mountStateInsights(document,{onCounty:id=>{if(area!==id)selectArea(id);}});
const nationalAnalysis=mountNationalAnalysis(document,{onSelect:code=>selectState(code)});
function renderResult() {
  nationalAnalysis.update('governor',year,state);
  stateInsights.update('governor',year,state,'',area);
  const result = el('result');
    let notice=el('archive-status');
    if(!notice){
      notice=document.createElement('p');
      notice.id='archive-status';
      notice.innerHTML='<a href="/results-2026">2026 results</a> · Reported returns may be incomplete. <a href="/methodology#2026">Coverage</a>';
      result.before(notice);
    }
    notice.hidden=year!==2026;
  const location = area ? place(area) : state ? stateName(state) : 'United States';
  const race = currentRace();
  if (!state) {
    const counts = {D:0,R:0,O:0};
    for (const item of Object.values(races)) {
      const party = winningCandidate(item)[1];
      counts[party in counts ? party : 'O']++;
    }
    result.innerHTML = `<div class="eyebrow">${year} · NATIONAL OVERVIEW</div><h2 class="result-headline">${Object.keys(races).length} governor races</h2><p>Select a state to see candidates and available county results. States without a race in this year are shaded gray.</p><div class="gov-grid-count">${[['D','Democratic'],['R','Republican'],['O','Other']].map(([party,name]) => `<div class="stat"><span>${name} wins</span><b class="${inkClass(party)}">${counts[party]}</b></div>`).join('')}</div>`;
    return;
  }
  const otherYears = Object.keys(archive).filter(key => archive[key].includes(state)).sort((a,b) => b-a);
  const years = `<div class="gov-note">Other election years in ${esc(stateName(state))}</div><div class="gov-years">${otherYears.filter(y => Number(y) !== year).map(y => `<button type="button" data-year="${y}">${y}</button>`).join('')}</div>`;
  if (!race) {
    result.innerHTML = `<div class="eyebrow">${esc(stateName(state))} · ${year}</div><h2 class="result-headline">No race listed</h2><p>Choose another election year to see this state’s governor results.</p>${years}`;
    return;
  }
  if (area) {
    const {party,margin,total,ordered} = localResult(race.counties[area]);
    const entries=countyCandidates(namedRace(),area);
    const headline = !party ? 'Vote totals are tied' : entries[0].name+' leads by '+points(margin);
    result.innerHTML = `<div class="returns-enter">${resultHeading(location,year+' Governor',headline)}${resultRows(entries,total)}<p class="gov-note">Candidate names are shown when a party total belongs to one candidate. Unitemized totals remain labeled; votes for multiple candidates are never split by estimation. ${esc(race.countyNote||'')}</p><a class="gov-source" href="${esc(race.localSource || 'https://politylab.org/usa-elections.html')}">County results source ↗</a></div>`;
    return;
  }
  const winner = winningCandidate(race);
  const margin = statewideMargin(race);
  const entries = race.candidates.map(([name,party,label,votes]) => ({name,party,label:label || partyName[party] || 'Other',votes}));
  const remainder = race.total-sum(entries.map(x => x.votes));
  if (remainder > 0) entries.push({name:'Other reported votes',party:'O',label:'',votes:remainder});
  result.innerHTML = `<div class="returns-enter">${resultHeading(location,year+' Governor'+(race.special ? ' special election' : ''),
    winner[0]+(race.reportedAt?' · Reported winner':' won')+(margin == null ? '' : ' · '+points(margin)+' margin')+' · '+fmt(race.total)+' votes')}
    ${resultRows(entries,percentageTotal(race))}<p class="gov-note">${esc((race.notes||[]).join(' '))} ${esc(ballotNote(race))}</p><a class="gov-source" href="${esc(race.source)}">Statewide results source ↗</a>${years}</div>`;
}

function mapPath(id,name,path,party,margin,hint,interactive,total) {
  const attrs = interactive ? `data-id="${id}" data-name="${esc(name)}" role="button" tabindex="${state ? -1 : 0}" aria-label="${esc(name+' · '+hint)}"` : '';
  return `<path class="geo" ${attrs} ${total == null ? '' : `data-votes="${total}"`} fill="${marginFill(partyClass(party),margin)}" d="${path}"></path>`;
}
let cities;
function renderMap() {
  el('map-kicker').textContent = state ? 'LOCAL MAP' : 'NATIONAL MAP';
  el('map-title').textContent = state ? stateName(state)+' governor results' : 'Where governor races were held';
  el('map-tag').textContent = state ? 'LOCAL RETURNS' : 'STATEWIDE WINNERS';
  const race = currentRace();
  const districts = state === '02' && Object.keys(race?.counties || {}).some(key => key.startsWith('AKD'));
  const local = Object.entries(counties || {}).filter(([id]) => state !== '02' || id.startsWith('AKD') === districts);
  const detail = local.map(([id,[name,path]]) => {
    const v = race?.counties?.[id];
    const m = v && localResult(v);
    const hint = m ? (m.party ? partyName[m.party]+' · '+points(m.margin) : 'Tied') : 'County results unavailable';
    return mapPath(id,name,path,m?.party,m?.margin,hint,Boolean(m),m?.total);
  }).join('');
  electionMap.render({cycle:year,states,labels,next:state,cities,format:'county',selected:area,local:detail,
    national:()=>Object.entries(states).map(([id,[,name,path]]) => {
      const race = races[id];
      const winner = race && winningCandidate(race);
      const margin = race && statewideMargin(race);
      const hint = winner ? winner[0]+(margin == null ? '' : ' · '+points(margin)) : 'No race listed';
      return mapPath(id,name,path,winner?.[1],margin || 0,hint,id !== '11');
    }).join(''),
  });
}

function renderTable() {
  const term = query.value.trim().toLowerCase();
  const local = Boolean(state);
  const records = local
    ? Object.entries(currentRace()?.counties || {}).map(([id,votes]) => [id,place(id),votes])
    : Object.entries(races).map(([id,race]) => [id,stateName(id),race]);
  const rows = records.filter(([,name,v]) => name.toLowerCase().includes(term) || (!local && winningCandidate(v)[0].toLowerCase().includes(term))).sort((a,b) => a[1].localeCompare(b[1]));
  el('list-title').textContent = local ? 'County & local results' : 'State races';
  el('list-note').textContent = local ? 'Select a reporting area to see party totals.' : 'Select a state to see the full candidate breakdown.';
  query.placeholder = local ? 'Search counties' : 'Search states or winners';
  const headings = local ? ['Reporting area','Party lead','Republican','Democratic','Other','Total votes','Margin'] : ['State','Winner','Party','Total votes','Margin'];
  el('thead').innerHTML = '<tr>'+headings.map((label,i) => `<th scope="col"${local && i > 1 && i < headings.length-1 ? ' class="table-extra"' : ''}>${label}</th>`).join('')+'</tr>';
  el('tbody').innerHTML = rows.length ? rows.map(([id,name,v]) => {
    const button = `<td><button class="rowbtn" data-row="${id}"${local ? ` aria-pressed="${id===area}"` : ''}>${esc(name)}</button></td>`;
    if (local) {
      const {party,margin,total} = localResult(v);
      return `<tr class="${id===area ? 'selected' : ''}">${button}<td>${party === 'O' ? 'Other combined' : partyName[party] || 'Tie'}</td>${[...v,total].map(n => `<td class="table-extra">${fmt(n)}</td>`).join('')}<td>${points(margin)}</td></tr>`;
    }
    const winner = winningCandidate(v);
    const margin = statewideMargin(v);
    return `<tr>${button}<td>${esc(winner[0])}</td><td>${esc(winner[2] || partyName[winner[1]] || 'Other')}</td><td>${fmt(v.total)}</td><td>${margin == null ? '—' : points(margin)}</td></tr>`;
  }).join('') : `<tr><td colspan="${headings.length}">${records.length ? 'No results match your search.' : 'No county results are available in this view.'}</td></tr>`;
  el('count').textContent = fmt(rows.length)+' '+(local ? 'reporting areas' : 'races');
}

async function render() {
  const token = ++request;
  const years = Object.keys(archive).filter(y => state ? archive[y].includes(state) : archive[y].length).map(Number).sort((a,b) => b-a);
  // Keep the chosen year where possible; ties favor the more recent race.
  if (!years.includes(year)) year = years.reduce((closest,y) => Math.abs(y-year) < Math.abs(closest-year) ? y : closest,years[0]);
  yearPicker.replaceChildren(...years.map(y => new Option(y,y)));
  map.inert = true;
  el('tbody').inert = true;
  if (!map.viewBox.baseVal.width) el('loading').textContent = 'Loading governor results…';
  yearPicker.value = year;
  statePicker.value = state;
  try {
    const [current,geo] = await Promise.all([data('governor/'+year),state ? data('governor/geo-'+state) : null]);
    if (token !== request) return;
    races = current;
    counties = geo;
    if (!currentRace()?.counties?.[area]) area = '';
    updateUrl();
    renderTrail();
    renderResult();
    renderMap();
    marginPicks();
    renderTable();
    map.inert = false;
    el('tbody').inert = false;
    el('loading').textContent = '';
  } catch (error) {
    if (token === request) el('loading').textContent = 'Results could not load. Try refreshing the page.';
    console.error(error);
  }
}
function selectState(code) {
  electionMap.move(code);
  state = code;
  area = '';
  query.value = '';
  render();
}
function selectArea(id) {
  if (!currentRace()?.counties?.[id]) return;
  area = area === id ? '' : id;
  updateUrl();
  renderTrail();
  renderResult();
  renderTable();
  electionMap.focus(area);
}
function selectYear(value) {
  year = Number(value);
  render();
}
function activate(event) {
  const target = event.target.closest('[data-id]')?.dataset;
  if (!target) return;
  if (target.level==='state') selectState(target.id);
  else selectArea(target.id);
}

async function init() {
  try {
    [states,labels,archive,cities] = await Promise.all([data('states'),data('state-labels'),data('governor/index'),loadCities()]);
    year = Object.hasOwn(archive,params.get('year')) ? Number(params.get('year')) : 2024;
    state = params.get('state');
    if (!Object.hasOwn(states,state) || state === '11') state = '';
    area = params.get('area') || '';
    Object.entries(states).filter(([id]) => id !== '11').sort((a,b) => a[1][1].localeCompare(b[1][1])).forEach(([id,[,name]]) => statePicker.add(new Option(name,id)));
    yearPicker.addEventListener('change',() => selectYear(yearPicker.value));
    statePicker.addEventListener('change',() => selectState(statePicker.value));
    el('back').addEventListener('click',() => {if (!map.inert) area ? selectArea(area) : selectState('');});
    el('crumb').addEventListener('click',event => {
      if (!map.inert && area && event.target.closest('[data-statewide]')) selectArea(area);
    });
    el('result').addEventListener('click',event => {if (event.target.dataset.year) selectYear(event.target.dataset.year);});
    query.addEventListener('input',() => {if (!map.inert) renderTable();});
    el('tbody').addEventListener('click',event => {
      const id = event.target.closest('tr')?.querySelector('[data-row]')?.dataset.row;
      if (id && !map.inert && !getSelection()?.toString()) state ? selectArea(id) : selectState(id);
    });
    map.addEventListener('click',activate);
    map.addEventListener('keydown',event => {
      if (['Enter',' '].includes(event.key) && event.target.matches('[data-id]')) {event.preventDefault(); activate(event);}
    });
    render();
  } catch (error) {
    el('loading').textContent = 'Governor archive could not load. Try refreshing the page.';
    console.error(error);
  }
}
init();

// Keep map drill-down and quick picks on the same selection path.
let widest = false;
function marginPicks(){
  const band=el('st-margins');
  const rows=Object.entries(races).map(([id,race])=>({id,race,gap:statewideMargin(race)}))
    .filter(r=>Number.isFinite(r.gap)&&r.race.candidates.filter(c=>c[3]>0).length>=2)
    .sort((a,b)=>widest?b.gap-a.gap:a.gap-b.gap).slice(0,3);
  band.hidden=!rows.length;
  if(!rows.length)return;
  band.innerHTML=`<div class="st-caption"><strong>${year} · Statewide margins</strong>
    <div class="st-switch"><button aria-pressed="${!widest}">Closest</button><button aria-pressed="${widest}">Widest</button></div></div>
    ${rows.map(({id,race,gap})=>{
      const [name,party]=winningCandidate(race);
      return `<button class="st-pick" aria-pressed="${state===id}" data-pick="${id}">
        <span>${esc(stateName(id))}</span><b>${points(gap)}</b>
        <small>${esc(name)} · ${esc(party)}</small></button>`;
    }).join('')}`;
  band.querySelectorAll('.st-switch button').forEach((b,i)=>b.onclick=()=>{
    widest=Boolean(i);marginPicks();band.querySelectorAll('.st-switch button')[i].focus({preventScroll:true});
  });
  for(const b of band.querySelectorAll('[data-pick]')) b.onclick=()=>{
    if(map.inert)return;
    selectState(b.dataset.pick);
    el('map-title').focus({preventScroll:true});
    el('map-frame').scrollIntoView({block:'nearest'});
  };
}
