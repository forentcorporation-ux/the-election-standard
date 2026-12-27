import {mountNationalAnalysis} from './national-analysis.js?v=20261214';
import {mountStateInsights} from './state-insights.js?v=local-insights1';
import {syncElectionUrl,getYearPicker} from './election-routing.js?v=cleanup1';
import {presidentialCandidates,presidentialOutcome,presidentialRows} from './presidential-history.js';
import {resultHeading,attachMapResults,voteRows,voteShare} from './election-results.js';
import {createElectionMap,loadCities,marginFill} from './map-view.js?v=20261122';
import {syncExplorerLink,explorerUrl} from './explorer-nav.js?v=archive26';
import {democraticMargin,matchReportingAreas,swingLabel} from './election-swing.js?v=accuracy-20261213';

export async function mountPresidential(root,{url,signal}) {
  const el = id => root.querySelector('#'+id);
  const map = el('map');
  const query = el('query');
  attachMapResults(el('result-panel'),{signal,legend:el('presidential-map-legend')});
  const statePicker = el('state');
  const candidates = presidentialCandidates;
  const years = Object.keys(candidates).map(Number);
  const yearPicker = getYearPicker(root,years);
  // Federal opens on the presidential map. Offer the newer midterm cycle
  // here without mixing it into presidential data or swing calculations.
  yearPicker.prepend(new Option('2026 · House','house-2026'),new Option('2026 · Senate','senate-2026'));
  const surname = index => candidates[year][index].split(' ').at(-1);
  const num = new Intl.NumberFormat('en-US');
  const fmt = n => num.format(n);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const loadCache = new Map();
  function data(key) {
    if (!loadCache.has(key)) loadCache.set(key, fetch('./data/' + key + '.json').then(r => {
      if (!r.ok) throw new Error('Unable to load ' + key);
      return r.json();
    }).catch(e => { loadCache.delete(key); throw e; }));
    return loadCache.get(key);
  }
  const params = url.searchParams;
  let year = Object.hasOwn(candidates,params.get('year')) ? Number(params.get('year')) : 2024;
  const previousYear = () => year > 1928 ? year - 4 : null;
  let swingFrom = Number(params.get('from'));
  if (params.get('mode')!=='swing' || !years.includes(swingFrom) || swingFrom>=year) swingFrom = null;
  let lastSwingFrom = swingFrom;
  const swingYears = () => [lastSwingFrom ?? previousYear() ?? years[0],Math.max(year,years[1])];
  let state = params.get('state') || '';
  let county = params.get('area') || '';
  let sort = 'name';
  let order = 1;
  let version = 0;
  const [from,to] = swingYears();
  const electionMap = createElectionMap(map,{signal,voteVolume:true,swing:{
    years,from,to,active:swingFrom!==null,
    onChange(start,end) {
      swingFrom = start;
      if (start!==null) lastSwingFrom = start;
      year = end;
      render();
    },
  }});
  let states, stateLabels, statewide, local, previousStatewide, previousLocal, stateCandidates = {};
  let comparableAreas = new Map();
  const zone = () => state === '02' ? 'House districts' : state === '09' && year === 2024 ? 'Planning regions' : state === '11' ? (year === 2024 ? 'Wards' : 'District-wide results') : 'Counties & equivalents';
  const share = (n,t) => t ? n/t*100 : 0;
  const margin = ([r,d,t]) => share(r-d,t);
  const extras = (id,localArea=false) => (localArea ? local?.candidates?.[id] : stateCandidates[id]) || [];
  const outcome = (v,id,localArea=false) => presidentialOutcome(year,v,extras(id,localArea),localArea ? state : id);
  const winner = (v,id,localArea=false) => outcome(v,id,localArea).name;
  const party = (v,id,localArea=false) => outcome(v,id,localArea).party;
  const winMargin = (v,id,localArea=false) => outcome(v,id,localArea).margin;
  const winLabel = (v,id,localArea=false) => {const o=outcome(v,id,localArea);return !v?.[2] ? 'No election' : o.party ? o.name+' +'+o.margin.toFixed(2)+' pp' : 'Tie';};
  const sum = list => list.reduce((a,b) => a.map((n,i) => n+b[i]), [0,0,0]);
  const marginText = n => n === 0 ? '0.00 pp' : (n > 0 ? 'R +' : 'D +') + Math.abs(n).toFixed(2) + ' pp';
  const fill = (v,id,localArea) => v ? marginFill(party(v,id,localArea),winMargin(v,id,localArea)) : marginFill('');
  let connected = false;
  function updateUrl() {
    if (!connected) return;
    const p = new URLSearchParams();
    if (year !== 2024) p.set('year', year);
    if (swingFrom) {
      p.set('mode','swing');
      p.set('from',swingFrom);
    }
    if (state) p.set('state', state);
    if (county) p.set('area', county);
    syncElectionUrl('president',new URL('/president.html?'+p+location.hash,location.origin));
    const code = states[state]?.[0];
    syncExplorerLink('legislature', code === 'DC' ? '' : code, year);
    syncExplorerLink('compare',state,year);
    syncExplorerLink('overview',state,year);
    syncExplorerLink('governor', code === 'DC' ? '' : state, year);
    syncExplorerLink('house', code === 'DC' ? '' : state, year);
    syncExplorerLink('senate', code === 'DC' ? '' : state, year);
    if (county && code !== 'DC') {
      const link = root.querySelector('.federal-office-switcher [data-explorer=senate]');
      const target = new URL(link.href);
      target.searchParams.set('area',county);
      link.href = target;
    }
  }
  async function openState(code, options = {}) {
    if (code && statewide && !statewide[code]) return;
    electionMap.move(code);
    state = code;
    county = options.area || '';
    if (!options.keepSearch) query.value = '';
    sort = 'name';
    order = 1;
    await render();
  }
  function updateMapControls() {
    el('back').hidden = !state;
  }
  function focusArea() {
    updateMapControls();
    electionMap.focus(county);
  }
  function openCounty(id) {
    county = county === id ? '' : id;
    updateUrl();
    renderCrumb();
    renderResult();
    renderTable();
    focusArea();
  }
  async function goBack() {
    if (!state || map.inert) return;
    if (county) {
      openCounty(county);
      return;
    }
    await openState('');
    el('map-title').focus({preventScroll:true});
  }
  function renderCrumb() {
    const row = local?.rows.find(r => r[0] === county);
    el('back').hidden = !state;
    el('back-label').textContent = row ? 'State view' : 'U.S. view';
    el('crumb').innerHTML = state
      ? (row ? '<button class="crumb-btn" data-level="state">' + esc(states[state][1]) + '</button><span class="slash">/</span>' + esc(row[1]) : '<span>' + esc(states[state][1]) + '</span>')
      : '<span>United States</span>';
  }
  const stateInsights=mountStateInsights(root,{signal,onCounty:id=>{if(county!==id)openCounty(id);}});
  const nationalAnalysis=mountNationalAnalysis(root,{signal,onSelect:code=>openState(code)});
  function renderResult() {
    nationalAnalysis.update('presidential',year,state);
    stateInsights.update('presidential',year,state,'',county);
    const area = local?.rows.find(r => r[0] === county);
    const totals = area ? area.slice(2) : state ? statewide[state] || [0,0,0] : sum(Object.values(statewide));
    const comparable = area
      ? (swingFrom ? comparableAreas.get(county) : ['02','09','11'].includes(state) ? null
        : matchReportingAreas(previousLocal,local).get(county))
      : previousStatewide ? (state ? previousStatewide[state] : sum(Object.values(previousStatewide))) : null;
    const [r,d,t] = totals;
    const first = presidentialRows(year,totals,area ? extras(county,true) : extras(state),state);
    const result = outcome(totals,area ? county : state,Boolean(area));
    const shift = comparable?.[2] && t ? margin(totals) - margin(comparable) : null;
    const place = area?.[1] || (state ? states[state][1] : 'United States');
    const headline = !t ? 'No presidential election in this jurisdiction this year' : result.party
      ? result.name + (area&&local?.voteBasis==='two-party-only'?' led the recorded two-party vote by ':' won by ') + result.margin.toFixed(1) + ' points' : 'The leading candidates tied';
    const shiftLabel = swingFrom ? swingLabel(-shift) : shift === 0 ? 'No change' : shift > 0 ? 'Toward Republicans' : 'Toward Democrats';
    const flat = swingFrom ? Math.abs(shift)<.05 : shift===0;
    const shiftClass = flat ? '' : shift > 0 ? 'rep-text' : 'dem-text';
    const shiftPath = flat ? 'M4 10h12'
      : swingFrom ? (shift>0 ? 'M4 10h12m-5-5 5 5-5 5' : 'M16 10H4m5-5-5 5 5 5')
      : shift>0 ? 'M4 15 15 4M8 4h7v7' : 'M16 5 5 16M5 9v7h7';
    el('result').innerHTML = `<div class="result-content returns-enter">
      ${resultHeading(place,year+' Presidential election',headline)}
      ${voteRows(first.map(row => ({...row,share:voteShare(row.votes,t)})))}
      ${area&&local?.voteBasisNote?`<p class="returns-summary">${esc(local.voteBasisNote)}</p>`:''}
      ${shift === null ? (swingFrom ? '<p class="returns-summary">Comparable returns are unavailable for this selection.</p>' : '') : `<div class="result-shift"><span class="shift-icon ${shiftClass}" aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${shiftPath}"/></svg></span><div><span>${swingFrom ? swingFrom+' → '+year+' D–R margin shift' : 'D–R margin shift since '+previousYear()}</span><b class="${shiftClass}">${shiftLabel}${swingFrom || shift === 0 ? '' : ' · ' + Math.abs(shift).toFixed(2) + ' pp'}</b></div><small>${marginText(margin(comparable))} → ${marginText(margin(totals))}</small></div>`}
      <div class="stats"><div class="stat"><span>${area&&local?.voteBasis==='two-party-only'?'Recorded two-party votes':'Total presidential votes'}</span><b>${fmt(t)}</b></div><div class="stat"><span>Winning vote gap</span><b>${fmt(result.gap)}</b></div></div>
      </div>`;

  }
  let cities;
  function renderMap() {
    el('map-kicker').textContent = state ? 'LOCAL MAP' : 'NATIONAL MAP';
    el('map-title').textContent = swingFrom ? (state ? states[state][1] : 'United States')+' swing'
      : state ? states[state][1] + ' results' : 'How each state voted';
    el('map-tag').textContent = state ? (state === '02' ? 'HOUSE DISTRICTS' : state === '11' ? 'DISTRICT OF COLUMBIA' : state === '09' && year === 2024 ? 'PLANNING REGIONS' : 'COUNTY RESULTS') : 'POPULAR VOTE';
    map.setAttribute('aria-label',state ? states[state][1] + ' and surrounding states, interactive results map' : 'United States interactive results map');
    function shape([id,name,path,v],localArea) {
      const prior = swingFrom && (localArea ? comparableAreas.get(id) : previousStatewide[id]);
      const change = prior?.[2] && v?.[2] ? democraticMargin(v)-democraticMargin(prior) : null;
      const title = name ? name + ' · ' + (swingFrom ? change===null ? 'Comparable returns unavailable' : swingLabel(change)
        : winLabel(v,id,localArea)) : id === 'outline' ? 'District results are listed in the table' : 'No local returns mapped to this boundary';
      const attrs = name ? `data-name="${esc(name)}" data-id="${id}" role="button" tabindex="${localArea || !v?.[2] ? '-1' : '0'}"${!v?.[2] ? ' aria-disabled="true"' : ''} aria-label="${esc(title)}"${localArea ? ` data-votes="${v[2]}" aria-pressed="${id === county}"` : ''}${localArea && change!==null ? ` data-swing="${change}"` : ''}` : '';
      const color = swingFrom ? (change===null || Math.abs(change)<.05 ? marginFill('') : marginFill(change>0 ? 'dem' : 'rep',Math.abs(change)*2)) : fill(v,id,localArea);
      return `<path class="geo ${id === county ? 'active' : ''}" ${attrs} fill="${color}" d="${path}">${name ? '' : `<title>${esc(title)}</title>`}</path>`;
    }
    const rowMap = new Map(local?.rows.map(row => [row[0],row]) || []);
    const detail = state ? Object.entries(local.paths).map(([id,path]) =>
      shape([id,rowMap.get(id)?.[1],path,rowMap.get(id)?.slice(2)],true)).join('') : '';
    electionMap.render({cycle:year+'-'+swingFrom,states,labels:stateLabels,next:state,cities,format:year>=2020 ? year : 'historic',selected:county,local:detail,
      national:()=>Object.entries(states).map(([id,[,name,path]])=>shape([id,name,path,statewide[id]],false)).join(''),
    });
    const note = el('map-swing-note');
    note.hidden = !swingFrom;
    if (swingFrom) {
      const mapped = state ? Object.keys(local.paths).filter(id=>comparableAreas.has(id)).length : 0;
      note.textContent = !state ? 'Blue = toward Democrats · Red = toward Republicans · Select a state for county arrows'
        : mapped ? `${mapped} comparable reporting areas · Dot = no measurable swing · Empty = no comparable returns`
        : 'No comparable local results for these years. Statewide swing is shown in the results.';
    }
    updateMapControls();
  }
  function renderTable() {
    const list = state ? local.rows : Object.entries(states).filter(([id])=>statewide[id]).map(([id,[abbr,name]]) => [id,name,...statewide[id],abbr]);
    const term = query.value.trim().toLowerCase();
    const rows = list.filter(row => row[1].toLowerCase().includes(term) || row[5]?.toLowerCase() === term);
    const cols = [['name',state ? 'Reporting area' : 'State'],['winner','Winner'],['r',surname(0)+' votes',true],['d',surname(1)+' votes',true],['other','Other votes',true],['total','Total votes',true],['margin','Margin']];
    const val = row => ({name:row[1],winner:winner(row.slice(2,5),row[0],Boolean(state)),r:row[2],d:row[3],other:row[4]-row[2]-row[3],total:row[4],margin:winMargin(row.slice(2,5),row[0],Boolean(state))})[sort];
    rows.sort((a,b) => order*(typeof val(a) === 'number' ? val(a)-val(b) : val(a).localeCompare(val(b))) || a[1].localeCompare(b[1]));
    el('thead').innerHTML = '<tr>' + cols.map(([key,label,detail]) => `<th scope="col"${state && detail ? ' class="table-extra"' : ''}${sort === key ? ` aria-sort="${order === 1 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${key}">${label}${sort === key ? order === 1 ? ' ↑' : ' ↓' : ''}</button></th>`).join('') + '</tr>';
    el('tbody').innerHTML = rows.length ? rows.map(([id,name,r,d,t]) => {
      const v = [r,d,t];
      return `<tr class="${id === county ? 'selected' : ''}"><td><button class="rowbtn" data-row="${id}"${state ? ` aria-pressed="${id === county}"` : ''}>${esc(name)}</button></td><td class="${party(v,id,Boolean(state))}-text"><b>${esc(winner(v,id,Boolean(state)))}</b></td>${[r,d,t-r-d,t].map(votes => `<td${state ? ' class="table-extra"' : ''}>${fmt(votes)}</td>`).join('')}<td>${esc(winLabel(v,id,Boolean(state)))}</td></tr>`;
    }).join('') : '<tr><td colspan="7">No results match your search.</td></tr>';
    el('count').textContent = `${fmt(rows.length)} of ${fmt(list.length)} ${state ? 'reporting areas' : year<1964 ? 'states' : 'states and D.C.'}`;
  }
  async function render() {
    const request = ++version;
    if (!map.viewBox.baseVal.width) el('loading').textContent = 'Loading election results…';
    map.inert = true;
    el('tbody').inert = true;
    try {
      const oldYear = swingFrom ?? previousYear();
      const [s, labels, votes, old, cityList, names] = await Promise.all([data('states'),data('state-labels'),data(year+'-state'),oldYear ? data(oldYear+'-state') : null,loadCities(),year<2004 ? data(year+'-candidates') : {}]);
      if (request !== version) return;
      states = s;
      cities = cityList;
      stateLabels = labels;
      statewide = votes;
      stateCandidates = names;
      previousStatewide = old;
      if (!Object.hasOwn(states,state)) state = '';
      const compareLocal = state && oldYear && (swingFrom ? state!=='02' : !['02','09','11'].includes(state));
      const [current,prior] = await Promise.all([state ? data(year+'-'+state) : null, compareLocal ? data(oldYear+'-'+state) : null]);
      if (request !== version) return;
      local = current;
      previousLocal = prior;
      comparableAreas = swingFrom ? matchReportingAreas(prior,current) : new Map();
      if (county && !local?.rows.some(r => r[0] === county)) {
        county = '';
      }
      if (statePicker.options.length === 1) {
        for (const [id,[,name]] of Object.entries(states).sort((a,b) => a[1][1].localeCompare(b[1][1]))) statePicker.add(new Option(name,id));
      }
      for (const option of statePicker.options) {
        option.hidden = Boolean(option.value && !statewide[option.value]);
        option.disabled = option.hidden;
      }
      statePicker.value = state;
      yearPicker.value = year;
      electionMap.setSwingYears(...swingYears());
      query.placeholder = state ? 'Search reporting areas' : 'Search states';
      query.setAttribute('aria-label',query.placeholder);
      el('list-title').textContent = state ? zone() : 'State results';
      const notes = state === '02' && year < 2020 ? 'Alaska’s historical House district results are listed below the map.'
        : state === '02' ? 'Alaska reports by state House district. Local coverage and totals differ from the official statewide results.'
        : state === '11' && year < 2024 ? 'The local archive provides a single D.C. total for this year.'
        : state ? 'Select a reporting area to see its vote breakdown. Local returns can differ from official statewide totals.'
        : 'Select a state to explore its local results. Sort any column by selecting its heading.';
      const coverage = local?.coverage;
      const historyNote = coverage ? (!coverage.eligible ? 'This jurisdiction did not vote in this presidential election.' : !coverage.available ? 'County returns are unavailable for this state and year. Statewide totals are shown; the map remains neutral.' : `${coverage.mapped} of ${coverage.available} archived reporting areas mapped · ${coverage.unmapped} table-only · ${coverage.excluded} inconsistent records omitted${coverage.calculatedTotals ? ' · '+coverage.calculatedTotals+' totals summed from listed candidates' : ''}. Modern outlines are used; county coverage is incomplete.`) : '';
      el('list-note').textContent = historyNote || notes;
      el('archive-coverage').textContent = year<2004 ? (state ? (!coverage.eligible ? 'No election in this jurisdiction' : !coverage.available ? 'County archive unavailable · Statewide totals available' : `${year} archive · ${coverage.mapped} mapped areas · Modern boundaries`) : `${Object.keys(statewide).length} statewide totals · Partial county archive · Modern boundaries`) : 'Statewide totals + local reporting areas · Select a state to explore';
      updateUrl();
      renderCrumb();
      renderResult();
      renderMap();
      renderTable();
      map.inert = false;
      el('tbody').inert = false;
      el('loading').textContent = '';
      return true;
    } catch (e) {
      if (request === version) el('loading').textContent = 'Results could not load. Try refreshing the page.';
      console.error(e);
    }
  }
  yearPicker.addEventListener('change',() => {
    if (['house-2026','senate-2026'].includes(yearPicker.value)) {
      const office = yearPicker.value.split('-')[0];
      const target = explorerUrl(office,state==='11' ? '' : state,2026);
      yearPicker.value = year;
      // A state may have no Senate contest this cycle. Show the national
      // results in that case rather than silently opening another year.
      location.assign(target.pathname.startsWith('/'+office+'/2026') ? target : '/'+office+'/2026');
      return;
    }
    const targetYear = Number(yearPicker.value);
    if (targetYear === year) return;
    year = targetYear;
    lastSwingFrom = null;
    county = '';
    if ((year<1960 && ['02','15'].includes(state)) || (year<1964 && state==='11')) state='';
    if (swingFrom!==null && swingFrom>=year) swingFrom=previousYear();
    render();
  });
  statePicker.addEventListener('change',() => openState(statePicker.value));
  el('back').addEventListener('click',goBack);
  document.addEventListener('keydown',e => {
    if (!connected || e.key !== 'Escape' || e.target.matches('input,select')) return;
    if (county && !map.inert) openCounty(county);
  },{signal});
  el('crumb').addEventListener('click',e => {
    const level = e.target.dataset.level;
    if (level === 'state' && county && !map.inert) openCounty(county);
  });
  query.addEventListener('input',() => { if (!map.inert && states) renderTable(); });
  el('thead').addEventListener('click',e => {
    const key = e.target.dataset.sort;
    if (!key || map.inert) return;
    order = sort === key ? -order : ['name','winner'].includes(key) ? 1 : -1;
    sort = key;
    renderTable();
    el('thead').querySelector(`[data-sort="${key}"]`).focus();
  });
  el('tbody').addEventListener('click',e => {
    const id = e.target.closest('tr')?.querySelector('[data-row]')?.dataset.row;
    if (!id || map.inert || getSelection()?.toString()) return;
    if (state) {
      openCounty(id);
      el('tbody').querySelector(`[data-row="${id}"]`).focus({preventScroll:true});
    } else {
      openState(id);
    }
  });
  function activateShape(e) {
    const target = e.target.closest('[data-id]')?.dataset;
    if (!target) return;
    if (target.level==='state') openState(target.id);
    else openCounty(target.id);
  }
  map.addEventListener('click',activateShape);
  map.addEventListener('keydown',e => {
    if (['Enter',' '].includes(e.key) && e.target.closest('[data-id]')) {
      e.preventDefault();
      activateShape(e);
    }
  });
  if (!await render()) return;
  return {sync() {
    connected = true;
    updateUrl();
  }};
}
