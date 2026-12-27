import {addVoteVolume} from './vote-volume.js';

export const nationView = [-68,0,1040,625];
let cityData;
export function loadCities() {
  cityData ??= fetch('./data/map-cities.json').then(response => response.ok ? response.json() : null).catch(()=>null);
  return cityData;
}
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const colors = {
  rep:['#ffc2bd','#f58482','#ec5155','#b92938'],
  dem:['#b4e2ff','#73c4fa','#369eea','#1668ba'],
  other:['#e5d4ff','#c5a3f2','#a175d9','#774fb3'],
};
export function marginFill(party, margin = 0) {
  return colors[party]?.[margin < 5 ? 0 : margin < 15 ? 1 : margin < 30 ? 2 : 3] ?? '#354460';
}

export function fitBox(box, view, {minimum = 32,padding = 1.46,maximum = view[2]} = {}) {
  const ratio = view[2]/view[3];
  const width = Math.min(maximum,Math.max(minimum,box.width*padding,box.height*ratio*padding));
  const height = width/ratio;
  return [box.x+(box.width-width)/2,box.y+(box.height-height)/2,width,height];
}

export function createMapMotion(map, updateLabels = positionLabels, signal) {
  let frame;
  let finish;
  const observer = new ResizeObserver(()=>updateLabels(map));
  observer.observe(map);
  signal?.addEventListener('abort',() => {observer.disconnect(); cancelAnimationFrame(frame); finish?.();},{once:true});
  const draw = view => {
    map.setAttribute('viewBox',view.join(' '));
    updateLabels(map);
  };
  return (target,animate = true,duration = 460) => {
    cancelAnimationFrame(frame);
    finish?.();
    finish = null;
    const {x,y,width,height} = map.viewBox.baseVal;
    if (!animate || reducedMotion.matches || !width) {
      draw(target);
      return Promise.resolve();
    }
    const start = [x,y,width,height];
    const began = performance.now();
    return new Promise(resolve => {
      finish = resolve;
      const step = now => {
        const progress = Math.min((now-began)/duration,1);
        const eased = progress<.5 ? 4*progress**3 : 1-(-2*progress+2)**3/2;
        draw(start.map((value,i) => value+(target[i]-value)*eased));
        if (progress < 1) frame = requestAnimationFrame(step);
        else { finish = null; resolve(); }
      };
      frame = requestAnimationFrame(step);
    });
  };
}

export function drawStateLabels(map,states,stateLabels) {
  const callouts = {RI:[932,184],DE:[890,266],DC:[888,286]};
  const svg = 'http://www.w3.org/2000/svg';
  for (const [id,[abbr]] of Object.entries(states)) {
    const [x,y,clearance] = stateLabels[id];
    const position = callouts[abbr];
    if (position) {
      const line = document.createElementNS(svg,'line');
      line.setAttribute('class','state-leader');
      line.dataset.labelState = id;
      line.setAttribute('x1',x);
      line.setAttribute('y1',y);
      line.setAttribute('x2',position[0]-10);
      line.setAttribute('y2',position[1]);
      map.append(line);
    }
    const label = document.createElementNS(svg,'text');
    label.setAttribute('class','statelabel');
    label.setAttribute('x',position?.[0] ?? x);
    label.setAttribute('y',position?.[1] ?? y);
    label.dataset.labelState = id;
    label.dataset.size = position ? 12 : Math.min(15,clearance*1.4);
    label.setAttribute('font-size',label.dataset.size);
    label.setAttribute('aria-hidden','true');
    label.textContent = abbr;
    map.append(label);
  }
}

const svg = 'http://www.w3.org/2000/svg';
const cityLayers = new WeakMap();

function project([a,b,c,d,e,f],x,y) {
  return [a*x+c*y+e,b*x+d*y+f];
}

function drawCities(map, rows, matrix) {
  if (!rows?.length) return;
  const group = document.createElementNS(svg,'g');
  group.setAttribute('class','map-cities');
  group.setAttribute('aria-hidden','true');
  const markers = rows.map(([name,u,v]) => {
    const [x,y] = project(matrix,u,v);
    const marker = document.createElementNS(svg,'g');
    const dot = document.createElementNS(svg,'circle');
    dot.setAttribute('r',3.2);
    const label = document.createElementNS(svg,'text');
    label.textContent = name;
    marker.append(dot,label);
    group.append(marker);
    return {marker,label,name,x,y};
  });
  map.insertBefore(group,map.querySelector('.map-volume-circles'));
  cityLayers.set(map,{group,markers});
  positionLabels(map);
}

