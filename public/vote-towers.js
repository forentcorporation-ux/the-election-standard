const svg = 'http://www.w3.org/2000/svg';

export function placeVoteTowers(areas,bounds,map) {
  const state = map.querySelector('.map-state-selected')?.dataset.id;
  const padding = ['06','48'].includes(state) ? 1.3 : 1.46;
  const aspect = map.clientWidth/map.clientHeight || 1.6;
  const cameraWidth = Math.max(bounds.width*padding,bounds.height*aspect*padding);
  const unit = cameraWidth/Math.max(1,map.clientWidth);
  const top = bounds.y+bounds.height/2-cameraWidth/aspect/2;
  const maxVotes = Math.max(...areas.map(area=>area.votes));
  let heightScale = (map.clientWidth<500 ? 66 : 100)*unit;
  for (const {center,votes} of areas) {
    heightScale = Math.min(heightScale,Math.max(unit,(center.y-top-10*unit))*maxVotes/votes);
  }
  const width = 4.6*unit;
  const depth = 2.2*unit;
  return areas.map(area => ({
    ...area,x:area.center.x,y:area.center.y,radius:width,
    towerHeight:heightScale*area.votes/maxVotes,width,depth,unit,
  })).sort((a,b)=>a.y-b.y || a.x-b.x);
}

export function voteTower({x,y,towerHeight,width,depth,unit,path}) {
  const group = document.createElementNS(svg,'g');
  group.style.setProperty('--tower-color',path.getAttribute('fill'));
  group.style.setProperty('--tower-x',x+'px');
  group.style.setProperty('--tower-y',y+'px');
  group.dataset.towerHeight = towerHeight;
  const left = x-width/2;
  const right = x+width/2;
  // A small pedestal keeps very low vote totals visible beneath the proportional column.
  const top = y-towerHeight-2*unit;
  const faces = [
    ['front',`M${left},${y}V${top}H${right}V${y}Z`],
    ['side',`M${right},${y}L${right+depth},${y-depth}V${top-depth}L${right},${top}Z`],
    ['cap',`M${left},${top}L${left+depth},${top-depth}H${right+depth}L${right},${top}Z`],
  ];
  const hit = document.createElementNS(svg,'rect');
  hit.setAttribute('x',x-5*unit);
  hit.setAttribute('y',top-depth-2*unit);
  hit.setAttribute('width',10*unit);
  hit.setAttribute('height',towerHeight+8*unit);
  hit.setAttribute('class','map-tower-hit');
  group.append(hit);
  for (const [face,d] of faces) {
    const panel = document.createElementNS(svg,'path');
    panel.setAttribute('d',d);
    panel.setAttribute('class','map-tower-'+face);
    group.append(panel);
  }
  return group;
}
