import {presidentialYears,presidentialOutcome} from './presidential-history.js';
import {syncExplorerLink} from './explorer-nav.js?v=cleanup1';
import {createElectionMap,loadCities,marginFill} from './map-view.js?v=20261122';
import {democraticMargin as lead,matchReportingAreas} from './election-swing.js?v=accuracy-20261213';

const el = id=>document.getElementById(id);
const map = el('compare-map');
const scene = createElectionMap(map);
const fromPicker = el('compare-from');
const toPicker = el('compare-to');
const statePicker = el('compare-state');
const buttons = [...document.querySelectorAll('[data-mode]')];
const years = [...presidentialYears].reverse();
const params = new URLSearchParams(location.search);
const stateSection = params.get('section')==='state';
el('compare-federal-nav').hidden = stateSection;
el('compare-state-nav').hidden = !stateSection;
document.querySelector('.group-nav [data-explorer="'+(stateSection ? 'overview' : 'president')+'"]').setAttribute('aria-current','page');
const number = new Intl.NumberFormat('en-US');
const cache = new Map();
let from = years.includes(Number(params.get('from'))) ? Number(params.get('from')) : 2020;
let to = years.includes(Number(params.get('to'))) ? Number(params.get('to')) : 2024;
if (from>=to) [from,to] = from>to ? [to,from] : [2020,2024];
let mode = buttons.some(button=>button.dataset.mode===params.get('mode')) ? params.get('mode') : 'swing';
let state = params.get('state') || '';
let area = params.get('area') || '';
let states,labels,cities;
let request = 0;

function load(path) {
  if (!cache.has(path)) cache.set(path,fetch('./data/'+path+'.json').then(response=>{
    if (!response.ok) throw new Error('Could not load '+path);
    return response.json();
  }).catch(error=>{cache.delete(path);throw error;}));
  return cache.get(path);
}
const signed = (n,digits=1)=> (n>0 ? '+' : '')+n.toFixed(digits);
function tone(before,after,extras=[],id='') {
  if (!after?.[2] || (mode==='swing' && !before?.[2])) return '#34405c';
  if (mode!=='swing') {
    const result=presidentialOutcome(to,after,extras,id);
    return marginFill(result.party,mode==='winner' ? 20 : result.margin);
  }
  const value = lead(after)-lead(before);
  if (mode==='winner' ? value===0 : Math.abs(value)<.05) return '#64718d';
  const party = value>0 ? 'dem' : 'rep';
  return mode==='winner' ? (party==='dem' ? '#369eea' : '#ec5155')
    : marginFill(party,Math.abs(value)*(mode==='swing' ? 2 : 1));
}
function shape(id,name,path,fill,interactive) {
  const node = document.createElementNS('http://www.w3.org/2000/svg','path');
  node.setAttribute('d',path);
  node.setAttribute('fill',fill);
  node.setAttribute('class','geo');
  if (interactive) {
    node.dataset.id = id;
    node.setAttribute('role','button');
    node.setAttribute('tabindex','0');
    node.setAttribute('aria-label',name);
  }
  return node.outerHTML;
}
function renderResults(name,before,after) {
  const panel = el('compare-results');
  const title = document.createElement('h2');
  title.textContent = name;
  const note = document.createElement('p');
  if (!before?.[2] || !after?.[2]) {
    note.textContent = 'Comparable returns are unavailable for this selection.';
    panel.replaceChildren(title,note);
    return;
  }
  const swing = lead(after)-lead(before);
  note.className = swing>0 ? 'dem-text' : swing<0 ? 'rep-text' : '';
  note.textContent = Math.abs(swing)<.05 ? 'No measurable swing' : Math.abs(swing).toFixed(1)+'-point swing toward '+(swing>0 ? 'Democrats' : 'Republicans');
  const outcome = document.createElement('p');
  const marginLabel = (year,results)=>{
    const value = lead(results);
    if (value===0) return year+' tied';
    return year+' '+(value>0 ? 'Democratic' : 'Republican')+' +'+Math.abs(value).toFixed(1)+' pp';
  };
  outcome.textContent = 'Democratic–Republican margin: '+marginLabel(from,before)+' · '+marginLabel(to,after);
  const table = document.createElement('table');
  table.className = 'compare-table';
  table.innerHTML = '<thead><tr><th scope="col">Vote</th><th scope="col">'+from+'</th><th scope="col">'+to+'</th><th scope="col">Change</th></tr></thead><tbody></tbody>';
  const rows = [
    ['Democratic',before[1],after[1]],['Republican',before[0],after[0]],
    ['Other',before[2]-before[0]-before[1],after[2]-after[0]-after[1]],['Total',before[2],after[2]],
  ];
  for (const [label,first,last] of rows) {
    const row = table.tBodies[0].insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = label;
    row.append(heading);
    row.insertCell().textContent = number.format(first);
    row.insertCell().textContent = number.format(last);
    row.insertCell().textContent = (last>first ? '+' : '')+number.format(last-first);
  }
  for (const [label,index] of [['Democratic share',1],['Republican share',0]]) {
    const row = table.tBodies[0].insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = label;
    row.append(heading);
    const first = before[index]/before[2]*100, last = after[index]/after[2]*100;
    row.insertCell().textContent = first.toFixed(1)+'%';
    row.insertCell().textContent = last.toFixed(1)+'%';
    row.insertCell().textContent = signed(last-first)+' pp';
  }
  const scroll = document.createElement('div');
  scroll.className = 'compare-table-wrap';
  scroll.append(table);
  panel.replaceChildren(title,note,outcome,scroll);
}

