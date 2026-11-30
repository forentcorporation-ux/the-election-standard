import {drawStateLabels} from './map-view.js?v=20261122';

const get = id=>document.getElementById(id);
const ratings = [
  ['safe-d','Safe D','#185bb1'],['likely-d','Likely D','#368ade'],['lean-d','Lean D','#8cc8ff'],
  ['toss','Toss-up','#777f96'],
  ['lean-r','Lean R','#f8a8ae'],['likely-r','Likely R','#e76775'],['safe-r','Safe R','#b12c45'],
];
const neutral = ratings.findIndex(([key])=>key==='toss');
const palette = get('builder-palette');
const statePicker = get('builder-state');
const ratingPicker = get('builder-rating');
const svg = 'http://www.w3.org/2000/svg';
const undo = get('builder-undo');
const reset = get('builder-reset');
const share = get('builder-share');
const feedback = get('builder-feedback');
const changes = [];
const shapes = new Map();
const shortcuts = new Map();
const compactStates = new Set(['CT','DE','DC','HI','MD','MA','NH','NJ','RI','VT']);
let brush = 0;
let selected = '';
let units, unitIds, scenario;

async function read(name) {
  const response = await fetch('./data/'+name+'.json');
  if (!response.ok) throw new Error('Could not load '+name);
  return response.json();
}

function updateUrl() {
  const url = new URL(location.href);
  if (scenario.some(rating=>rating!==neutral)) url.searchParams.set('map',scenario.join(''));
  else url.searchParams.delete('map');
  history.replaceState(null,'',url);
}

function render() {
  const totals = {d:0,toss:0,r:0};
  for (const [index,id] of unitIds.entries()) {
    const value = scenario[index];
    const [,label,color] = ratings[value];
    const unit = units[id];
    const party = value<neutral ? 'd' : value>neutral ? 'r' : 'toss';
    totals[party] += unit.votes;
    const shortcut = shortcuts.get(id);
    if (shortcut) {
      shortcut.style.setProperty('--rating-color',color);
      shortcut.setAttribute('aria-label',unit.name+' · '+unit.votes+' electoral votes · '+label);
    }
    const shape = shapes.get(id);
    if (shape) {
      const text = unit.name+' · '+unit.votes+' electoral votes · '+label;
      shape.setAttribute('fill',color);
      shape.setAttribute('aria-label',text);
      shape.firstChild.textContent = text;
    }
  }
  for (const [key,value] of Object.entries(totals)) {
    get('builder-'+key).textContent = value;
    get('builder-'+key+'-bar').style.flexGrow = value;
  }
  const outcome = totals.d>=270 ? 'Democratic path to 270'
    : totals.r>=270 ? 'Republican path to 270'
    : !totals.toss ? '269–269 tie' : totals.toss+' electoral votes still up for grabs';
  get('builder-outcome').textContent = outcome+' · 270 to win';
  undo.disabled = !changes.length;
  reset.disabled = !scenario.some(value=>value!==neutral);
  updateUrl();
  renderSelection();
}

function renderSelection() {
  const unit = units[selected];
  statePicker.value = selected;
  ratingPicker.value = ratings[scenario[unitIds.indexOf(selected)]][0];
  get('builder-state-note').textContent = unit.votes+' electoral '+(unit.votes===1 ? 'vote' : 'votes')
    +(unit.split ? ' · Statewide allocation. Rate the congressional districts separately.' : '');
  for (const [id,shape] of shapes) shape.classList.toggle('builder-selected',id===selected);
  for (const [id,button] of shortcuts) button.classList.toggle('builder-selected',id===selected);
}

function rate(id,value) {
  const previousSelection = selected;
  selected = id;
  const index = unitIds.indexOf(id);
  if (scenario[index]===value) {
    renderSelection();
    return;
  }
  changes.push({scenario:scenario.slice(),selected:previousSelection});
  scenario[index] = value;
  feedback.textContent = '';
  render();
}