function positionLabels(map) {
  const view = map.viewBox.baseVal;
  if (!view.width || !view.height) return;
  const scale = Math.min(map.clientWidth/view.width,map.clientHeight/view.height);
  if (!scale) return;
  for (const label of map.querySelectorAll('.statelabel')) {
    label.setAttribute('font-size',Math.min(Number(label.dataset.size),16/scale));
    label.style.strokeWidth=(2/scale)+'px';
  }
  const layer = cityLayers.get(map);
  if (!layer || layer.group.parentNode !== map) return;
  const {markers} = layer;
  const size = 12;
  const width = view.width*scale;
  const height = view.height*scale;
  const placed = [];
  for (const {marker,label,name,x,y} of markers) {
    const px = (x-view.x)*scale;
    const py = (y-view.y)*scale;
    const labelWidth = name.length*size*.59;
    const candidates = [
      {onLeft:false,bounds:[px-4,py-9,px+labelWidth+8,py+9]},
      {onLeft:true,bounds:[px-labelWidth-8,py-9,px+4,py+9]},
    ];
    const placement = py>=12 && py<=height-12 && candidates.find(({bounds:[left,top,right,bottom]}) =>
      left>=4 && right<=width-4 && !placed.some(([a,b,c,d])=>left<c && right>a && top<d && bottom>b));
    marker.style.display = placement ? '' : 'none';
    if (!placement) continue;
    const {onLeft,bounds} = placement;
    placed.push(bounds);
    marker.setAttribute('transform',`translate(${x} ${y}) scale(${1/scale})`);
    label.setAttribute('font-size',size);
    label.setAttribute('x',onLeft ? -7 : 7);
    label.setAttribute('text-anchor',onLeft ? 'end' : 'start');
  }
}