function syncControls() {
  for (const option of fromPicker.options) option.disabled = Number(option.value)>=to;
  for (const option of toPicker.options) option.disabled = Number(option.value)<=from;
  fromPicker.value = from;
  toPicker.value = to;
  statePicker.value = state;
  for (const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
}
async function render() {
  const token = ++request;
  syncControls();
  const localPaths = state && state!=='02' ? [load(from+'-'+state),load(to+'-'+state)] : [];
  try {
    const [before,after,afterNames,early,late] = await Promise.all([load(from+'-state'),load(to+'-state'),to<2004 ? load(to+'-candidates') : {},...localPaths]);
    if (token!==request) return;
    const matched = matchReportingAreas(early,late);
    const newAreas = new Map((late?.rows || []).map(row=>[row[0],row]));
    if (!matched.has(area) || !late?.paths[area]) area = '';
    const national = ()=>Object.entries(states).map(([id,[,name,path]])=>shape(id,name,path,tone(before[id],after[id],afterNames[id],id),Boolean(after[id]))).join('');
    const local = Object.entries(late?.paths || {}).map(([id,path])=>{
      const next = newAreas.get(id);
      const pair = matched.get(id);
      const paint = tone(pair,next?.slice(2),late?.candidates?.[id],state);
      return shape(id,next?.[1] || 'Reporting area',path,paint,Boolean(pair));
    }).join('');
    scene.render({cycle:from+'-'+to+'-'+mode,states,labels,national,local,next:state,selected:area,cities,format:to>=2020 ? to : 'historic'});
    const name = state ? states[state][1] : 'United States';
    el('compare-map-title').textContent = name;
    const back = el('compare-back');
    back.hidden = !state;
    back.textContent = area ? '⤢ State view' : '⤢ U.S. view';
    el('compare-legend').textContent = mode==='swing' ? 'Blue = toward Democrats · Red = toward Republicans · Darker = larger swing'
      : mode==='margin' ? to+' winning margin · Darker = wider win · Purple = third party' : to+' winner · Blue = Democratic · Red = Republican · Purple = third party';
    const mapped = [...matched.keys()].filter(id=>late.paths[id]).length;
    el('compare-coverage').textContent = state ? (state==='02' ? 'Statewide comparison' : mapped+' comparable reporting areas'+(from<2004 ? ' · Partial historical coverage · Modern outlines' : '')+' · Gray = unavailable or tied')
      : Object.keys(after).filter(id=>before[id]).length+' comparable states and D.C.';
    const sum = values=>values.reduce((totals,row)=>totals.map((value,i)=>value+row[i]),[0,0,0]);
    renderResults(area ? newAreas.get(area)[1] : name,
      area ? matched.get(area) : state ? before[state] : sum(Object.values(before)),
      area ? newAreas.get(area).slice(2) : state ? after[state] : sum(Object.values(after)));
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({from,to,mode,state,area})) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null,'',url);
    for (const office of ['president','house','senate','overview','governor']) syncExplorerLink(office,state,to);
    syncExplorerLink('legislature',state && state!=='11' ? states[state][0] : '',to);
  } catch (error) {
    if (token===request) el('compare-results').textContent = 'Comparison data could not load. Try another year or state.';
    console.error(error);
  }
}
function selectState(code) {
  state = code;
  area = '';
  scene.move(state);
  render();
}
function selectArea(event) {
  const node = event.target.closest('[data-id]');
  if (!node) return;
  if (node.dataset.level==='state') selectState(node.dataset.id);
  else {area = node.dataset.id; render();}
}
async function init() {
  [states,labels,cities] = await Promise.all([load('states'),load('state-labels'),loadCities()]);
  if (!Object.hasOwn(states,state)) state = '';
  for (const picker of [fromPicker,toPicker]) for (const year of years) picker.add(new Option(year,year));
  for (const [id,[,name]] of Object.entries(states).sort((a,b)=>a[1][1].localeCompare(b[1][1]))) statePicker.add(new Option(name,id));
  fromPicker.addEventListener('change',()=>{from = Number(fromPicker.value);render();});
  toPicker.addEventListener('change',()=>{to = Number(toPicker.value);render();});
  statePicker.addEventListener('change',()=>selectState(statePicker.value));
  for (const button of buttons) button.addEventListener('click',()=>{mode = button.dataset.mode;render();});
  el('compare-back').addEventListener('click',()=>{
    if (area) {area = '';render();}
    else selectState('');
  });
  map.addEventListener('click',selectArea);
  map.addEventListener('keydown',event=>{
    if (['Enter',' '].includes(event.key) && event.target.closest('[data-id]')) {
      event.preventDefault();
      selectArea(event);
    }
  });
  render();
}
init().catch(()=>{el('compare-results').textContent = 'The election comparison could not load.';});