function setBrush(value) {
  brush = value;
  for (const button of palette.querySelectorAll('button')) {
    button.setAttribute('aria-pressed',String(Number(button.dataset.rating)===brush));
  }
}

async function init() {
  const [states,positions,votes] = await Promise.all([read('states'),read('state-labels'),read('electoral-votes')]);
  units = {};
  for (const [id,[abbr,name,path]] of Object.entries(states).sort((a,b)=>a[1][1].localeCompare(b[1][1]))) {
    const split = abbr==='ME' || abbr==='NE';
    units[id] = {name:split ? name+' statewide' : name,votes:split ? 2 : votes[abbr],split};
    if (split) {
      for (let district=1;district<=votes[abbr]-2;district++) {
        units[id+'-'+district] = {name:abbr+'-0'+district+' · '+name+' District '+district,votes:1};
      }
    }
    const shape = document.createElementNS(svg,'path');
    shape.setAttribute('d',path);
    shape.setAttribute('role','button');
    shape.setAttribute('tabindex','0');
    shape.dataset.state = id;
    shape.append(document.createElementNS(svg,'title'));
    shapes.set(id,shape);
    get('builder-shapes').append(shape);
    if (compactStates.has(abbr)) {
      const button = document.createElement('button');
      button.type = 'button';
      const votesLabel = document.createElement('small');
      votesLabel.textContent = votes[abbr];
      button.append(abbr,votesLabel);
      button.addEventListener('click',()=>rate(id,brush));
      get('builder-shortcuts').append(button);
      shortcuts.set(id,button);
    }
  }
  drawStateLabels(get('builder-labels'),states,positions);
  unitIds = Object.keys(units).sort();
  const saved = new URLSearchParams(location.search).get('map') || '';
  scenario = saved.length===unitIds.length && /^[0-6]+$/.test(saved)
    ? Array.from(saved,Number) : unitIds.map(()=>neutral);
  const ordered = [...shapes.keys()].flatMap(id=>[id,...unitIds.filter(key=>key.startsWith(id+'-'))]);
  for (const id of ordered) statePicker.add(new Option(units[id].name,id));
  selected = ordered[0];
  for (const [index,[key,label,color]] of ratings.entries()) {
    ratingPicker.add(new Option(label,key));
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.rating = index;
    button.style.setProperty('--rating-color',color);
    palette.append(button);
  }
  setBrush(brush);
  palette.addEventListener('click',event=>{
    const button = event.target.closest('[data-rating]');
    if (button) setBrush(Number(button.dataset.rating));
  });
  function paint(event) {
    const id = event.target.closest('[data-state]')?.dataset.state;
    if (id) rate(id,brush);
  }
  const map = get('builder-map');
  map.addEventListener('click',paint);
  map.addEventListener('keydown',event=>{
    if (['Enter',' '].includes(event.key) && event.target.closest('[data-state]')) {
      event.preventDefault();
      paint(event);
    }
  });
  statePicker.addEventListener('change',()=>{selected = statePicker.value; renderSelection();});
  ratingPicker.addEventListener('change',()=>rate(selected,ratings.findIndex(([key])=>key===ratingPicker.value)));
  undo.addEventListener('click',()=>{
    const previous = changes.pop();
    scenario = previous.scenario;
    selected = previous.selected;
    feedback.textContent = '';
    render();
  });
  reset.addEventListener('click',()=>{
    changes.push({scenario:scenario.slice(),selected});
    scenario.fill(neutral);
    feedback.textContent = '';
    render();
  });
  share.disabled = false;
  share.addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(location.href);
      feedback.textContent = 'Scenario link copied.';
    } catch {
      feedback.textContent = 'Copy the scenario URL from your address bar.';
    }
  });
  render();
}
init().catch(error=>{
  get('builder-outcome').textContent = 'The map could not load. Refresh to try again.';
  console.error(error);
});
