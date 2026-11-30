import {voteRows} from './election-results.js';
import {marginFill} from './map-view.js?v=20261122';
import {addDistrictMapControls} from './district-map-controls.js';

const finder = 'https://app.leg.wa.gov/districtfinder/';
const directory = 'https://leg.wa.gov/legislators/?activeView=DistrictsAndCounties';
const filing = 'https://www.sos.wa.gov/elections/candidates/filing-resources/file-office';
const filingFaq = 'https://www.sos.wa.gov/elections/candidates/frequently-asked-questions/candidate-filing-frequently-asked-questions';
const boundaries = 'https://services.arcgis.com/bCYnGqM4FMTBSjd1/arcgis/rest/services/Washington_State_Legislative_Districts_2024/FeatureServer';
const noContest = '#343d56';
const office = position => position ? 'State House · Position ' + position : 'State Senate';
const partyLabel = {dem:'Democratic',rep:'Republican',other:'Other'};
// Keep previously shared regional links usable.
const legacyRegions = {
  seattle:[216,161,168], tacoma:[201,261,156],
  spokane:[762,174,138], vancouver:[174,500,144],
};
const number = new Intl.NumberFormat('en-US');
const isWriteIn = candidate => /^write.ins?$/i.test(candidate.name);
const partyKey = party => /democrat/i.test(party) ? 'dem' : /republican|gop/i.test(party) ? 'rep' : 'other';

function raceColor(race) {
  const [winner, runnerUp] = race.candidates.filter(candidate => !isWriteIn(candidate));
  const party = partyKey(winner.party);
  const margin = runnerUp ? winner.share - runnerUp.share : Infinity;
  return {party, margin, fill:marginFill(party,margin)};
}

