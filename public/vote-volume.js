import {swingLabel} from './election-swing.js';
import {placeVoteTowers,voteTower} from './vote-towers.js';

const svg = 'http://www.w3.org/2000/svg';
const number = new Intl.NumberFormat('en-US');
const boroughs = {
  '36005':'The Bronx','36047':'Brooklyn','36061':'Manhattan','36081':'Queens','36085':'Staten Island',
};

function countyCenter(path) {
  const {x,y,width,height} = path.getBBox();
  const center = new DOMPoint(x+width/2,y+height/2);
  if (path.isPointInFill(center)) return center;
  // Coastal counties can have water or gaps at the center of their bounding box.
  let nearest = center;
  let distance = Infinity;
  for (let row=1;row<10;row++) {
    for (let column=1;column<10;column++) {
      const offset = (row-5)**2+(column-5)**2;
      if (offset >= distance) continue;
      const point = new DOMPoint(x+width*column/10,y+height*row/10);
      if (path.isPointInFill(point)) {
        nearest = point;
        distance = offset;
      }
    }
  }
  return nearest;
}

function stateClearance(outline) {
  // The national atlas stores state outlines as closed rings of straight segments.
  const edges = outline.getAttribute('d').match(/M[^Z]+Z/g).flatMap(ring => {
    const points = ring.slice(1,-1).split('L').map(point => point.split(',').map(Number));
    return points.map(([x,y],index) => {
      const [endX,endY] = points[(index+1)%points.length];
      const dx = endX-x, dy = endY-y;
      return {x,y,dx,dy,lengthSquared:dx**2+dy**2};
    }).filter(edge => edge.lengthSquared);
  });
  return (x,y) => {
    if (!outline.isPointInFill(new DOMPoint(x,y))) return 0;
    let nearest = Infinity;
    for (const edge of edges) {
      const px = x-edge.x, py = y-edge.y;
      const along = Math.min(1,Math.max(0,(px*edge.dx+py*edge.dy)/edge.lengthSquared));
      nearest = Math.min(nearest,(px-along*edge.dx)**2+(py-along*edge.dy)**2);
    }
    return nearest;
  };
}

function placeSymbols(areas,bounds,outline,largestRadius) {
  const {x:left,y:top,width,height} = bounds;
  const shortSide = Math.min(width,height);
  const right = left+width;
  const bottom = top+height;
  const baseStep = shortSide/Math.max(56,Math.ceil(Math.sqrt(areas.length))*4);
  const clearance = stateClearance(outline);
  let step = baseStep;
  let gap = step*1.25;
  let reach = shortSide*.23;
  const gridClearance = new Map();
  let largest = largestRadius;

  // Retry with a shared scale in dense clusters so area ratios stay exact.
  for (;;) {
    const placed = [];
    for (const area of areas) {
      const radius = largest*area.size;
      const center = openPosition(area.center,radius,placed);
      if (!center) break;
      placed.push({...area,...center,radius});
    }
    if (placed.length === areas.length) return placed;
    if (reach<Math.max(width,height)) {
      reach = Math.min(Math.max(width,height),reach*1.8);
      continue;
    }
    largest *= .94;
    if (largest < step) {
      step = largest;
      gap = step*1.25;
      gridClearance.clear();
    }
  }

  function openPosition(anchor,radius,placed) {
    const edgeClearance = (radius+gap*.5)**2;
    const fits = (x,y) => placed.every(other => (other.x-x)**2+(other.y-y)**2 >= (other.radius+radius+gap)**2);
    const x = Math.max(left+radius,Math.min(right-radius,anchor.x));
    const y = Math.max(top+radius,Math.min(bottom-radius,anchor.y));
    if (fits(x,y) && clearance(x,y)>=edgeClearance) return {x,y};

    const columns = Math.floor(width/step);
    const rows = Math.floor(height/step);
    const column = Math.round((x-left)/step);
    const row = Math.round((y-top)/step);
    // Search the grid outward from the county until a free position is found.
    for (let ring=0;ring<=Math.ceil(reach/step)+1;ring++) {
      let nearest;
      let best = Infinity;
      const consider = (col,line) => {
        if (col<0 || col>columns || line<0 || line>rows) return;
        const px = left+col*step;
        const py = top+line*step;
        const distance = (px-x)**2+(py-y)**2;
        if (distance>reach**2 || distance>=best || !fits(px,py)) return;
        const cell = line*(columns+1)+col;
        if (!gridClearance.has(cell)) gridClearance.set(cell,clearance(px,py));
        if (gridClearance.get(cell)<edgeClearance) return;
        nearest = {x:px,y:py};
        best = distance;
      };
      for (let offset=-ring;offset<=ring;offset++) {
        consider(column+offset,row-ring);
        consider(column+offset,row+ring);
      }
      for (let offset=1-ring;offset<ring;offset++) {
        consider(column-ring,row+offset);
        consider(column+ring,row+offset);
      }
      if (nearest) return nearest;
    }
  }
}

