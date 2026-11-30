import {createMapMotion} from './map-view.js?v=20261122';

export function addDistrictMapControls(map, tools, overview, updateLabels, onMove) {
  const [left,top,fullWidth,fullHeight] = overview;
  const minWidth = fullWidth / 14;
  const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
  const camera = () => {
    const {x,y,width,height} = map.viewBox.baseVal;
    return [x,y,width,height];
  };
  const zoomIn = tools.querySelector('[data-map-action="in"]');
  const zoomOut = tools.querySelector('[data-map-action="out"]');
  const move = createMapMotion(map,() => {
    updateLabels();
    const width = camera()[2];
    zoomIn.setAttribute('aria-disabled',width <= minWidth + .1);
    zoomOut.setAttribute('aria-disabled',width >= fullWidth - .1);
  });
  let target = overview;
  const pointers = new Map();
  let gesture;
  let didDrag = false;

  function draw([x,y,width],animate = false) {
    const w = clamp(width,minWidth,fullWidth);
    const h = w * fullHeight / fullWidth;
    target = [clamp(x,left,left+fullWidth-w),clamp(y,top,top+fullHeight-h),w,h];
    return move(target,animate);
  }

  function zoom(factor) {
    const [x,y,w,h] = target;
    const width = clamp(w*factor,minWidth,fullWidth);
    draw([x+(w-width)/2,y+(h-width*fullHeight/fullWidth)/2,width],true);
    onMove();
  }

  function center(x,y,width,animate = true) {
    return draw([x-width/2,y-width*fullHeight/fullWidth/2,width],animate);
  }

  function measure() {
    const [first,second] = pointers.values();
    return second
      ? {x:(first.x+second.x)/2,y:(first.y+second.y)/2,distance:Math.hypot(first.x-second.x,first.y-second.y)}
      : {...first,distance:0};
  }

  function startGesture() {
    const [x,y,width,height] = camera();
    const bounds = map.getBoundingClientRect();
    const scale = Math.min(bounds.width/width,bounds.height/height);
    const point = measure();
    const offsetX = bounds.left + (bounds.width-width*scale)/2;
    const offsetY = bounds.top + (bounds.height-height*scale)/2;
    gesture = {point,width,scale,offsetX,offsetY,anchorX:x+(point.x-offsetX)/scale,anchorY:y+(point.y-offsetY)/scale};
  }

  map.addEventListener('pointerdown',event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) didDrag = false;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if (pointers.size === 2) {
      didDrag = true;
      draw(camera());
      onMove();
    }
    startGesture();
  });
  map.addEventListener('pointermove',event => {
    if (!pointers.has(event.pointerId)) return;
    const pointer = pointers.get(event.pointerId);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const point = measure();
    if (!didDrag && Math.hypot(point.x-gesture.point.x,point.y-gesture.point.y) < 5) return;
    if (!didDrag) onMove();
    didDrag = true;
    for (const id of pointers.keys()) {
      if (!map.hasPointerCapture(id)) map.setPointerCapture(id);
    }
    map.classList.add('is-dragging');
    const width = clamp(gesture.point.distance ? gesture.width*gesture.point.distance/Math.max(point.distance,1) : gesture.width,minWidth,fullWidth);
    const scale = gesture.scale*gesture.width/width;
    draw([gesture.anchorX-(point.x-gesture.offsetX)/scale,gesture.anchorY-(point.y-gesture.offsetY)/scale,width]);
  });

  function endPointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size) startGesture();
    else map.classList.remove('is-dragging');
  }
  map.addEventListener('pointerup',endPointer);
  map.addEventListener('pointercancel',endPointer);
  map.addEventListener('lostpointercapture',endPointer);
  map.addEventListener('pointerleave',event => {
    if (!map.hasPointerCapture(event.pointerId)) endPointer(event);
  });
  map.addEventListener('click',event => {
    if (didDrag && event.detail) event.stopImmediatePropagation();
    didDrag = false;
  },true);

  tools.addEventListener('click',event => {
    const button = event.target.closest('[data-map-action]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    if (button.dataset.mapAction === 'reset') {
      draw(overview,true);
      onMove();
    } else zoom(button.dataset.mapAction === 'in' ? .68 : 1/.68);
  });

  map.addEventListener('keydown',event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['+','=','-'].includes(event.key)) {
      event.preventDefault();
      zoom(event.key === '-' ? 1/.68 : .68);
      return;
    }
    const [x,y,w,h] = target;
    const offsets = {ArrowLeft:[-w/6,0],ArrowRight:[w/6,0],ArrowUp:[0,-h/6],ArrowDown:[0,h/6]};
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    draw([x+offset[0],y+offset[1],w],true);
    onMove();
  });

  return {draw,center};
}
