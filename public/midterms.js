import {createEqualSeats} from './equal-seats.js?v=compact220261129';
import {candidateColor,shadeCandidate} from './candidate-colors.js?v=party-fix-20261205';
import {countedVotes as originalCountedVotes,resultHeading,attachMapResults,voteRows,voteShare} from './election-results.js';
import {createElectionMap,loadCities,marginFill,createMapMotion,fitBox} from './map-view.js?v=20261122';

const countedVotes=(estimate,date)=>originalCountedVotes(estimate,date).replace('Est. ','Reporting · ').replace('%</strong> counted','%</strong>').replace('AP snapshot','Retrieved');
const state = document.querySelector('#midterm-state');
const officeButtons = [...document.querySelectorAll('[data-office]')];
const countyPanel = document.querySelector('#midterm-counties');
const sheetPanel = document.querySelector('#midterm-sheet');
const sheetContent = document.querySelector('#midterm-sheet-content');
attachMapResults(sheetPanel);

function showMapResults(markup,national = false) {
  sheetPanel.parentElement.hidden = !markup;
  sheetPanel.parentElement.classList.toggle('national-results',national);
  sheetContent.innerHTML = markup || '';
}
const number = new Intl.NumberFormat('en-US');
const container = document.querySelector('#midterm-races');
const count = document.querySelector('#midterm-count');
const tally = document.querySelector('#midterm-tally');
const reset = document.querySelector('#midterm-reset');
const map = document.querySelector('#midterm-map');
const scene = createElectionMap(map,{voteVolume:true});
const mapDetail = document.querySelector('#midterm-map-detail');
const mapBack = document.querySelector('#midterm-map-back');
const mapCaption = document.querySelector('#midterm-map-caption');
const coverage = document.querySelector('#midterm-coverage');
const svg = 'http://www.w3.org/2000/svg';
const labels = {projected:'Projected winner',close:'Too close to call',uncalled:'Not yet called',certified:'Certified',runoff:'Runoff'};
const resultStatus = race => race.chamber ? 'Reported chamber control' : labels[race.status] || 'Status unavailable';
const dates = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const formatDate = value => dates.format(new Date(value+'T00:00:00Z'));
const retrievedDate=value=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'}).format(new Date(value));