export function createWashingtonMap(root,{params,escapeText,onChange}) {
  let legacyRegion = Object.hasOwn(legacyRegions,params.get('region')) ? params.get('region') : null;
  let camera;
  let mapLabels;
  let chamber = params.get('mapChamber') === 'senate' ? 'senate' : 'house';
  let district = Number(params.get('district')) || null;
  if (!Number.isInteger(district) || district < 1 || district > 49) district = null;
  let loading;
  let atlas;
  let racesByDistrict;
  let map;
  let detail;
  let picker;
  let paths;

  const districtRaces = id => racesByDistrict.get(id)?.filter(race => race.chamber === chamber) || [];

  function resultCard(race) {
    const [winner, runnerUp] = race.candidates.filter(candidate => !isWriteIn(candidate));
    const margin = runnerUp ? (winner.share - runnerUp.share).toFixed(2) + ' pt lead' : 'Unopposed';
    const total = race.candidates.reduce((sum, candidate) => sum + candidate.votes,0);
    const candidates = race.candidates.map(candidate => ({
      ...candidate,name:isWriteIn(candidate) ? 'Write-ins' : candidate.name,label:candidate.party,
      party:partyKey(candidate.party),winner:candidate === winner,
    }));
    return `<article class="wa-result returns-inline"><header><h4>${office(race.position)}</h4><span class="wa-margin ${partyKey(winner.party)}">${margin}</span></header>
      ${voteRows(candidates)}
      <footer><span>${number.format(total)} total votes</span><a href="${escapeText(race.source)}">Official returns ↗</a></footer></article>`;
  }

  function positionDistrictLabels() {
    const {x,y,width,height} = map.viewBox.baseVal;
    const scale = Math.min(map.clientWidth/width,map.clientHeight/height);
    if (!scale) return;
    const fontSize = width >= 700 ? 12 : 14;
    const placed = [];
    for (const {path,bounds} of mapLabels) {
      const onMap = bounds.x < x+width && bounds.x+bounds.width > x && bounds.y < y+height && bounds.y+bounds.height > y;
      path.setAttribute('tabindex',onMap ? '0' : '-1');
      path.toggleAttribute('aria-hidden',!onMap);
    }
    const ordered = district ? [mapLabels.find(label => label.id === district), ...mapLabels.filter(label => label.id !== district)] : mapLabels;
    for (const {id, label, cx, cy, area} of ordered) {
      const px = (cx-x)*scale;
      const py = (cy-y)*scale;
      const onMap = px >= 13 && px <= width*scale-13 && py >= 10 && py <= height*scale-10;
      const enoughRoom = id === district || area*scale**2 >= 90;
      const clear = placed.every(([left,top]) => Math.abs(px-left) >= 24 || Math.abs(py-top) >= 17);
      const visible = onMap && enoughRoom && clear;
      label.toggleAttribute('hidden',!visible);
      if (!visible) continue;
      placed.push([px,py]);
      label.setAttribute('font-size',fontSize/scale);
      label.setAttribute('stroke-width',2.6/scale);
    }
  }

  function drawChamber() {
    const patterns = [];
    for (const path of paths) {
      const id = Number(path.dataset.district);
      const races = districtRaces(id);
      const colors = races.map(raceColor).sort((a,b) => a.margin - b.margin);
      let fill = colors[0]?.fill || noContest;
      const split = colors.length === 2 && colors[0].party !== colors[1].party;
      if (split) {
        patterns.push(`<pattern id="wa-split-${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="${fill}"/><rect width="4.5" height="9" fill="${colors[1].fill}"/></pattern>`);
        fill = `url(#wa-split-${id})`;
      }
      path.setAttribute('fill',fill);
      const result = !colors.length ? 'Not on the 2024 ballot' : split ? 'Split House wins' : partyLabel[colors[0].party] + ' ' + (colors.length === 1 ? 'win' : 'wins');
      path.setAttribute('aria-label',`District ${id}, ${result}`);
      path.querySelector('title').textContent = `District ${id} · ${result}`;
    }
    map.querySelector('defs').innerHTML = patterns.join('');
    root.querySelectorAll('[data-wa-chamber]').forEach(button =>
      button.setAttribute('aria-pressed',button.dataset.waChamber === chamber));
    root.querySelector('[data-wa-coverage]').textContent = chamber === 'house'
      ? '98 House races' : '25 Senate races';
    root.querySelector('[data-wa-split]').hidden = chamber !== 'house';
    root.querySelector('[data-wa-no-contest]').hidden = chamber !== 'senate';
    renderDistrict();
  }

  function renderDistrict() {
    picker.value = district ?? '';
    for (const path of paths) path.setAttribute('aria-pressed',Number(path.dataset.district) === district);
    const outline = map.querySelector('use');
    if (district) outline.setAttribute('href',`#wa-district-${district}`);
    else outline.removeAttribute('href');
    positionDistrictLabels();
    const selected = atlas.districts[district];
    const jump = root.querySelector('[data-wa-results-link]');
    jump.hidden = !selected;
    jump.textContent = selected ? `District ${district} results ↓` : '';
    const civicOpen = detail.querySelector('.wa-civic')?.open;
    if (!selected) {
      detail.innerHTML = `<div class="wa-detail-intro"><h3 id="wa-district-results" tabindex="-1">Explore a district</h3><p>Choose a district on the map or from the list to see its results and legislators.</p></div>`;
      return;
    }
    const results = districtRaces(district).map(resultCard).join('');
    const rosterDate = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(atlas.rosterDate));
    const positions = chamber === 'house' ? [1,2] : [0];
    const members = positions.map(position => {
      const member = selected.members.find(item => item.position === position);
      return `<li><span><b>${member ? escapeText(member.name) : 'See official roster'}</b><small>${office(position)}${member ? ' · '+escapeText(member.party) : ''}</small></span>${member ? `<a href="https://leg.wa.gov${escapeText(member.profile)}">Contact ↗</a>` : ''}</li>`;
    }).join('');
    detail.innerHTML = `<div class="wa-detail-intro returns-enter"><div><h3 id="wa-district-results" tabindex="-1">District ${district}</h3>
        <p>2024 ${chamber === 'house' ? 'State House' : 'State Senate'} results</p></div></div>
      <div class="wa-district-returns" aria-label="Election results">
        ${results || '<div class="wa-no-race"><strong>Not on the 2024 ballot</strong><p>This Senate seat had no race in the 2024 general election.</p></div>'}</div>
      <details class="wa-civic"${civicOpen ? ' open' : ''}><summary>Legislators &amp; running for office</summary>
      <div class="wa-detail-block"><h4>Current legislators</h4><p class="wa-roster-date">Directory checked ${rosterDate}</p>
        <ul class="wa-members">${members}</ul>
        <a href="${finder}displaydistrict/${district}">All District ${district} legislators and contact options ↗</a></div>
      <div class="wa-detail-block"><h4>Run for office</h4>
        <p>${chamber === 'house' ? 'State House Positions 1 and 2' : 'State Senate'} · District ${district}</p>
        <p>Check eligibility, filing fees and the next filing window with the Washington Secretary of State.</p>
        <div class="wa-resource-links"><a href="${filing}">How to file ↗</a><a href="${filingFaq}">Candidate filing FAQ ↗</a></div></div></details>`;
  }

  function selectDistrict(id) {
    district = id;
    renderDistrict();
    onChange();
  }

  function mount() {
    const entries = Object.entries(atlas.districts);
    const overview = atlas.viewBox.split(' ').map(Number);
    root.innerHTML = `<div class="card wa-map-card">
      <header class="wa-map-header">
        <div><h2>Washington districts</h2><p>2024 general election · <span data-wa-coverage></span></p></div>
        <div class="wa-map-controls">
          <div class="toggle" role="group" aria-label="District map chamber"><button type="button" data-wa-chamber="house">State House</button><button type="button" data-wa-chamber="senate">State Senate</button></div>
          <select id="wa-district-select" aria-label="Select a district"><option value="">Find a district</option>
            ${entries.map(([id]) => `<option value="${id}">District ${id}</option>`).join('')}</select>
        </div>
      </header>
      <div class="wa-map-grid"><div class="wa-map-visual">
        <div class="wa-map-stage">
        <svg viewBox="${atlas.viewBox}" role="group" tabindex="0" aria-label="Interactive Washington district map" aria-describedby="wa-map-help">
          <defs></defs>
          ${entries.map(([id,shape]) => `<path id="wa-district-${id}" data-district="${id}" d="${shape.path}" fill-rule="evenodd" role="button" tabindex="0"><title></title></path>`).join('')}
          <use class="wa-map-outline" aria-hidden="true"></use>
          <g class="wa-map-labels" aria-hidden="true">${entries.map(([id,{label:[x,y]}]) => `<text data-wa-label="${id}" x="${x}" y="${y}">${id}</text>`).join('')}</g>
        </svg>
        <div class="wa-map-tools" role="group" aria-label="Map zoom">
          <button type="button" data-map-action="in" aria-label="Zoom in" title="Zoom in">+</button>
          <button type="button" data-map-action="out" aria-label="Zoom out" title="Zoom out">−</button>
          <button type="button" data-map-action="reset" aria-label="Reset map view" title="Reset map view">↺</button>
        </div></div>
        <div class="wa-map-meta">
          <div class="wa-map-legend" aria-label="Map legend"><span><i class="wa-key dem"></i>Democratic</span><span><i class="wa-key rep"></i>Republican</span>
            <span data-wa-split><i class="wa-key split"></i>Split House wins</span>
            <span data-wa-no-contest><i class="wa-key no-contest"></i>Off ballot</span></div>
          <p id="wa-map-help" class="wa-map-note">Drag to move · Pinch or use + and − to zoom</p>
          <a class="wa-address" href="${finder}">Find by address ↗</a>
          <button type="button" class="wa-results-link" data-wa-results-link hidden></button>
        </div>
      </div><aside class="wa-map-detail" aria-label="Selected district"></aside></div>
      <details class="wa-map-sources"><summary>Map sources and colors</summary><p>Darker colors show larger winning margins. For House districts won by one party, the shade shows its closer race. Unopposed wins use the darkest shade.</p>
        <div><a href="${boundaries}">District boundaries ↗</a><a href="https://results.vote.wa.gov/results/20241105/Legislative.html">Official election returns ↗</a><a href="${directory}">Legislator directory ↗</a></div></details>
    </div>`;
    map = root.querySelector('svg');
    detail = root.querySelector('.wa-map-detail');
    picker = root.querySelector('#wa-district-select');
    paths = map.querySelectorAll('[data-district]');
    mapLabels = Array.from(paths,path => {
      const id = Number(path.dataset.district);
      const [cx,cy] = atlas.districts[id].label;
      const coordinates = [...atlas.districts[id].path.matchAll(/([\d.]+),([\d.]+)/g)];
      const xs = coordinates.map(point => Number(point[1]));
      const ys = coordinates.map(point => Number(point[2]));
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const bounds = {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y};
      return {id,cx,cy,path,bounds,area:bounds.width*bounds.height,label:map.querySelector(`[data-wa-label="${id}"]`)};
    }).sort((a,b) => b.area-a.area);
    camera = addDistrictMapControls(map,root.querySelector('.wa-map-tools'),overview,positionDistrictLabels,() => {
      if (!legacyRegion) return;
      legacyRegion = null;
      onChange();
    });
    root.querySelector('[data-wa-results-link]').addEventListener('click',() =>
      detail.querySelector('h3').focus());
    picker.addEventListener('change',() => {
      const id = Number(picker.value) || null;
      const selected = mapLabels.find(label => label.id === id);
      if (selected) {
        const {cx,cy,bounds} = selected;
        legacyRegion = null;
        camera.center(cx,cy,Math.min(overview[2],Math.max(145,bounds.width*1.6,bounds.height*2.4)));
      }
      selectDistrict(id);
    });
    map.addEventListener('click',event => {
      const path = event.target.closest('[data-district]');
      if (path) selectDistrict(Number(path.dataset.district));
    });
    map.addEventListener('keydown',event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const path = event.target.closest('[data-district]');
      if (!path) return;
      event.preventDefault();
      selectDistrict(Number(path.dataset.district));
    });
    root.querySelectorAll('[data-wa-chamber]').forEach(button => button.addEventListener('click',() => {
      chamber = button.dataset.waChamber;
      drawChamber();
      onChange();
    }));
    drawChamber();
    camera.draw(legacyRegions[legacyRegion] || overview);
  }

  return {
    show(races) {
      if (atlas || loading) return;
      root.innerHTML = '<p role="status">Loading district boundaries…</p>';
      racesByDistrict = new Map();
      for (const race of races) {
        if (!racesByDistrict.has(race.district)) racesByDistrict.set(race.district,[]);
        racesByDistrict.get(race.district).push(race);
      }
      loading = fetch('./data/wa-districts-2024.json').then(response => {
        if (!response.ok) throw new Error('District boundaries unavailable');
        return response.json();
      }).then(result => {
        atlas = result;
        mount();
      }).catch(error => {
        atlas = null;
        loading = null;
        root.innerHTML = '<p role="status">The district map could not load. <button type="button">Try again</button></p>';
        root.querySelector('button').addEventListener('click',() => this.show(races));
        console.error(error);
      });
    },
    writeParams(query) {
      if (chamber === 'senate') query.set('mapChamber','senate');
      if (district) query.set('district',district);
      if (legacyRegion) query.set('region',legacyRegion);
    },
  };
}
