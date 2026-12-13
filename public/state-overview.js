import {renderGovernment} from './state-government.js?v=compact-banner-20261209';
import {explorerUrl,syncExplorerLink} from './explorer-nav.js?v=cleanup1';
import {loadProfileData,renderStateProfile} from './profiles.js';
import {drawStateLabels,marginFill,reducedMotion,createMapMotion,fitBox,nationView} from './map-view.js?v=20261122';

const el = id => document.getElementById(id);
const search = el('state-search');
const list = el('state-list');
const panel = el('state-detail');
const profile = el('state-profile');
const mapShapes = el('state-map-shapes');
const stateCamera = createMapMotion(el('state-map'));
let cameraState;
const sections = [...document.querySelectorAll('[data-section]')];
const svg = 'http://www.w3.org/2000/svg';
const params = new URLSearchParams(location.search);
const names = {
  2004:['George W. Bush','John Kerry'],2008:['John McCain','Barack Obama'],
  2012:['Mitt Romney','Barack Obama'],2016:['Donald Trump','Hillary Clinton'],
  2020:['Donald Trump','Joe Biden'],2024:['Donald Trump','Kamala Harris'],
};
const officeNames = {president:'President',house:'U.S. House',senate:'U.S. Senate',governor:'Governor',legislature:'State Legislature'};
const cache = new Map();
let states,records,year,state,profiles,midterms,mapPaths,currentGovernors;
let section = params.get('section')==='judiciary' ? 'judiciary' : 'results';
let version = 0;
let identityState, identityAnimation;

function data(path) {
  if (!cache.has(path)) cache.set(path,fetch('./data/'+path+'.json').then(response => {
    if (!response.ok) throw new Error('Unable to load '+path);
    return response.json();
  }).catch(error => {cache.delete(path); throw error;}));
  return cache.get(path);
}
const name = code => states[code][1];
const entries = () => Object.keys(records).sort((a,b) => name(a).localeCompare(name(b)));
const plural = (count,label) => count+' '+label+(count===1 ? '' : 's');

function addResult(container,office,summary,race) {
  const anchor = document.createElement('a');
  anchor.className = 'overview-race';
  const target = explorerUrl(office,office==='legislature' ? states[state][0] : state,year);
  if (race) target.searchParams.set('race',race);
  anchor.href = target;
  const heading = document.createElement('strong');
  heading.textContent = officeNames[office]+' ↗';
  const detail = document.createElement('span');
  detail.textContent = summary;
  anchor.append(heading,detail);
  container.append(anchor);
}

function renderDetail() {
  panel.replaceChildren();
  const heading = document.createElement('h3');
  heading.textContent = year+' results';
  panel.append(heading);
  const item = records[state];
  if (!item) {
    const description = document.createElement('p');
    description.textContent = 'No races are recorded for this state in the selected year.';
    panel.append(description);
    return;
  }
  const cards = document.createElement('div');
  cards.className = 'overview-races';
  if (item.president) {
    const [r,d,total] = item.president;
    const winner = r===d ? 'Tie' : names[year][r>d ? 0 : 1]+' won';
    const margin = total ? Math.abs(r-d)/total*100 : 0;
    addResult(cards,'president',winner+' · '+margin.toFixed(2)+' percentage-point margin');
  }
  if (item.house) {
    const {D,R,O} = item.house;
    addResult(cards,'house',`${D} Democratic · ${R} Republican${O ? ' · '+O+' other' : ''} seats won`);
  }
  for (const [candidate,id,special,round] of item.senate || []) {
    const contest = special ? 'Special election' : 'Regular election';
    addResult(cards,'senate',candidate+(round==='First round' ? ' led' : ' won')+' · '+contest+(round ? ' · '+round : ''),id);
  }
  if (item.governor) addResult(cards,'governor',item.governor+' won');
  if (item.legislature) {
    const [house,senate] = item.legislature;
    const summary = state==='31' ? plural(senate,'unicameral contest') : [house && plural(house,'lower-chamber contest'),senate && plural(senate,'senate contest')].filter(Boolean).join(' · ');
    addResult(cards,'legislature',summary+' recorded');
  }
  panel.append(cards);
}
function renderList() {
  const term = search.value.trim().toLowerCase();
  list.replaceChildren();
  const matches = entries().filter(code => name(code).toLowerCase().includes(term) || states[code][0].toLowerCase()===term);
  for (const code of matches) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.state = code;
    button.setAttribute('aria-pressed',code===state);
    button.textContent = name(code);
    const count = document.createElement('small');
    count.textContent = plural(Object.keys(records[code]).length,'office');
    button.append(count);
    list.append(button);
  }
  if (!matches.length) {
    const note = document.createElement('p');
    note.className = 'overview-empty';
    note.textContent = 'No matching states with results.';
    list.append(note);
  }
}
function mapTone(code) {
  const record = records[code];
  if (!record) return ['#222a43','No races in this archive'];
  if (!record.president) return ['#8163d8','Recorded election results'];
  const [rep,dem,total] = record.president;
  if (!total || rep===dem) return [marginFill(''),'Tied presidential vote'];
  const party = rep>dem ? 'rep' : 'dem';
  const margin = Math.abs(rep-dem)/total*100;
  return [marginFill(party,margin),(party==='rep' ? 'R' : 'D')+' +'+margin.toFixed(1)+' points'];
}

