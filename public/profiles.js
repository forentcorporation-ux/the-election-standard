import {explorerUrl} from './explorer-nav.js?v=cleanup1';

let profileData;
export function loadProfileData() {
  profileData ??= Promise.all([
    read('overview/profiles'),read('ap-midterms-2026').then(data=>data.races).catch(()=>[]),
  ]);
  return profileData;
}
const years = [2004, 2008, 2012, 2016, 2020, 2024];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(url, text) {
  const anchor = element('a',text);
  anchor.href = url;
  return anchor;
}
async function read(file) {
  const response = await fetch('./data/'+file+'.json');
  if (!response.ok) throw new Error('Could not load profile data');
  return response.json();
}
function card(title, caption) {
  const node = element('section','','state-profile-block');
  if (caption) node.append(element('div',caption,'eyebrow'));
  node.append(element('h2',title));
  return node;
}
function chamberName(abbr,key) {
  if (abbr==='NE') return 'Unicameral Legislature';
  if (key==='senate') return 'State Senate';
  if (['CA','NV','NY','WI'].includes(abbr)) return 'State Assembly';
  if (['MD','VA','WV'].includes(abbr)) return 'House of Delegates';
  if (abbr==='NJ') return 'General Assembly';
  return 'State House';
}
function bar(parts) {
  const node = element('div','','profile-bar');
  node.setAttribute('aria-hidden','true');
  for (const [party,share] of parts) {
    const segment = element('span','',party);
    segment.style.flexGrow = share;
    node.append(segment);
  }
  return node;
}
export function renderStateProfile(container, code, states, profiles, section) {
  const [abbr] = states[code];
  const {elections,snapshot} = profiles[code];
  if (section === 'history') {
    const trend = card('Presidential voting trend','2004–2024 · SHARE OF ALL VOTES');
    for (const year of years) {
      const data = elections[year]?.president;
      if (!data || !data[2]) continue;
      const [rep,dem,total] = data;
      const row = element('div','','profile-row');
      const share = value => (value/total*100).toFixed(1)+'%';
      row.append(link(explorerUrl('president',code,year),String(year)),
        bar([['dem',dem],['rep',rep],['other',Math.max(0,total-rep-dem)]]),
        element('span','D '+share(dem)+' · R '+share(rep)));
      trend.append(row);
    }

    const historyCard = card('Recent election results','LATEST AVAILABLE BY OFFICE');
    const offices = [
      ['governor','Governor',winner=>winner+' won'],
      ['senate','U.S. Senate',races=>races.map(([candidate,,special,round]) =>
        candidate+(round==='First round' ? ' led in the first round' : ' won')+(special ? ' (special election)' : '')).join(' · ')],
      ['house','U.S. House',({D,R,O})=>D+' Democratic · '+R+' Republican'+(O ? ' · '+O+' other' : '')+' seats won'],
    ];
    for (const [office,label,summary] of offices) {
      const latest = Object.keys(elections).reverse().find(y=>elections[y][office]);
      if (!latest) continue;
      const row = link(explorerUrl(office,code,Number(latest)),label+' · '+latest+' ↗');
      row.className = 'overview-race';
      row.append(element('span',summary(elections[latest][office])));
      historyCard.append(row);
    }
    if (!historyCard.querySelector('a')) historyCard.append(element('p','No governor or congressional races are in this archive for this district.'));

    container.replaceChildren(trend,historyCard);
    return;
  }

  const chambers = card('State legislature',snapshot ? snapshot.year+' · ARCHIVED CHAMBER SNAPSHOT' : 'CHAMBER MAKEUP');
  if (snapshot) {
    for (const key of ['house','senate']) {
      const counts = snapshot.chambers[key];
      if (!counts) continue;
      const label = chamberName(abbr,key);
      const names = ['Democratic','Republican',abbr==='NE' ? 'Nonpartisan' : 'Other / unresolved','Vacant'];
      const parties = ['dem','rep','other','vacant'];
      const row = element('div','','profile-chamber');
      row.append(element('strong',label),bar(counts.map((count,i)=>[parties[i],count])),
        element('span',counts.map((count,i)=>count ? count+' '+names[i] : '').filter(Boolean).join(' · ')));
      chambers.append(row);
    }
    chambers.append(link(explorerUrl('legislature',abbr,snapshot.year),'Open chamber graphics and races ↗'));
  } else {
    chambers.append(element('p','No state legislature snapshot is available for this district.'));
  }
  container.replaceChildren(chambers);
}
