const legacy = new URLSearchParams(location.search);
if (['year','state','area'].some(key=>legacy.has(key))) {
  location.replace('./president.html'+location.search+location.hash);
} else {
  import('./map-view.js').then(({drawStateLabels,marginFill})=>Promise.all([
    'states','state-labels','2024-state',
  ].map(file=>fetch('./data/'+file+'.json').then(response=>{
    if (!response.ok) throw new Error('Map data unavailable');
    return response.json();
  }))).then(([states,labels,votes])=>{
    const map = document.querySelector('#home-map');
    const svg = 'http://www.w3.org/2000/svg';
    for (const [id,[,,outline]] of Object.entries(states)) {
      const path = document.createElementNS(svg,'path');
      const [rep,dem,total] = votes[id];
      path.setAttribute('d',outline);
      path.setAttribute('fill',marginFill(rep===dem ? '' : rep>dem ? 'rep' : 'dem',total ? Math.abs(rep-dem)/total*100 : 0));
      map.append(path);
    }
    drawStateLabels(map,states,labels);
  })).catch(()=>{});
}