function renderMap() {
  for (const [code,path] of mapPaths) {
    const [fill,description] = mapTone(code);
    path.setAttribute('fill',fill);
    path.setAttribute('aria-label',name(code)+' · '+description);
    path.setAttribute('aria-pressed',String(state===code));
    path.firstChild.textContent = name(code)+' · '+description;
  }
  if (state) mapShapes.append(mapPaths.get(state));
  el('state-map-back').hidden = !state;
  el('state-map-title').textContent = state ? name(state)+' election map' : 'Election map';
  el('state-map').setAttribute('aria-label',state ? name(state)+' and neighboring states, election map' : 'Choose a state on the election map');
  for (const label of el('state-map-labels').querySelectorAll('[data-label-state]')) label.style.display='';
  if (cameraState!==state) {
    const view = state ? fitBox(mapPaths.get(state).getBBox(),nationView,{minimum:72,padding:['06','48'].includes(state) ? 1.3 : 1.46}) : nationView;
    stateCamera(view,cameraState!==undefined,600);
    cameraState=state;
    for (const [code,path] of mapPaths) {
      const box=path.getBBox();
      path.setAttribute('tabindex',box.x+box.width>view[0] && box.x<view[0]+view[2] && box.y+box.height>view[1] && box.y<view[1]+view[3] ? '0' : '-1');
    }
  }
  const colors = names[year]
    ? [['#369eea','Democratic'],['#ec5155','Republican'],['#354460','Tie']]
    : [['#8163d8','Recorded races']];
  colors.push(['#222a43','No recorded races']);
  el('state-map-key').replaceChildren(...colors.map(([color,label])=>{
    const item = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.backgroundColor = color;
    item.append(swatch,label);
    return item;
  }));
}