const swingStrength = value => 1-Math.exp(-Math.abs(value)/16);

function swingMark(x,y,radius,value) {
  if (Math.abs(value)<.05) {
    const dot = document.createElementNS(svg,'circle');
    dot.setAttribute('cx',x);
    dot.setAttribute('cy',y);
    dot.setAttribute('r',radius*.64);
    dot.setAttribute('fill','#a5b0c2');
    return dot;
  }
  const arrow = document.createElementNS(svg,'path');
  const direction = value>0 ? -1 : 1;
  const tail = x-direction*radius;
  const tip = x+direction*radius;
  const head = radius*.25;
  arrow.setAttribute('d',`M${tail},${y}H${tip}M${tip-direction*head},${y-head}L${tip},${y}L${tip-direction*head},${y+head}`);
  const strength = swingStrength(value);
  arrow.setAttribute('fill','none');
  arrow.style.stroke = `hsl(${value>0 ? 210 : 354} 90% ${76-strength*34}%)`;
  return arrow;
}

export function addVoteVolume(map,districts,outline,signal,swing) {
  const layer = document.createElementNS(svg,'g');
  layer.setAttribute('class','map-volume-circles');
  layer.setAttribute('clip-path',districts.parentElement.getAttribute('clip-path'));
  layer.setAttribute('hidden','');
  outline.after(layer);
  const leader = document.createElementNS(svg,'line');
  leader.setAttribute('class','map-volume-leader');
  leader.setAttribute('aria-hidden','true');

  const toolbar = document.createElement('div');
  toolbar.className = 'map-volume-controls';
  toolbar.hidden = true;
  toolbar.innerHTML = `<div role="group" aria-label="Map display">
    <button type="button" data-map-mode="boundaries" aria-pressed="true">Boundaries</button>
    <button type="button" data-map-mode="volume" aria-pressed="false">Vote volume</button>
    <button type="button" data-map-mode="towers" aria-pressed="false">Vote towers</button>
    ${swing ? '<button type="button" data-map-mode="swing" aria-pressed="false">Swing</button>' : ''}
  </div><select aria-label="Find a county or reporting area" hidden></select>
  <span data-volume-key hidden>Circle area = votes · Scale fitted within each state</span>
  <span class="map-tower-key" data-tower-key role="status" hidden></span>
  ${swing ? `<div class="map-swing-years" role="group" aria-label="Swing years" hidden>
    <label>From <select aria-label="Swing from year" data-swing-from></select></label>
    <label>To <select aria-label="Swing to year" data-swing-to></select></label>
  </div><span class="map-swing-legend" data-swing-legend hidden><b>← Democratic</b><b>Republican →</b><span>Longer, darker = larger shift</span></span>` : ''}`;
  map.parentElement.before(toolbar);
  const buttons = [...toolbar.querySelectorAll('button')];
  const key = toolbar.querySelector('[data-volume-key]');
  const towerKey = toolbar.querySelector('[data-tower-key]');
  const picker = toolbar.querySelector('[aria-label="Find a county or reporting area"]');
  const yearControls = toolbar.querySelector('.map-swing-years');
  const swingLegend = toolbar.querySelector('[data-swing-legend]');
  const fromPicker = toolbar.querySelector('[data-swing-from]');
  const toPicker = toolbar.querySelector('[data-swing-to]');
  const volumeButton = toolbar.querySelector('[data-map-mode="volume"]');
  const towerButton = toolbar.querySelector('[data-map-mode="towers"]');
  let mode = swing?.active ? 'swing' : 'boundaries';
  let areas = [];
  let symbols = [];
  let selectedId = '';

  function setSwingYears(from,to) {
    fromPicker.value = from;
    toPicker.value = to;
  }
  if (swing) {
    const years = swing.years;
    fromPicker.append(...years.slice(0,-1).map(year=>new Option(year,year)));
    toPicker.append(...years.slice(1).map(year=>new Option(year,year)));
    setSwingYears(swing.from,swing.to);
    yearControls.addEventListener('change',event=>{
      let from = Number(fromPicker.value);
      let to = Number(toPicker.value);
      if (from>=to) {
        if (event.target===fromPicker) to = years[years.indexOf(from)+1];
        else from = years[years.indexOf(to)-1];
        setSwingYears(from,to);
      }
      swing.onChange(from,to);
    },{signal});
  }

  function select(id) {
    selectedId = id;
    picker.value = id || '';
    if (picker.selectedIndex < 0) picker.value = '';
    leader.setAttribute('hidden','');
    for (const {symbol} of symbols) {
      const active = symbol.dataset.id === id;
      symbol.classList.toggle('active',active);
      symbol.setAttribute('aria-pressed',active);
      if (active && symbol.classList.contains('map-vote-tower')) layer.append(symbol);
    }
    const selected = symbols.find(({symbol}) => symbol.dataset.id === id);
    if (!selected) return;
    const {center,x,y,radius} = selected;
    if (Math.hypot(x-center.x,y-center.y)<=radius) return;
    leader.setAttribute('x1',center.x);
    leader.setAttribute('y1',center.y);
    leader.setAttribute('x2',x);
    leader.setAttribute('y2',y);
    leader.removeAttribute('hidden');
  }

  function draw() {
    const bounds = outline.getBBox();
    const hasState = bounds.width>0 && bounds.height>0;
    const swinging = mode==='swing';
    const volumeMode = mode==='volume';
    const towerMode = mode==='towers';
    const votes = areas.filter(area=>area.votes>0);
    const source = swinging ? areas.filter(area=>Number.isFinite(area.change)) : votes;
    const symbolMode = hasState && (swinging || volumeMode || towerMode);
    const enabled = symbolMode && source.length>0;
    map.classList.toggle('map-show-symbols',symbolMode);
    map.classList.toggle('map-show-towers',hasState && towerMode);
    toolbar.hidden = !swing && !symbolMode && !votes.length;
    toolbar.classList.toggle('show-swing-controls',swinging);
    volumeButton.disabled = !votes.length && !volumeMode;
    towerButton.disabled = !votes.length && !towerMode;
    if (swing) {
      yearControls.hidden = !swinging;
      swingLegend.hidden = !swinging || !hasState;
    }
    layer.setAttribute('aria-label',towerMode ? 'Vote towers by reporting area' : swinging ? 'Swing by reporting area' : 'Vote volume by reporting area');
    if (towerMode) layer.removeAttribute('clip-path');
    else layer.setAttribute('clip-path',districts.parentElement.getAttribute('clip-path'));
    layer.toggleAttribute('hidden',!enabled);
    if (enabled) districts.setAttribute('aria-hidden','true');
    else districts.removeAttribute('aria-hidden');
    for (const shape of districts.querySelectorAll('[data-id]')) {
      if (enabled && !Object.hasOwn(shape.dataset,'boundaryTab')) {
        shape.dataset.boundaryTab = shape.getAttribute('tabindex') ?? '';
        shape.removeAttribute('tabindex');
      } else if (!enabled && Object.hasOwn(shape.dataset,'boundaryTab')) {
        if (shape.dataset.boundaryTab) shape.setAttribute('tabindex',shape.dataset.boundaryTab);
        delete shape.dataset.boundaryTab;
      }
    }
    buttons.forEach(button => button.setAttribute('aria-pressed',button.dataset.mapMode === mode));
    key.hidden = !enabled || !volumeMode;
    towerKey.hidden = !enabled || !towerMode;
    if (enabled && towerMode) towerKey.textContent = 'Height = votes · Tallest = '+number.format(Math.max(...votes.map(area=>area.votes)))+' votes';
    picker.hidden = !enabled;
    const matrix = enabled && districts.transform.baseVal.getItem(0).matrix;
    const ordered = [...source].sort((a,b)=>swinging ? Math.abs(b.change)-Math.abs(a.change) : b.votes-a.votes);
    // Use the final state camera, so changing states does not inherit the previous zoom.
    const aspect = map.clientWidth/map.clientHeight || 1.6;
    const cameraWidth = Math.max(bounds.width*1.46,bounds.height*aspect*1.46);
    const unitsPerPixel = cameraWidth/Math.max(1,map.clientWidth);
    const largestRadius = (swinging ? 25 : 28)*unitsPerPixel;
    const centered = enabled ? ordered.map(area => ({
      ...area,center:countyCenter(area.path).matrixTransform(matrix),
      size:swinging ? .36+.64*swingStrength(area.change) : Math.sqrt(area.votes/ordered[0].votes),
    })) : [];
    const positions = !enabled ? [] : towerMode ? placeVoteTowers(centered,bounds,map)
      : placeSymbols(centered,bounds,outline,largestRadius);
    symbols = positions.map((position,index) => {
      const {path,votes,change,x,y,radius,center} = position;
      const symbol = towerMode ? voteTower(position) : swinging ? swingMark(x,y,radius,change) : document.createElementNS(svg,'circle');
      for (const {name,value} of path.attributes) {
        if (name.startsWith('data-') && name !== 'data-boundary-tab') symbol.setAttribute(name,value);
      }
      const county = path.dataset.name;
      const borough = boroughs[path.dataset.id];
      const name = borough ? borough+' · '+county : county;
      let label;
      if (swinging) label = name+' · '+swingLabel(change);
      else {
        if (!towerMode) {
          symbol.setAttribute('cx',x);
          symbol.setAttribute('cy',y);
          symbol.setAttribute('r',radius);
          symbol.setAttribute('fill',path.getAttribute('fill'));
        }
        const voteLabel = number.format(votes)+' votes';
        label = [borough,path.getAttribute('aria-label')].filter(Boolean).join(' · ');
        if (!label.includes(voteLabel)) label += ' · '+voteLabel;
      }
      symbol.setAttribute('class',towerMode ? 'geo map-vote-tower' : swinging ? 'geo map-swing-mark' : 'geo map-volume-circle');
      symbol.setAttribute('role','button');
      symbol.setAttribute('tabindex','0');
      symbol.setAttribute('aria-label',label);
      symbol.style.setProperty('--volume-delay',Math.min(index,20)*12+'ms');
      return {symbol,center,x,y,radius,borough,name};
    });
    layer.replaceChildren(leader,...symbols.map(({symbol}) => symbol));
    const placeholder = new Option('Find a county or area','');
    placeholder.disabled = true;
    picker.replaceChildren(placeholder);
    const sorted = [...symbols].sort((a,b)=>a.name.localeCompare(b.name));
    const nyc = sorted.filter(area=>area.borough);
    if (nyc.length) {
      const group = document.createElement('optgroup');
      group.label = 'New York City boroughs';
      group.append(...nyc.map(({symbol,name})=>new Option(name,symbol.dataset.id)));
      picker.append(group);
    }
    picker.append(...sorted.filter(area=>!area.borough).map(({symbol,name})=>new Option(name,symbol.dataset.id)));
    select(selectedId);
  }

  picker.addEventListener('change',() => {
    const selected = symbols.find(({symbol}) => symbol.dataset.id === picker.value);
    if (!map.inert) selected?.symbol.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  },{signal});
  toolbar.addEventListener('click',event => {
    const button = event.target.closest('[data-map-mode]');
    if (!button || button.dataset.mapMode === mode || map.inert) return;
    const wasSwing = mode==='swing';
    mode = button.dataset.mapMode;
    draw();
    if (wasSwing!==(mode==='swing')) {
      swing.onChange(mode==='swing' ? Number(fromPicker.value) : null, Number(toPicker.value));
    }
  },{signal});
  return {
    bounds(id) {
      if (layer.hasAttribute('hidden')) return null;
      return symbols.find(({symbol})=>symbol.dataset.id===id)?.symbol.getBBox() || null;
    },
    select,
    setSwingYears:swing ? setSwingYears : undefined,
    update() {
      areas = [...districts.querySelectorAll('path[data-votes][role="button"]')]
        .map(path => ({path,votes:Number(path.dataset.votes),change:Number(path.dataset.swing)}));
      draw();
    },
  };
}
