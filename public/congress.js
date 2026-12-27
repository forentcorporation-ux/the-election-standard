import {profileName,profileUrl} from './candidate-profile-links.js';
import {mountNationalAnalysis} from './national-analysis.js?v=20261214';
import {mountStateInsights} from './state-insights.js?v=local-insights1';
import {percentageTotal,ballotNote} from './election-math.js';
import {isDecidedSenateRace,senateRaceName,congressionalMargin} from './senate-history.js?v=accuracy-20261213';
import {syncElectionUrl,getYearPicker} from './election-routing.js?v=cleanup1';
import {createEqualSeats} from './equal-seats.js?v=compact220261129';
import {candidateKey,candidateColor,shadeCandidate,countyCandidates} from './candidate-colors.js?v=countyhistory-20261209';
import {resultHeading,attachMapResults,voteRows,voteShare} from './election-results.js?v=candidate-profiles1';
import {createElectionMap,loadCities,marginFill} from './map-view.js?v=district26';
import {syncExplorerLink} from './explorer-nav.js?v=cleanup1';

export async function mountCongress(root,office,{url,signal}) {
  const el = id => root.querySelector('#'+id);
  attachMapResults(el('result-panel'),{signal});
  const house = office === 'house';
  const title = house ? 'U.S. House' : 'U.S. Senate';
  const map = el('map');
  const tiles = el('district-tiles');
  const electionMap = createElectionMap(map,{signal,zoomLocal:true,voteVolume:!house});
  const yearPicker = getYearPicker(root);
  const statePicker = el('state');
  const query = el('query');
  const formatter = new Intl.NumberFormat('en-US');
  const fmt = n => formatter.format(n);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pct = (n,total) => total ? n/total*100 : 0;
  const points = n => n==null ? 'Margin unavailable' : n.toFixed(2)+' pp';
  const sum = values => values.reduce((a,b) => a+b,0);
  const parties = {D:['Democratic','dem'],R:['Republican','rep'],O:['Other','other']};
  const params = url.searchParams;
  const cache = new Map();
  let states,labels,index,year,state,raceId,county,races,geo,stateCounties,countyNames;
  let view = house && params.get("view") === "counties" ? "counties" : "districts";
  const countyView = () => !house || view === "counties";
  let version = 0;
  let busy = true;
  let seatView=params.get('layout')==='equal' ? 'equal' : 'geographic';
  const equalMap=house ? el('house-equal-seats') : null;
  const equalSeats=house ? createEqualSeats(equalMap,(id,code)=>{if(busy)return;const stateId=Object.keys(states).find(key=>states[key][0]===code);if(stateId===state)selectRace(id);else selectState(stateId,id);},{signal}) : null;
  function drawEqualSeats(){
    const items=Object.entries(races).flatMap(([code,rows])=>rows.filter(r=>!r.special).map(r=>({id:r.id,state:states[code][0],label:r.district==='0' ? 'AL' : String(r.district).padStart(2,'0'),title:states[code][0]+' · '+raceName(r)+' · '+winner(r)[0],fill:marginFill(partyColor(winner(r)[1]),margin(r)||0)})));
    equalSeats.draw(items,state ? states[state][0] : '',raceId);
  }

  function data(path) {
    if (!cache.has(path)) cache.set(path,fetch('./data/'+path+'.json').then(response => {
      if (!response.ok) throw new Error('Unable to load '+path);
      return response.json();
    }).catch(error => {cache.delete(path); throw error;}));
    return cache.get(path);
  }
  const currentRaces = () => races[state] || [];
  const selectedRace = () => currentRaces().find(race => race.id === raceId);
  const partyColor = party => parties[party]?.[1] || '';
  const cssParty = party => party === 'O' ? 'congress-other' : partyColor(party);
  const winner = race => race.candidates[0];
  const stateName = code => states[code][1];
  const countyName = id => id==='AKD99' ? 'Federal overseas ballots (unassigned)' : id==='AK-UNASSIGNED' ? 'Write-ins not allocated to districts' : geo?.[id]?.[0] || countyNames?.[id] || id;
  const candidateRace = () => selectedRace() || (house && currentRaces().filter(r=>!r.special).length===1 ? currentRaces().find(r=>!r.special) : null);
  const statewideOnly = () => !house && Boolean(state) && !Object.keys(localVotes()).length;
  const localVotes = () => selectedRace()?.counties || (house && !raceId ? stateCounties?.[state] : null) || {};
  const primaryRace = items => items.find(r => !r.special && r.round !== 'First round') || items.find(r => !r.special) || items[0];
  const firstRound = race => race.round === 'First round';
  const margin = congressionalMargin;
  function raceContext(race){
    return (race.notes||[]).map(note=>`<p class="archive-note">${esc(note)}</p>`).join('')+(race.source?`<p class="archive-source">${esc(race.coverage||'')} <a href="${esc(race.source)}">Statewide data source</a>${race.statusSource?` · <a href="${esc(race.statusSource)}">Historical context</a>`:''}</p>`:'');
  }
  function partyTotals(items) {
    const totals = {D:0,R:0,O:0};
    for (const r of items) totals[winner(r)[1]]++;
    return totals;
  }
  function countedRaces(items) {
    return items.filter(r => house ? !r.special : isDecidedSenateRace(r));
  }
  function delegation(items) {
    const totals = partyTotals(countedRaces(items));
    const ordered = Object.entries(totals).sort((a,b) => b[1]-a[1]);
    return {totals,party:ordered[0][1] === ordered[1][1] ? '' : ordered[0][0],margin:pct(ordered[0][1]-ordered[1][1],sum(Object.values(totals)))};
  }
  function localSummary(votes) {
    const [r,d,o] = votes;
    const ordered = [['R',r],['D',d],['O',o]].sort((a,b) => b[1]-a[1]);
    const total = r+d+o;
    return {ordered,total,party:ordered[0][1] === ordered[1][1] ? '' : ordered[0][0],margin:pct(ordered[0][1]-ordered[1][1],total)};
  }
  function countySummary(id) {
    const contest = candidateRace();
    const race = contest?.counties?.[id]?.some(votes=>votes>0) ? contest : null;
    const items = countyCandidates(race || {counties:{[id]:localVotes()[id]},candidates:[]},id);
    const total = sum(items.map(c=>c.votes));
    const first=items[0],second=items[1];
    const tied=Boolean(second && first.votes===second.votes);
    const gap=total && second ? pct(first.votes-second.votes,total) : null;
    return {items,total,tied,leader:first?.name || 'No returns',party:tied ? '' : first?.party,margin:gap,color:first && candidateColor(race,first.name,first.party)};
  }
  function raceName(race) {
    if (!house) return senateRaceName(race);
    const type = house ? race.district === '0' ? 'At-large district' : 'District '+race.district : race.special ? 'Special election' : 'Regular election';
    return [type,house && race.special ? 'Special election' : '',race.round].filter(Boolean).join(' · ');
  }
  let connected = false;
  function updateUrl() {
    if (!connected) return;
    const url = new URL(location.href);
    url.search = '';
    if (year !== 2024) url.searchParams.set('year',year);
    if (state) url.searchParams.set('state',state);
    if (raceId) url.searchParams.set('race',raceId);
    if (county) url.searchParams.set('area',county);
    if (house && countyView()) url.searchParams.set('view','counties');
    if(house && seatView==='equal')url.searchParams.set('layout','equal');
    syncElectionUrl(office,url);
    syncExplorerLink('compare',state,year);
    syncExplorerLink('overview',state,year);
    syncExplorerLink('president',state,year);
    if (county) {
      const link = root.querySelector('.federal-office-switcher [data-explorer=president]');
      const target = new URL(link.href);
      target.searchParams.set('area',county);
      link.href = target;
    }
    for (const target of ['governor','house','senate']) {
      if (target !== office) syncExplorerLink(target,state,year);
    }
    syncExplorerLink('legislature',state ? states[state][0] : '',year);
  }
  function renderTrail() {
    const race = selectedRace();
    const local = county ? countyName(county) : house && race ? raceName(race) : '';
    el('back').hidden = !state;
    el('back-label').textContent = county || (house && race) ? 'State view' : 'U.S. view';
    el('crumb').innerHTML = local
      ? `<button type="button" class="crumb-btn" data-statewide>${esc(stateName(state))}</button><span class="slash">/</span><span>${esc(local)}</span>`
      : esc(state ? stateName(state) : 'United States');
  }
  function counts(totals) {
    return '<div class="congress-counts">'+Object.entries(totals).map(([party,count]) =>
      `<div class="stat"><span>${parties[party][0]} wins</span><b class="${cssParty(party)}-text">${count}</b></div>`).join('')+'</div>';
  }
  function resultRows(items,total,grouped = false) {
    return voteRows(items.map(item => ({...item,color:item.color || candidateColor(candidateRace(),item.name,item.party),party:partyColor(item.party),share:voteShare(item.votes,total)})),{grouped,profileLink: grouped ? null : name=>profileUrl(name,office,state)});
  }
  const stateInsights=mountStateInsights(root,{signal,onCounty:id=>{if(!busy&&county!==id)selectCounty(id);}});
  const nationalAnalysis=mountNationalAnalysis(root,{signal,onSelect:(code,id)=>{if(!busy){if(house)view='districts';selectState(code,id);}}});
  function renderResult() {
    nationalAnalysis.update(office,year,state);
    stateInsights.update(office,year,state,raceId,county);
    const items = currentRaces();
    const race = selectedRace() || (house && items.length===1 ? items[0] : null);
    const result = el('result');
    let notice=el('archive-status');
    if(!notice){
      notice=document.createElement('p');
      notice.id='archive-status';
      notice.innerHTML='<a href="/results-2026">2026 results</a> · Reported returns may be incomplete. <a href="/methodology#2026">Coverage</a>';
      result.before(notice);
    }
    notice.hidden=year!==2026;
    const location = county ? countyName(county) : state ? stateName(state) : 'United States';
    const selector = items.length > 1 && !house ? `<div class="race-picker"><label class="eyebrow" for="senate-contest">CONTEST</label><select id="senate-contest">${items.map(r => `<option value="${r.id}"${race===r ? ' selected' : ''}>${esc(raceName(r))}</option>`).join('')}</select></div>` : '';
    if (county) {
      const summary = countySummary(county);
      const {total,items} = summary;
      const headline = summary.tied ? 'Candidates are tied' : summary.margin===null ? summary.leader+' · No opposing candidate votes itemized' : summary.leader+' leads by '+points(summary.margin);
      const sourceRace = candidateRace();
      result.innerHTML = `<div class="returns-enter">${resultHeading(location,year+' '+title+' · '+(sourceRace?.countyRound || (house && race ? raceName(race) : house ? 'All regular districts' : raceName(race))),headline)}${selector}${resultRows(items,total,!sourceRace)}<p>${sourceRace ? 'Individual candidate returns'+(sourceRace.countyRound ? ' · '+esc(sourceRace.countyRound) : '')+'.' : 'Party totals combined across regular House districts; special elections excluded.'}${sourceRace?.countyNote?' '+esc(sourceRace.countyNote):''}${items.some(c=>c.grouped) ? ' Some candidates are not itemized by this source.' : ''}${house && race ? ' Only the part of this county within the selected district is counted.' : ''}</p><a href="${esc(sourceRace?.countySource || 'https://doi.org/10.5281/zenodo.22976553')}">County data source</a></div>`;
      return;
    }
    if (!state || (house && !race)) {
      const all = countedRaces(state ? items : Object.values(races).flat());
      const label = state ? stateName(state) : 'United States';
      result.innerHTML = `<div class="eyebrow">${esc(label)} · ${year}</div><h2 class="result-headline">${all.length} ${house ? 'district seats' : 'decided Senate contests'}</h2>${counts(partyTotals(all))}${!house&&Object.values(races).flat().some(r=>r.outcome==='disputed')?'<p>Disputed elections are excluded from decided-win totals. Select their state for the stored tally and historical context.</p>':''}<p>${state ? (countyView() ? 'Select a county to see votes across regular House districts, or choose a district above to narrow the results.' : 'Select a district to see its candidates and votes.') : house ? (seatView==='equal' ? 'Each tile represents one district seat. Select a tile for candidates and votes, or choose a state to zoom in.' : year===2026 ? 'Select a state, then a district to see its candidates and votes.' : 'Select a state to explore its districts. State colors show the party that won the most seats.') : 'Select a state to see its Senate candidates. Gray states have no decided contest in this view.'}</p>`;
      return;
    }
    if (!race) {
      const years = Object.keys(index.years).filter(y => index.years[y].includes(state)).sort((a,b) => b-a);
      result.innerHTML = `<div class="eyebrow">${esc(stateName(state))} · ${year}</div><h2 class="result-headline">No Senate race listed</h2><p>See this state’s results in another election year.</p><div class="congress-years">${years.map(y => `<button type="button" data-year="${y}">${y}</button>`).join('')}</div>`;
      return;
    }
    const [name,party] = winner(race);
    const gap = margin(race);
    const headline = race.reportedAt ? name+' · Reported winner' : race.outcome==='disputed' ? 'Disputed election; no final winner recorded' : race.countyRound ? name+' led the first-choice count' : firstRound(race) ? name+' led' : race.total || race.candidates.length===1 ? name+' won' : 'Winner unavailable';
    const candidates = race.candidates.map(([name,party,label,votes,isWriteIn]) => ({name:isWriteIn && /^writein/i.test(name) ? 'Write-ins' : name,party,label:label || (isWriteIn ? 'Write-in' : parties[party][0]),votes}));
    result.innerHTML = `<div class="returns-enter">${resultHeading(location,year+' · '+raceName(race),
      headline+' · '+(gap == null ? '' : points(gap)+' margin · ')+(race.total ? fmt(race.total)+' reported votes' : 'Vote totals unavailable'))}
      ${selector}${race.reportedAt&&!race.total?'':resultRows(candidates,percentageTotal(race))}<p class="archive-note">${esc(ballotNote(race))}</p>${race.rankedChoice ? `<details class="ranked-final" open><summary>Final ranked-choice result</summary>${resultRows(race.rankedChoice.candidates.map(([name,party,label,votes])=>({name,party,label,votes})),race.rankedChoice.total)}<p>Final continuing ballots: ${fmt(race.rankedChoice.total)}. Eliminated candidates and inactive ballots are excluded. Local maps above show first-choice votes.</p><a href="${esc(race.rankedChoice.source)}">Official ranked-choice tabulation</a></details>` : ''}<p>${Object.keys(race.counties||{}).length ? (house && !countyView() ? 'Switch to Counties to explore this district’s local vote.' : 'Select a reporting area to see candidate totals.') : 'County returns are unavailable for this contest.'}</p>${raceContext(race)}</div>`;
  }

  function svgPath(id,name,d,party,gap,hint,interactive,total,fill) {
    const attrs = interactive ? `role="button" tabindex="${state ? -1 : 0}" data-id="${id}" data-name="${esc(name)}" aria-label="${esc(name+' · '+hint)}"` : '';
    return `<path class="geo" ${attrs} ${total == null ? '' : `data-votes="${total}"`} fill-rule="evenodd" fill="${fill || marginFill(partyColor(party),gap)}" d="${d}"/>`;
  }
  let cities, districtAtlas;
  // This vintage supplies all seats in one projected SVG. At-large districts
  // have provider suffix 01 and archive id 0.
  function nationalDistricts() {
    return Object.entries(races).map(([code,seats])=>{
      const paths = seats.map(seat=>svgPath(seat.id,raceName(seat),districtAtlas[code][seat.id],
        winner(seat)[1],margin(seat)||0,'',false)).join('');
      return `<g data-id="${code}" data-name="${esc(stateName(code))}" role="button" tabindex="0" aria-label="${esc(stateName(code))} · ${seats.length} House ${seats.length===1?'district':'districts'}">${paths}</g>`;
    }).join('');
  }
  function renderMap() {
    const items = currentRaces();
    if(house){
      const equal=seatView==='equal';
      map.toggleAttribute('hidden',equal);equalMap.toggleAttribute('hidden',!equal);
      el('house-seat-note').hidden=!equal;
      if(equal){
        tiles.hidden=true;el('loading').textContent='';el('map-tag').textContent='ONE TILE · ONE SEAT';el('map-title').textContent=state ? stateName(state)+' House seats' : 'Every House seat, equal size';el('map-scale').textContent='Equal area · Grouped by state';el('candidate-legend').hidden=true;el('party-legend').hidden=false;drawEqualSeats();return;
      }
    }
    const tileMode = house && !countyView() && state && !geo;
    el('map-kicker').textContent = state ? 'LOCAL VIEW' : 'NATIONAL MAP';
    el('map-title').textContent = state ? stateName(state)+' '+title+' results' : house ? 'Who won the House seats' : 'Where Senate races were held';
    el('map-tag').textContent = !house && state && !Object.keys(localVotes()).length ? 'STATEWIDE RESULTS' : !state ? (house ? 'SEATS WON' : 'STATEWIDE RESULTS') : tileMode ? 'DISTRICT TILES' : countyView() ? 'COUNTY MAP' : 'DISTRICT MAP';
    el('map-scale').textContent = house && !state ? 'Darker = larger lead in seats won' : 'Lighter = closer · Darker = wider margin';
    tiles.hidden = !tileMode;
    if (tileMode) {
      tiles.innerHTML = items.filter(r => !r.special).map(r => `<button type="button" data-tile="${r.id}" aria-label="${esc(raceName(r)+' · '+winner(r)[0])}" aria-pressed="${r.id===raceId}" style="background:${marginFill(partyColor(winner(r)[1]),margin(r) || 0)}">${r.district==='0' ? 'AL' : r.district}</button>`).join('');
    }
    if (districtAtlas) {
      el('map-tag').textContent = 'DISTRICT MAP';
      el('map-scale').textContent = 'Lighter = closer · Darker = wider margin';
      if (!state) el('map-title').textContent = 'U.S. House results by district';
    }
    const national = () => districtAtlas ? nationalDistricts() : Object.entries(states).map(([id,[,name,path]]) => {
      const items = races[id] || [];
      if (house) {
        const {totals,party,margin} = delegation(items);
        return svgPath(id,name,path,party,margin,items.length ? `${totals.D} D · ${totals.R} R${totals.O ? ' · '+totals.O+' other' : ''}` : 'No race listed',id!=='11');
      }
      const selected = primaryRace(items);
      const decided = selected && isDecidedSenateRace(selected);
      return svgPath(id,name,path,decided ? winner(selected)[1] : '',decided ? margin(selected)||0 : 0,selected ? selected.outcome==='disputed' ? 'Disputed election; no final winner recorded' : winner(selected)[0]+(decided ? '' : ' led first round') : 'No race listed',id!=='11');
    }).join('');
    const districtRaces = Object.fromEntries(items.filter(r => !r.special).map(r => [r.district,r]));
    const votes = localVotes();
    const districts = countyView() && state==='02' && Object.keys(votes).some(id => id.startsWith('AKD'));
    const shapes = Object.entries(geo || {}).filter(([id]) => !countyView() || state!=='02' || id.startsWith('AKD')===districts).map(([id,value]) => {
      if (!countyView()) {
        const item = districtRaces[id];
        return svgPath(item?.id || id,id==='0' ? 'At-large district' : 'District '+id,value,item && winner(item)[1],item ? margin(item)||0 : 0,item ? winner(item)[0] : 'No race listed',Boolean(item));
      }
      const result = votes[id] && countySummary(id);
      return svgPath(id,value[0],value[1],result?.party,result?.margin || 0,result ? result.leader+' · '+points(result.margin) : 'No county returns',Boolean(result),result?.total,result?.color ? shadeCandidate(result.color,result.margin) : null);
    });
    const legend=el('candidate-legend');
    const legendRace=state && countyView() && candidateRace();
    legend.hidden=!legendRace;
    if (legendRace) legend.innerHTML=legendRace.candidates.map(([name,party])=>`<span><i style="background:${candidateColor(legendRace,name,party)}"></i>${esc(name)}</span>`).join('');
    el('party-legend').hidden=Boolean(legendRace);
    electionMap.render({cycle:year,states,labels,next:state,cities,format:countyView() ? 'county' : 'house',
      atlasView:districtAtlas ? [-24,-6,1040,635] : null,local:shapes.join(''),national,selected:countyView() ? county : raceId});
  }
  function focusLocal() {
    const selected = statewideOnly() ? raceId : countyView() ? county : raceId;
    for (const tile of tiles.querySelectorAll('button')) tile.setAttribute('aria-pressed',tile.dataset.tile===selected);
    if(house && seatView==='equal')drawEqualSeats();else electionMap.focus(selected);
    for (const button of el('tbody').querySelectorAll('[aria-pressed]')) {
      const active = button.dataset.row === selected;
      button.setAttribute('aria-pressed',active);
      button.closest('tr').classList.toggle('selected',active);
    }
  }

  function renderTable() {
    const term = query.value.trim().toLowerCase();
    const items = currentRaces();
    const mode = !state ? 'states' : statewideOnly() ? 'statewide' : countyView() ? 'counties' : 'districts';
    const contest = mode==='counties' && candidateRace();
    const countyRace = contest && Object.values(contest.counties||{}).some(votes=>votes.some(v=>v>0)) ? contest : null;
    const candidateColumns = countyRace ? countyRace.candidates.map(c=>c[0]) : [];
    const candidateKeys = candidateColumns.map(candidateKey);
    const headers = {statewide:['Contest','Leader / winner','Party','Votes cast','Margin'],states:house ? ['State','Democratic','Republican','Other','Seats'] : ['State','Contest','Leader / winner','Party','Margin'],districts:['District','Leader / winner','Party','Votes cast','Margin'],counties:countyRace ? ['County / area','Candidate lead',...candidateColumns,'Unitemized / other','Margin'] : ['County / area','Party lead','Republican','Democratic','Other','Margin']}[mode];
    const selected = statewideOnly() ? raceId : countyView() ? county : raceId;
    const button = (id,name) => `<button class="rowbtn" data-row="${id}"${state ? ` aria-pressed="${id===selected}"` : ''}>${esc(name)}</button>`;
    const extra = i => state && i > 1 && i < headers.length-1 ? ' class="table-extra"' : '';
    const row = cells => '<tr>'+cells.map((cell,i) => `<td${extra(i)}>${cell}</td>`).join('')+'</tr>';
    const match = (...values) => values.some(v => String(v).toLowerCase().includes(term));
    let rows;
    if (!state) {
      rows = Object.entries(races).sort((a,b) => stateName(a[0]).localeCompare(stateName(b[0]))).flatMap(([id,rs]) => {
        if (house) {
          const {totals} = delegation(rs);
          return match(stateName(id),states[id][0]) ? [row([button(id,stateName(id)),totals.D,totals.R,totals.O,sum(Object.values(totals))])] : [];
        }
        return rs.filter(r => match(stateName(id),states[id][0],winner(r)[0])).map(r =>
          row([button(id+':'+r.id,stateName(id)),esc(raceName(r)),profileName(winner(r)[0],office,id,esc)+(r.outcome==='disputed'?' (disputed tally)':''),esc(winner(r)[2] || parties[winner(r)[1]][0]),margin(r)==null ? '—' : points(margin(r))]));
      });
    } else if (!countyView() || statewideOnly()) {
      rows = items.filter(r => match(raceName(r),...r.candidates.map(c=>c[0]))).map(r =>
        row([button(r.id,raceName(r)),profileName(winner(r)[0],office,state,esc)+(r.outcome==='disputed'?' (disputed tally)':''),esc(winner(r)[2] || parties[winner(r)[1]][0]),r.total ? fmt(r.total) : '—',margin(r)==null ? '—' : points(margin(r))]));
    } else {
      rows = Object.entries(localVotes()).filter(([id]) => match(countyName(id))).sort((a,b) => countyName(a[0]).localeCompare(countyName(b[0]))).map(([id,v]) => {
        const local = countySummary(id);
        const columns = countyRace ? [...candidateColumns.map(name=>local.items.find(c=>candidateKey(c.name)===candidateKey(name))?.votes ?? null),sum(local.items.filter(c=>!candidateKeys.includes(candidateKey(c.name))).map(c=>c.votes))] : v;
        return row([button(id,countyName(id)),local.tied ? 'Tie' : profileName(local.leader,office,state,esc),...columns.map(vote=>vote===null?'—':fmt(vote)),points(local.margin)]);
      });
    }
    el('list-title').textContent = {statewide:'Statewide Senate contests',states:'State results',districts:'District contests',counties:'County & local results'}[mode];
    el('list-note').textContent = {statewide:'Statewide totals only. Select a contest to see its candidates; county returns are unavailable.',states:'Select a state to explore its results.',districts:'Select a district or special contest to see candidates.',counties:'Select a reporting area to see candidate totals.'}[mode];
    query.placeholder = {statewide:'Search contests or candidates',states:'Search states',districts:'Search districts or candidates',counties:'Search counties'}[mode];
    el('thead').innerHTML = '<tr>'+headers.map((label,i)=>`<th scope="col"${extra(i)}>${label}</th>`).join('')+'</tr>';
    el('tbody').innerHTML = rows.length ? rows.join('') : `<tr><td colspan="${headers.length}">${mode==='counties' && !Object.keys(localVotes()).length ? 'No county returns are available for this contest.' : 'No results match this view.'}</td></tr>`;
    for (const button of el('tbody').querySelectorAll('[aria-pressed=true]')) button.closest('tr').classList.add('selected');
    el('count').textContent = fmt(rows.length)+' '+(rows.length===1 ? 'result' : 'results');
  }
  function renderViewControls() {
    if (!house) return;
    const activeMode = seatView==='equal' ? 'equal' : view;
    for (const button of el('house-map-view').querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.dataset.houseMode===activeMode));
      button.disabled = button.dataset.houseMode==='counties' && !state;
      button.title = button.disabled ? 'Select a state to view counties' : '';
    }
    const scope = el('house-county-scope');
    scope.parentElement.hidden = !state || !countyView() || seatView==='equal';
    scope.replaceChildren(new Option('All regular districts',''),...currentRaces().map(r=>new Option(raceName(r),r.id)));
    scope.value = raceId;
  }
  function renderCoverage() {
    const note = el('county-coverage');
    note.hidden = !state || !countyView();
    if (note.hidden) return;
    const votes = localVotes();
    const districts = state==='02' && Object.keys(votes).some(id=>id.startsWith('AKD'));
    const expected = Object.keys(geo || {}).filter(id=>state!=='02' || id.startsWith('AKD')===districts).length;
    const covered = Object.keys(votes).filter(id=>geo?.[id]).length;
    const total = sum(Object.values(votes).map(sum));
    const race = selectedRace();
    const unit = districts ? 'reporting districts' : 'counties / equivalents';
    note.innerHTML = `<strong>${covered}${house && race ? '' : ' of '+expected} ${unit} with returns</strong><span>${covered ? fmt(total)+' county-reported votes' : 'County vote totals are unavailable for this contest.'}${house ? (race ? ' · Selected district only' : ' · Combined regular House races') : ''}</span>`;
    if (race && total && race.total !== total) note.innerHTML += `<span>County sum differs from the statewide/district tally by ${fmt(Math.abs(race.total-total))} votes. Source coverage and counting rounds can differ.</span>`;
    if (race?.countyNote) note.innerHTML += `<span>${esc(race.countyNote)}</span>`;
    if (house && !race && !candidateRace()) note.innerHTML += '<span>Some unopposed seats have no tabulated votes. County counts can reflect earlier ranked-choice rounds. Missing returns are gray; no votes are estimated.</span>';
    const historical = Object.keys(votes).filter(id=>!geo?.[id]).length;
    if (historical) note.innerHTML += `<span>${historical} additional reporting area${historical===1 ? '' : 's'} appear only in the table; no mapped district is assigned to them.</span>`;
    if (candidateRace()?.countyRound) note.innerHTML += `<span>${esc(candidateRace().countyRound)}. Final ranked-choice totals are shown separately.</span>`;
  }
  async function render() {
    if (house && !state) view = 'districts';
    const token = ++version;
    const years = Object.keys(index.years).filter(y=>state ? index.years[y].includes(state) : index.years[y].length).map(Number).sort((a,b)=>b-a);
    if (!years.includes(year)) year=years.reduce((closest,y)=>Math.abs(y-year)<Math.abs(closest-year) ? y : closest,years[0]);
    yearPicker.replaceChildren(...years.map(y=>new Option(y,y)));
    busy = true;
    map.inert = true;
    tiles.inert = true;
    el('tbody').inert = true;
    if (!map.viewBox.baseVal.width) el('loading').textContent = 'Loading results…';
    yearPicker.value = year;
    statePicker.value = state;
    try {
      const useAtlas = house && year===2026 && !countyView();
      const geography = useAtlas ? 'house-map-2026' : state && (!countyView() ? index.mapYears.includes(year) ? 'congress/house-map-'+year+'-'+state : null : 'governor/geo-'+state);
      const [loaded,shapes,countyTotals] = await Promise.all([data('congress/'+office+'-'+year),geography ? data(geography) : null,house && state ? data('congress/house-counties-'+year) : null]);
      if (token!==version) return;
      races = loaded;

      districtAtlas = null;
      if (useAtlas) {
        const paths = new Map(shapes.districts.map(d=>[d.id,d.d]));
        districtAtlas = {};
        for (const [code,seats] of Object.entries(races)) {
          districtAtlas[code] = {};
          for (const seat of seats) {
            const key = states[code][0]+'-'+(seat.district==='0'?'01':seat.district.padStart(2,'0'));
            districtAtlas[code][seat.id] = paths.get(key);
          }
        }
        geo = districtAtlas[state];
      } else {
        geo = house && !countyView() && state==='02' ? {'0':states['02'][2]} : shapes;
      }
      stateCounties = countyTotals;
      if (!selectedRace()) raceId = house ? '' : primaryRace(currentRaces())?.id || '';
      if (!countyView() || !localVotes()[county]) county = '';
      updateUrl();
      renderTrail();
      renderResult();
      renderMap();
      renderTable();
      renderCoverage();
      renderViewControls();
      el('loading').textContent = '';
      busy = false;
      map.inert = false;
      tiles.inert = false;
      el('tbody').inert = false;
      return true;
    } catch (error) {
      if (token===version) el('loading').textContent = 'Results could not load. Try refreshing the page.';
      console.error(error);
    }
  }
  function selectState(next,id='') {
    electionMap.move(next);
    state = next;
    raceId = id;
    county = '';
    query.value = '';
    render();
  }
  function selectYear(next) {
    year = Number(next);
    raceId = '';
    county = '';
    render();
  }
  function selectRace(id) {
    if (house && countyView()) {
      raceId = id;
      county = '';
      render();
    } else if (house) {
      raceId = raceId===id ? '' : id;
      updateUrl();
      renderTrail();
      renderResult();
      focusLocal();
    } else {
      raceId = id;
      county = '';
      render();
    }
  }
  function selectCounty(id) {
    if (!localVotes()[id]) return;
    county = county===id ? '' : id;
    updateUrl();
    renderTrail();
    renderResult();
    focusLocal();
  }
  function activateShape(event) {
    const target = event.target.closest('[data-id]')?.dataset;
    if (!target || busy) return;
    if (target.level==='state') selectState(target.id);
    else if (!countyView()) selectRace(target.id);
    else selectCounty(target.id);
  }
  async function init() {
    try {
      [states,labels,index,cities,countyNames] = await Promise.all([data('states'),data('state-labels'),data('congress/'+office+'-index'),loadCities(),data('congress/county-names')]);
      year = Object.hasOwn(index.years,params.get('year')) ? Number(params.get('year')) : 2024;
      state = params.get('state');
      if (!Object.hasOwn(states,state) || state==='11') state = '';
      raceId = params.get('race') || '';
      county = params.get('area') || '';

      Object.entries(states).filter(([id])=>id!=='11').sort((a,b)=>a[1][1].localeCompare(b[1][1])).forEach(([id,[,name]])=>statePicker.add(new Option(name,id)));
      if (house) {
        el('house-map-view').addEventListener('click',event => {
          const button = event.target.closest('[data-house-mode]');
          const next = button?.dataset.houseMode;
          const current = seatView==='equal' ? 'equal' : view;
          if (!next || button.disabled || busy || current===next) return;
          seatView = next==='equal' ? 'equal' : 'geographic';
          view = next==='counties' ? 'counties' : 'districts';
          county = '';
          render();
        },{signal});
        el('house-county-scope').addEventListener('change',event => selectRace(event.target.value));
      }
      yearPicker.addEventListener('change',()=>selectYear(yearPicker.value));
      statePicker.addEventListener('change',()=>selectState(statePicker.value));
      el('back').addEventListener('click',()=>{
        if (busy) return;
        if (county) selectCounty(county);
        else if (house && raceId) selectRace(countyView() ? '' : raceId);
        else selectState('');
      });
      el('crumb').addEventListener('click',event => {
        if (busy || !event.target.closest('[data-statewide]')) return;
        if (county) selectCounty(county);
        else if (house && raceId) selectRace(countyView() ? '' : raceId);
      });
      el('result').addEventListener('click',e=>{if (e.target.dataset.year) selectYear(e.target.dataset.year);});
      el('result').addEventListener('change',e=>{if (e.target.id==='senate-contest') selectRace(e.target.value);});
      query.addEventListener('input',()=>{if (!busy) renderTable();});
      el('tbody').addEventListener('click',e=>{
        if(e.target.closest('a')) return;
        const key = e.target.closest('tr')?.querySelector('[data-row]')?.dataset.row;
        if (!key || busy || getSelection()?.toString()) return;
        if (!state) selectState(...key.split(':'));
        else if (!countyView() || statewideOnly()) selectRace(key);
        else selectCounty(key);
      });
      tiles.addEventListener('click',e=>{if (!busy && e.target.dataset.tile) selectRace(e.target.dataset.tile);});
      map.addEventListener('click',activateShape);
      map.addEventListener('keydown',e=>{
        if (['Enter',' '].includes(e.key) && e.target.matches('[data-id]')) {e.preventDefault(); activateShape(e);}
      });
      return await render();
    } catch (error) {
      el('loading').textContent = 'Congressional archive could not load. Try refreshing the page.';
      console.error(error);
    }
  }
  if (!await init()) return;
  return {sync() {
    connected = true;
    updateUrl();
  }};
}