function renderStateIdentity() {
  el('state-abbr').textContent = state ? states[state][0] : '';
  el('state-heading').textContent = state ? name(state) : 'Choose a state';
  el('state-identity-label').textContent = !state ? 'YOUR STATE AT A GLANCE' : state==='11' ? 'DISTRICT PROFILE' : 'STATE PROFILE';
  const silhouette = el('state-identity-shape');
  silhouette.toggleAttribute('hidden',!state);
  if (state) {
    const shape = el('state-identity-path');
    shape.setAttribute('d',states[state][2]);
    // Fit the actual state outline, including Alaska and Hawaii's islands.
    const {x,y,width,height} = shape.getBBox();
    const padding = Math.max(width,height)*.08;
    silhouette.setAttribute('viewBox',[x-padding,y-padding,width+padding*2,height+padding*2].join(' '));
  }
  if (identityState!==state) {
    identityAnimation?.cancel();
    if (!reducedMotion.matches) identityAnimation = el('state-identity').animate(
      [{opacity:.72,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:320,easing:'cubic-bezier(.2,.7,.3,1)'});
    identityState=state;
  }
}

function renderSelection() {
  el('state-sections').hidden = !state;
  el('state-government').hidden = !state;
  renderStateIdentity();
  const actions = el('state-actions');
  actions.replaceChildren();
  if (!state) {
    el('state-highlight').textContent = 'Select a state on the map or browse the state directory.';
    return;
  }
  const highlight = el('state-highlight');
  const [rep,dem,total] = profiles[state].elections[2024]?.president || [];
  const lastResult = total && rep!==dem
    ? (rep>dem ? 'Republican' : 'Democratic')+' +'+(Math.abs(rep-dem)/total*100).toFixed(1)+' points in 2024'
    : '';
  const offices = Object.keys(records[state] || {}).length;
  highlight.textContent = [offices ? plural(offices,'office')+' with results in '+year : 'No recorded races in '+year,lastResult].filter(Boolean).join(' · ');
  const abbr = states[state][0];
  const snapshotYear = profiles[state].government?.year || 2024;
  renderGovernment(el('state-government'),profiles[state],abbr,{governor:explorerUrl('governor',state,profiles[state].government?.governor?.electionYear || snapshotYear),legislature:explorerUrl('legislature',abbr,snapshotYear)},currentGovernors[abbr]);
  if (midterms.some(race=>race.state===abbr && !race.chamber)) {
    const link = document.createElement('a');
    link.href = '/midterms?state='+abbr;
    link.textContent = '2026 midterms ↗';
    actions.append(link);
  }
  renderSection();
}

function renderSection() {
  const courts = el('state-courts');
  sections.find(b=>b.dataset.section==='judiciary').hidden = state==='11';
  if(state==='11' && section==='judiciary') section='results';
  courts.hidden = section!=='judiciary';
  for (const button of sections) button.setAttribute('aria-pressed',String(button.dataset.section===section));
  panel.hidden = section!=='results';
  profile.hidden = section==='results' || !courts.hidden;
  if (!courts.hidden) {
    const abbr=states[state][0];
    courts.textContent='Loading judiciary…';
    import('./judiciary.js').then(module=>module.showCourt(courts,abbr,()=>!courts.hidden && states[state]?.[0]===abbr))
      .catch(()=>{if(states[state]?.[0]===abbr) courts.textContent='Court records unavailable. Select Judiciary to retry.'});
    return;
  }
  if (section==='results') renderDetail();
  else renderStateProfile(profile,state,states,profiles,section);
}

function updateSelection() {
  const url = explorerUrl('overview',state,year);
  if(section==='judiciary' && state && state!=='11') url.searchParams.set('section','judiciary');
  url.hash = location.hash;
  history.replaceState(null,'',url);
  syncExplorerLink('president',state,year);
  syncExplorerLink('compare',state,year);
  syncExplorerLink('overview',state,year);
  syncExplorerLink('governor',state==='11' ? '' : state,year);
  syncExplorerLink('legislature',state && state!=='11' ? states[state][0] : '',year);
  renderMap();
  renderList();
  renderSelection();
}
function selectState(code,{focus = false} = {}) {
  state = code;
  updateSelection();
  if (focus) el('state-heading').focus({preventScroll:true});
}

async function loadYear() {
  const token = ++version;
  list.inert = true;
  el('state-map').inert = true;
  try {
    const result = await data('overview/'+year);
    if (token!==version) return;
    records = result;
    el('state-count').textContent = `${Object.keys(records).length} with recorded results · ${year}`;
    updateSelection();
    list.inert = false;
    el('state-map').inert = false;
  } catch (error) {
    if (token===version) el('state-highlight').textContent = 'Results could not load. Try refreshing the page.';
    console.error(error);
  }
}

async function init() {
  try {
    const [geography,positions,[archive,midtermRaces],governors] = await Promise.all([data('states'),data('state-labels'),loadProfileData(),data('current-governors')]);
    currentGovernors=governors;
    states = geography;
    profiles = archive;
    midterms = midtermRaces;
    mapPaths = new Map(Object.entries(states).map(([code,[,,path]])=>{
      const shape = document.createElementNS(svg,'path');
      shape.setAttribute('d',path);
      shape.setAttribute('role','button');
      shape.setAttribute('tabindex','0');
      shape.dataset.state = code;
      shape.append(document.createElementNS(svg,'title'));
      mapShapes.append(shape);
      return [code,shape];
    }));
    drawStateLabels(el('state-map-labels'),states,positions);
    year = Number(params.get('year'));
    if (!Number.isInteger(year) || year<2004 || year>2025) year = 2024;
    const requested = params.get('state');
    state = Object.hasOwn(states,requested) ? requested
      : Object.keys(states).find(code=>states[code][0]===requested?.toUpperCase()) || '';
    el('state-map-back').addEventListener('click',()=>selectState(''));
    for (const button of sections) button.addEventListener('click',()=>{
      section = button.dataset.section;
      const url=new URL(location.href);
      if(section==='judiciary') url.searchParams.set('section',section);
      else url.searchParams.delete('section');
      history.replaceState(null,'',url);
      renderSection();
    });
    const selectFromMap = event=>{
      const code = event.target.closest('[data-state]')?.dataset.state;
      if (code && !el('state-map').inert) selectState(code);
    };
    mapShapes.addEventListener('click',selectFromMap);
    mapShapes.addEventListener('keydown',event=>{
      if (!['Enter',' '].includes(event.key)) return;
      event.preventDefault();
      selectFromMap(event);
    });
    search.addEventListener('input',()=>{if (!list.inert) renderList();});
    list.addEventListener('click',event=>{
      const code = event.target.closest('[data-state]')?.dataset.state;
      if (code && !list.inert) {
        selectState(code,{focus:true});
        el('state-heading').scrollIntoView({block:'nearest'});
      }
    });
    loadYear();
  } catch (error) {
    el('state-highlight').textContent = 'The state index could not load. Try refreshing the page.';
    console.error(error);
  }
}
init();