function element(tag,text,className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function sourceLink(url,text) {
  const node = element('a',text,'midterm-source');
  node.href = url;
  return node;
}
async function load(path) {
  const response = await fetch('./data/'+path+'.json');
  if (!response.ok) throw new Error('Could not load '+path);
  return response.json();
}
function candidateName(race,name) {
  return name+(race.returns?.incumbents?.[name] ? ' *' : '');
}
function incumbentKey(race) {
  return Object.values(race.returns?.incumbents || {}).some(Boolean)
    ? '<p class="incumbent-key">* Incumbent</p>' : '';
}
function flipBanner(race) {
  if (!(race.flip || race.flipSource) || party(race)==='open') return '';
  const winner=party(race);
  const label=winner==='dem' ? 'Democratic flip' : winner==='rep' ? 'Republican flip' : 'Party flip';
  return '<div class="race-flip-banner"><span class="race-flip-icon" aria-hidden="true">↻</span><span><strong>'+label+'</strong><small>Seat changed party control</small></span></div>';
}
function raceResult(race) {
  let result=race.result;
  for(const [name,isIncumbent] of Object.entries(race.returns?.incumbents || {})) {
    if(isIncumbent)result=result.replace(name+' (',name+' * (');
  }
  return result;
}
function raceVotes(race,countyReturns) {
  const knownParties = new Map(countyReturns[race.district || race.state+' '+race.office]?.names || []);
  for (const [name,party] of Object.entries(race.returns.parties || {})) knownParties.set(name,party);
  for (const match of race.result.matchAll(/(?:^| and )([^()]+) \(([DR])\)/g)) {
    knownParties.set(match[1],match[2] === 'D' ? 'dem' : 'rep');
  }
  const total = race.returns.candidates.reduce((sum,[,votes]) => sum+votes,0);
  if (!total) return '<p>Vote totals and reporting percentage not supplied for this uncontested race.</p>'+race.returns.candidates.map(([name])=>'<p>'+candidateName(race,name)+'</p>').join('');
  return voteRows(race.returns.candidates.map(([name,votes]) => {
    const party = knownParties.get(name);
    const reference={candidates:[...knownParties].map(([name,p])=>[name,p==='dem' ? 'D' : p==='rep' ? 'R' : 'O'])};
    return {name:candidateName(race,name),votes,party,color:candidateColor(reference,name,party==='dem' ? 'D' : party==='rep' ? 'R' : 'O'),label:race.returns.partyNames?.[name] || candidateParty[party],share:voteShare(votes,total)};
  }),{decimals:1})+incumbentKey(race);
}
const candidateParty = {dem:'Democratic',rep:'Republican',other:'Other'};
function raceCard(race, names, countyReturns, showDate, includeVotes=true) {
  const card = element('article','','card overview-detail');
  if (race.district) card.id = 'race-'+race.district;
  card.append(element('div',names[race.state]+(race.district ? ' · '+race.district : ''),'eyebrow'),
    element('h2',race.office),
    element('div',resultStatus(race),'midterm-status '+race.status),
    element('p',raceResult(race)));
  if(flipBanner(race)) {const banner=element('div');banner.innerHTML=flipBanner(race);card.append(banner.firstElementChild);}
  if (race.returns && includeVotes) {
    card.classList.add('returns-inline');
    const figures = element('div','','returns-enter');
    figures.innerHTML = raceVotes(race,countyReturns)+countedVotes(race.returns.counted,showDate(race.returns.date));
    card.append(figures);
  }
  if (race.note) card.append(element('p',race.note));
  const links = element('div','','profile-links');
  const sourceText=(race.provider || 'Archived source')+' · Retrieved '+(race.retrievedAt ? retrievedDate(race.retrievedAt) : formatDate(race.date));
  links.append(race.source ? sourceLink(race.source,sourceText) : element('span',sourceText,'midterm-source'));
  if(race.statusSource&&race.statusSource!==race.source)links.append(sourceLink(race.statusSource,'Race call ↗'));
  links.append(sourceLink('/states?state='+race.state,'State profile ↗'));
  card.append(links);
  return card;
}
const fills = {
  dem:'#168fea',rep:'#f04d59',other:'#a479ed',uncalled:'#f3c74d',runoff:'#f3c74d',missing:'#1d2440',
  'dem-flip':'url(#race-dem-flip)','rep-flip':'url(#race-rep-flip)',close:'url(#race-close)',mixed:'url(#race-mixed)',
};
const descriptions = {
  dem:'Democratic call',rep:'Republican call',other:'Other call',
  'dem-flip':'Democratic flip','rep-flip':'Republican flip',close:labels.close,
  uncalled:labels.uncalled,runoff:labels.runoff,mixed:'Multiple outcomes',missing:'No election in this view',
};
function party(race) {
  if (['close','uncalled','runoff'].includes(race.status)) return 'open';
  if (race.result.endsWith('(D)') || race.result==='Democratic majority') return 'dem';
  if (race.result.endsWith('(R)') || race.result==='Republican majority') return 'rep';
  return 'other';
}
function mapFill(items) {
  if (!items.length) return 'missing';
  const types = new Set(items.map(race=>party(race)==='open' ? race.status : party(race)));
  if (types.size>1) {
    if (items[0].office==='U.S. House') {
      const dem = items.filter(race=>party(race)==='dem').length;
      const rep = items.filter(race=>party(race)==='rep').length;
      if (dem!==rep) return dem>rep ? 'dem' : 'rep';
    }
    return 'mixed';
  }
  const [type] = types;
  return (type==='dem' || type==='rep') && items.every(race=>race.flip || race.flipSource) ? type+'-flip' : type;
}
function renderTally(results) {
  const totals = {dem:0,rep:0,open:0,other:0};
  for (const race of results) totals[party(race)]++;
  const bar = element('div','','tally-bar');
  bar.setAttribute('aria-hidden','true');
  const keys = element('div','','tally-labels');
  for (const [key,name] of [['dem','Democratic calls'],['rep','Republican calls'],['open','Uncalled'],['other','Other calls']]) {
    const label = element('span');
    label.append(element('strong',String(totals[key])),' '+name);
    keys.append(label);
    if (totals[key]) {
      const segment = element('span','','tally-segment '+key);
      segment.style.flex = totals[key];
      bar.append(segment);
    }
  }
  tally.replaceChildren(...(results.length ? [bar,keys] : []));
}
const geographyCache = new Map();
let countyRequest = 0;
let chooseCounty;
function shape(id,name,path,fill,interactive,style='',total) {
  const node = document.createElementNS(svg,'path');
  node.setAttribute('d',path);
  node.setAttribute('class','midterm-shape');
  node.setAttribute('fill',fill);
  node.dataset.fill = style;
  if (total != null) node.dataset.votes = total;
  if (interactive) {
    node.dataset.id = id;
    node.dataset.name = name.split(' · ')[0];
    node.setAttribute('role','button');
    node.setAttribute('tabindex','0');
    node.setAttribute('aria-label',name);
  }
  return node.outerHTML;
}
async function renderCounties(fips,races,countyReturns,nationalSource,showLayer,clearCounty,showDate) {
  const token = ++countyRequest;
  chooseCounty = undefined;
  countyPanel.replaceChildren();
  countyPanel.hidden = !fips;
  if (!fips) return;
  const race = races.find(race=>countyReturns[race.district || race.state+' '+race.office]);
  const data = race && countyReturns[race.district || race.state+' '+race.office];
  const areaType = fips==='22' ? 'Parish' : 'County';
  const areaName = name=>name.endsWith(' '+areaType)?name:name+' '+areaType;
  countyPanel.append(element('h3',areaType+' vote totals'));
  if (data) {
    coverage.textContent = Object.keys(data.rows).length+' reporting areas with county returns'+(race.district ? ' · '+race.district : '');
    countyPanel.append(element('p',[Object.keys(data.rows).length+' county returns',race.district,showDate(data.date)].filter(Boolean).join(' · '),
      'county-coverage'));
  } else {
    coverage.textContent = 'County returns unavailable in this snapshot';
    countyPanel.append(element('p','County vote totals and reporting percentages are unavailable in this snapshot.'));
  }
  try {
    if (!geographyCache.has(fips)) {
      geographyCache.set(fips,load('governor/geo-'+fips).catch(error=>{
        geographyCache.delete(fips);
        throw error;
      }));
    }
    const geo = await geographyCache.get(fips);
    if (token!==countyRequest) return;
    const markup = Object.entries(geo).filter(([id,[,path]])=>path && !id.startsWith('AKD')).map(([id,[name,path]])=>{
      const values = data?.rows[id];
      if (!values) return shape(id,name+' · No county returns',path,fills.missing,false,'missing');
      const [estimate,...votes] = values;
      const ranked = votes.map((value,i)=>[value,i]).sort((a,b)=>b[0]-a[0]);
      const total = votes.reduce((a,b)=>a+b,0);
      const margin = ranked[0][0]-(ranked[1]?.[0] || 0);
      const [leaderName,party]=data.names[ranked[0][1]];
      const reference={candidates:data.names.map(([name,p])=>[name,p==='dem' ? 'D' : p==='rep' ? 'R' : 'O'])};
      const fill = margin ? shadeCandidate(candidateColor(reference,leaderName,party==='dem' ? 'D' : party==='rep' ? 'R' : 'O'),total ? margin/total*100 : 0) : fills.missing;
      return shape(id,areaName(name)+' · '+number.format(total)+' votes · '+estimate+'% estimated counted',path,fill,true,'',total);
    }).join('');
    if (data && !race.district) {
      const areas = Object.values(geo).filter(([,path])=>path).length;
      const covered = Object.keys(data.rows).length;
      coverage.textContent = covered+' of '+areas+' reporting areas with county returns';
    }
    showLayer(markup);
    if (!data) return;

    const picker = element('select');
    picker.setAttribute('aria-label','County');
    picker.add(new Option('Choose a county',''));
    for (const id of Object.keys(data.rows).filter(id=>geo[id]).sort((a,b)=>(geo[a]?.[0] || a).localeCompare(geo[b]?.[0] || b))) {
      picker.add(new Option(areaName(geo[id][0]),id));
    }
    const details = element('div','','midterm-county-detail');
    details.setAttribute('aria-live','polite');
    countyPanel.append(picker,details);
    const stateHint = mapDetail.textContent;
    chooseCounty = id=>{
      picker.value = id;
      if(!race.district){
        scene.focus(id);
        mapBack.textContent = id ? '⤢ State view' : '⤢ U.S. view';
      }
      if (!id) {
        mapDetail.textContent = stateHint;
        details.replaceChildren();
        clearCounty();
        return;
      }
      const [estimate,...votes] = data.rows[id];
      const total = votes.reduce((a,b)=>a+b,0);
      const place = areaName(geo[id][0]);
      const rows = votes.map((value,i)=>[value,i]).sort((a,b)=>b[0]-a[0]).map(([value,i]) => {
        const [name,party] = data.names[i];
        const reference={candidates:data.names.map(([name,p])=>[name,p==='dem' ? 'D' : p==='rep' ? 'R' : 'O'])};
        return {name:candidateName(race,name),party,color:candidateColor(reference,name,party==='dem' ? 'D' : party==='rep' ? 'R' : 'O'),label:candidateParty[party],votes:value,share:voteShare(value,total)};
      });
      const results = resultHeading(place,'2026 '+race.office+(race.district ? ' · '+race.district : ''),'Race status · '+resultStatus(race))
        +flipBanner(race)+voteRows(rows,{decimals:1})+incumbentKey(race)+countedVotes(estimate,showDate(data.rowDates?.[id] || data.date));
      details.innerHTML = `<div class="returns-standalone returns-enter">${results}</div>`;
      const sourceText=(data.provider || 'Fox News election results')+' · Retrieved '+(data.retrievedAt ? retrievedDate(data.retrievedAt) : formatDate(data.date));
      details.querySelector('.returns-standalone').append(data.source ? sourceLink(data.source,sourceText) : element('p',sourceText));
      mapDetail.textContent = place+' · '+number.format(total)+' votes reported';
      showMapResults(details.querySelector('.returns-standalone').innerHTML);
    };
    picker.addEventListener('change',()=>chooseCounty(picker.value));
  } catch {
    if (token===countyRequest) countyPanel.append(element('p','County boundaries could not load.'));
  }
}
async function init() {
  const [{races,nationalSource,retrievedAt},states,positions,countyReturns,cities,houseGeo] = await Promise.all([
    load('ap-midterms-2026'),load('states'),load('state-labels'),load('midterm-counties-2026'),loadCities(),load('house-map-2026'),
  ]);
  const snapshot = [
    ...races.flatMap(race=>[race.date,race.returns?.date,race.figures?.date]),
    ...Object.values(countyReturns).flatMap(data=>[data.date,...Object.values(data.rowDates || {})]),
  ].filter(Boolean).sort().at(-1);
  const showDate = date => date && date !== snapshot ? formatDate(date) : '';
  document.querySelector('#midterm-snapshot').textContent = 'Retrieved · '+new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'}).format(new Date(retrievedAt));
  const snapshotDate=document.querySelector('#snapshot-source-date');
  if(snapshotDate) snapshotDate.textContent='Retrieved '+retrievedDate(retrievedAt)+'.';
  const fips = Object.fromEntries(Object.entries(states).map(([id,[abbr]])=>[abbr,id]));
  const names = Object.fromEntries(Object.values(states).map(([abbr,name])=>[abbr,name]));
  const offices = new Set(officeButtons.map(button=>button.dataset.office));
  const ordered = races.filter(race=>offices.has(race.office)).sort((a,b)=>names[a.state].localeCompare(names[b.state])
    || (a.district || '').localeCompare(b.district || ''));
  const params = new URLSearchParams(location.search);
  const requested = params.get('office');
  const officePicker = document.querySelector('#midterm-office');
  let office = offices.has(requested) ? requested : ordered.find(race=>race.state===params.get('state'))?.office || 'U.S. Senate';
  let selected = params.get('state') || '';
  const houseMap=document.querySelector('#midterm-house-map');
  const districtPicker=document.querySelector('#midterm-district');
  const houseMotion=createMapMotion(houseMap,()=>{});
  let selectedDistrict=params.get('district') || '';
  let houseBuilt=false;
  let seatView=params.get('layout')==='equal' ? 'equal' : 'geographic';
  const seatSwitch=document.querySelector('#house-seat-view');
  const equalMap=document.querySelector('#midterm-equal-seats');
  const equalSeats=createEqualSeats(equalMap,id=>{selected=id.slice(0,2);selectedDistrict=id;render();});
  seatSwitch.addEventListener('click',e=>{const next=e.target.closest('[data-seat-view]')?.dataset.seatView;if(!next||next===seatView)return;seatView=next;render();});
  function drawHouse(matching) {
    const lookup=new Map(matching.map(r=>[r.district,r]));
    if (!houseBuilt) {
      // Paint servers must live in the visible SVG; the state SVG is hidden in House mode.
      const defs=map.querySelector('defs').cloneNode(true);
      defs.querySelectorAll('[id]').forEach(n=>n.id='house-'+n.id);
      houseMap.prepend(defs);
      for (const d of houseGeo.districts) {
        const r=lookup.get(d.id);
        const node=document.createElementNS(svg,'path');
        node.setAttribute('d',d.d); node.dataset.district=d.id;
        node.setAttribute('role','button');node.setAttribute('tabindex','0');
        node.setAttribute('aria-label',d.id+' · '+(r?.result || 'Returns unavailable'));
        node.setAttribute('fill',fills[mapFill(r ? [r] : [])].replace('url(#race-','url(#house-race-'));
        node.style.pointerEvents='all';
        const title=document.createElementNS(svg,'title');title.textContent=d.id+' · '+(r?.result || 'Returns unavailable');node.append(title);
        houseMap.append(node);
      }
      houseBuilt=true;
    }
    houseMap.querySelectorAll('[data-district]').forEach(n=>n.classList.toggle('active',n.dataset.district===selectedDistrict));
    const nodes=[...houseMap.querySelectorAll('[data-district]')].filter(n=>selectedDistrict ? n.dataset.district===selectedDistrict : n.dataset.district.startsWith(selected+'-'));
    if (!selected) houseMotion(houseGeo.viewBox);
    else if(nodes.length) {
      const boxes=nodes.map(n=>n.getBBox());const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
      const width=Math.max(...boxes.map(b=>b.x+b.width))-x,height=Math.max(...boxes.map(b=>b.y+b.height))-y;
      houseMotion(fitBox({x,y,width,height},houseGeo.viewBox,{padding:selectedDistrict ? 2.1 : 1.35,minimum:70}));
    }
  }
  houseMap.addEventListener('click',e=>{
    const id=e.target.closest('[data-district]')?.dataset.district;if(!id)return;
    selected=id.slice(0,2);selectedDistrict=id;render();
  });
  houseMap.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
  districtPicker.addEventListener('change',()=>{selectedDistrict=districtPicker.value;if(selectedDistrict)selected=selectedDistrict.slice(0,2);render();});
  function render() {
    const matching = ordered.filter(race=>race.office===office);
    const byState = new Map();
    for (const race of matching) {
      if (!byState.has(race.state)) byState.set(race.state,[]);
      byState.get(race.state).push(race);
    }
    if (!byState.has(selected)) selected = '';
    const isHouse=office==='U.S. House';
    if(!isHouse || !selectedDistrict.startsWith(selected+'-'))selectedDistrict='';
    map.toggleAttribute('hidden',isHouse); houseMap.toggleAttribute('hidden',!isHouse || seatView==='equal');
    equalMap.toggleAttribute('hidden',!isHouse || seatView!=='equal');
    seatSwitch.hidden=!isHouse;
    document.querySelector('#house-seat-note').hidden=!isHouse || seatView!=='equal';
    seatSwitch.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.seatView===seatView)));
    if(isHouse && seatView==='equal'){
      if(!equalMap.querySelector('defs')){const defs=map.querySelector('defs').cloneNode(true);defs.querySelectorAll('[id]').forEach(n=>n.id='equal-'+n.id);equalMap.prepend(defs);}
      equalSeats.draw(matching.map(r=>({id:r.district,state:r.state,label:r.district.slice(3),fill:fills[mapFill([r])].replace('url(#race-','url(#equal-race-'),title:r.district+' · '+resultStatus(r)+' · '+raceResult(r)})),selected,selectedDistrict);
    }
    document.querySelector('.midterm-map-card').classList.toggle('house-mode',isHouse);
    districtPicker.parentElement.hidden=!isHouse;
    districtPicker.replaceChildren(new Option('All districts',''),...matching.filter(r=>!selected || r.state===selected).map(r=>new Option(r.district,r.district)));
    districtPicker.value=selectedDistrict;
    if(isHouse && seatView==='geographic') drawHouse(matching);
    state.replaceChildren(new Option('United States',''),...[...byState.keys()].map(code=>new Option(names[code],code)));
    state.value = selected;
    officePicker.value = office;
    for (const button of officeButtons) button.setAttribute('aria-pressed',String(button.dataset.office===office));
    const url = new URL(location.href);
    url.searchParams.set('office',office);
    if(seatView==='equal' && isHouse)url.searchParams.set('layout','equal');else url.searchParams.delete('layout');
    url.searchParams.delete('status');
    if (selected) url.searchParams.set('state',selected);
    else url.searchParams.delete('state');
    if(selectedDistrict)url.searchParams.set('district',selectedDistrict);else url.searchParams.delete('district');
    history.replaceState(null,'',url);
    const national = ()=>Object.entries(states).map(([id,[code,name,path]])=>{
      const items = byState.get(code) || [];
      const tone = mapFill(items);
      const label = name+' · '+(items.length === 1 ? resultStatus(items[0])+' · '+items[0].result :
        office==='U.S. House' && items.length ? items.length+' districts · '+descriptions[tone] : descriptions[tone]);
      return shape(id,label,path,fills[tone],items.length>0,tone);
    }).join('');
    const renderMap = (local='')=>scene.render({cycle:office,states,labels:positions,national,local,next:fips[selected] || '',cities,format:'county'});
    if(!isHouse)renderMap();
    mapCaption.hidden = !selected;
    coverage.textContent = selected ? 'Loading county coverage…'
      : matching.length+' races · '+byState.size+' states · '+matching.filter(race=>countyReturns[race.district || race.state+' '+race.office]).length+' races with county returns';
    mapBack.textContent = '⤢ U.S. view';
    mapBack.hidden = !selected;
    mapDetail.textContent = selected ? names[selected]+' · Select a colored county for votes and estimates' : '';
    const results = selectedDistrict ? matching.filter(r=>r.district===selectedDistrict) : selected ? byState.get(selected) || [] : matching;
    document.querySelector('#midterm-map-title').textContent = office;
    document.querySelector('#midterm-results-title').textContent = names[selected] || 'United States';
    reset.hidden = !selected;
    count.textContent = results.length+' '+(results.length===1 ? 'race' : 'races');
    renderTally(results);
    function showStateResults() {
      if (!selected) {
        showMapResults(`<div class="returns-enter">${resultHeading('United States','2026 '+office,results.length+' races across '+byState.size+' states')}
          <p>Select a state for race results and available vote totals.</p><a href="#midterm-races">All race details ↓</a></div>`,true);
        return;
      }
      const withVotes = results.length === 1 && results[0].returns;
      const place = selectedDistrict || names[selected];
      const summary = results.length === 1
        ? resultStatus(results[0])+' · '+raceResult(results[0])
        : results.length+' races';
      showMapResults(`<div class="returns-enter">${resultHeading(place,'2026 '+office,summary)}
        ${results.length===1 ? flipBanner(results[0]) : ''}
        ${withVotes ? raceVotes(results[0],countyReturns)+countedVotes(withVotes.counted,showDate(withVotes.date)) : ''}
        <a href="#midterm-races">All race details ↓</a></div>`);
    }
    showStateResults();
    if(isHouse){
      mapBack.textContent=selectedDistrict ? '⤢ State view' : '⤢ U.S. view';
      mapDetail.textContent=selectedDistrict || names[selected] || '';
      if(selectedDistrict && countyReturns[selectedDistrict]){
        renderCounties(fips[selected],results,countyReturns,nationalSource,()=>{},showStateResults,showDate);
      }else{
        countyRequest++;
        countyPanel.hidden=true;
        coverage.textContent='435 congressional districts · Select a district for candidates, votes and reporting';
      }
    }
    else renderCounties(fips[selected],results,countyReturns,nationalSource,local=>{
      renderMap(local);
      if (!results.some(race=>countyReturns[race.district || race.state+' '+race.office])) {
        mapDetail.textContent = names[selected]+' · County returns unavailable in this snapshot';
      }
    },showStateResults,showDate);
    container.replaceChildren(...results.map(race=>raceCard(race,names,countyReturns,showDate,Boolean(selected))));
  }
  function selectMapArea(event) {
    const target = event.target.closest('[role="button"][data-id]');
    if (!target) return;
    const {id,level} = target.dataset;
    if (level==='state') {
      selected = states[id][0];
      render();
    } else {
      chooseCounty?.(id);
    }
  }
  map.addEventListener('click',selectMapArea);
  map.addEventListener('keydown',event=>{
    if (!['Enter',' '].includes(event.key) || !event.target.closest('[data-id]')) return;
    event.preventDefault();
    selectMapArea(event);
  });
  mapBack.addEventListener('click',()=>{
    if(office==='U.S. House' && selectedDistrict){selectedDistrict='';render();}
    else if (map.querySelector('.map-detail .active')) chooseCounty?.('');
    else {
      selected = '';
      render();
      state.focus({preventScroll:true});
    }
  });
  reset.addEventListener('click',()=>{
    selected = '';
    render();
    state.focus({preventScroll:true});
  });
  officePicker.addEventListener('change',()=>{office = officePicker.value; render();});
  state.addEventListener('change',()=>{selected = state.value; selectedDistrict=''; render();});
  for (const button of officeButtons) button.addEventListener('click',()=>{office = button.dataset.office; render();});
  render();
  const district = location.hash.slice(1);
  if (/^race-[A-Z]{2}-\d{2}$/.test(district)) {
    requestAnimationFrame(()=>document.getElementById(district)?.scrollIntoView({block:'center'}));
  }
}
init().catch(error=>{
  count.textContent = 'Results could not load. Try refreshing the page.';
  container.replaceChildren();
  console.error(error);
});