let mapId = 0;
export function createElectionMap(map,{signal,zoomLocal = true, voteVolume = false,swing} = {}) {
  const context = document.createElementNS(svg,'g');
  context.classList.add('map-context');
  const detail = document.createElementNS(svg,'g');
  const districts = document.createElementNS(svg,'g');
  districts.classList.add('map-detail');
  const outline = document.createElementNS(svg,'path');
  outline.classList.add('map-state-outline');
  outline.setAttribute('fill-rule','evenodd');
  const clip = document.createElementNS(svg,'clipPath');
  clip.id = 'focused-state-clip-'+ ++mapId;
  const clipShape = document.createElementNS(svg,'path');
  clipShape.setAttribute('clip-rule','evenodd');
  clip.append(clipShape);
  detail.setAttribute('clip-path',`url(#${clip.id})`);
  detail.append(districts);
  map.append(clip,context,detail,outline);
  const volume = voteVolume ? addVoteVolume(map,districts,outline,signal,swing) : null;
  const setView = createMapMotion(map,positionLabels,signal);
  // A preprojected district atlas uses the same coordinates nationally
  // and locally. Its state groups provide bounds without a second projection.
  const identity = [1,0,0,1,0,0];
  let view = nationView;
  let year, state = '', matrix, localMarkup = '', camera, selected;

  function showContext(next) {
    selected = context.querySelector(`[data-id="${next}"]`);
    for (const path of context.querySelectorAll('[data-id]')) {
      const active = path===selected;
      path.classList.toggle('map-state-selected',active);
      if (path.tagName==='g') path.style.visibility = active ? 'hidden' : '';
      path.setAttribute('aria-pressed',active);
    }
    for (const label of context.querySelectorAll('[data-label-state]')) {
      label.style.display = label.dataset.labelState===next ? 'none' : '';
    }
    map.classList.toggle('map-has-state',Boolean(selected));
    const path = selected?.getAttribute('d') || '';
    outline.setAttribute('d',path);
    clipShape.setAttribute('d',path);
  }

  function cameraTo(view,animate,duration=420) {
    const key = view.join(' ');
    if (key!==camera) {
      camera = key;
      setView(view,animate,duration);
    }
    const [x,y,width,height] = view;
    for (const path of context.querySelectorAll('[data-id]')) {
      const box = path.getBBox();
      const visible = box.x+box.width>x && box.x<x+width && box.y+box.height>y && box.y<y+height;
      path.setAttribute('tabindex',visible && path!==selected ? 0 : -1);
    }
  }

  function focus(id='',animate=true,zoom=zoomLocal) {
    volume?.select(id);
    const ratio = map.clientWidth/map.clientHeight || nationView[2]/nationView[3];
    const homeHeight = Math.max(view[3],view[2]/ratio);
    const home = [view[0],view[1]+(view[3]-homeHeight)/2,view[2],homeHeight];
    if (!selected) {
      cameraTo(home,animate);
      return;
    }
    const viewport = [0,0,nationView[2],nationView[2]/ratio];
    const bounds = fitBox(selected.getBBox(),viewport,{padding:['06','48'].includes(state) ? 1.3 : 1.46});
    const active = id && districts.querySelector(`[data-id="${id}"]`);
    for (const shape of districts.querySelectorAll('[data-id]')) {
      shape.classList.toggle('active',shape===active);
      shape.setAttribute('aria-pressed',shape===active);
    }
    if (!active || !matrix) {
      cameraTo(bounds,animate);
      return;
    }
    active.parentNode.append(active);
    if (!zoom) {
      cameraTo(bounds,animate);
      return;
    }
    const {x,y,width,height} = active.getBBox();
    const corners = [[x,y],[x+width,y],[x,y+height],[x+width,y+height]].map(([u,v])=>project(matrix,u,v));
    const xs = corners.map(([u])=>u), ys = corners.map(([,v])=>v);
    const box = {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
    // Symbols can move away from their geographic anchors in dense counties.
    // Keep both the county and its visible symbol in the camera's focus.
    const symbol = volume?.bounds(id);
    const focusBox = symbol ? {
      x:Math.min(box.x,symbol.x),y:Math.min(box.y,symbol.y),
      width:Math.max(box.x+box.width,symbol.x+symbol.width)-Math.min(box.x,symbol.x),
      height:Math.max(box.y+box.height,symbol.y+symbol.height)-Math.min(box.y,symbol.y),
    } : box;
    // Leave neighboring counties on screen, with a consistent maximum zoom for
    // tiny urban counties. Interrupted moves start at the current camera frame.
    cameraTo(fitBox(focusBox,viewport,{minimum:bounds[2]*.24,padding:2.2,maximum:bounds[2]}),animate,620);
  }

  function move(next) {
    if (next===state || year===undefined) return;
    state = next;
    localMarkup = '';
    districts.replaceChildren();
    cityLayers.get(map)?.group.remove();
    showContext(state);
    volume?.update();
    focus();
  }

  function render({cycle,states,labels,national,local='',next='',cities,format,selected,atlasView=null}) {
    const initialized = year!==undefined;
    if (year!==cycle || Boolean(atlasView)!==(view!==nationView)) {
      view = atlasView || nationView;
      if (atlasView) detail.removeAttribute('clip-path');
      else detail.setAttribute('clip-path',`url(#${clip.id})`);
      year = cycle;
      context.innerHTML = national();
      for (const path of context.querySelectorAll('[data-id]')) path.dataset.level = 'state';
      if (!atlasView) drawStateLabels(context,states,labels);
    }
    const changed = next!==state;
    if (changed) move(next);
    else showContext(state);
    if (!initialized) camera = undefined;
    const transform = atlasView ? identity : cities?.transforms[state]?.[format];
    if (local!==localMarkup || changed || matrix!==transform) {
      localMarkup = local;
      matrix = transform;
      districts.setAttribute('transform',matrix ? `matrix(${matrix.join(' ')})` : '');
      districts.innerHTML = matrix ? local : '';
      volume?.update();
      cityLayers.get(map)?.group.remove();
      if (matrix && !atlasView) drawCities(map,cities.states[state]?.[format],matrix);
      if (local && !reducedMotion.matches) districts.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'});
    }
    focus(selected,initialized);
    positionLabels(map);
  }
  return {render,move,focus,setSwingYears:volume?.setSwingYears};
}
