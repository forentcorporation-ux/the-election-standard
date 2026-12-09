const parties = {D:'Democratic',R:'Republican'};
export function chamberControl(counts) {
  if (!counts) return null;
  const total=counts.reduce((sum,n)=>sum+n,0);
  if (counts[0]>total/2) return 'D';
  if (counts[1]>total/2) return 'R';
  return null;
}
export function governmentStatus(government,abbr) {
  if (abbr==='DC') return {title:'District government',tone:'neutral',description:'D.C. has a mayor and council rather than a governor and state legislature.'};
  if (abbr==='AK') return {title:'Coalition control not classified',tone:'neutral',description:'Party seat counts alone do not establish organizational control in Alaska. This archive does not assign a trifecta label.'};
  if (abbr==='NE') return {title:'Nonpartisan legislature',tone:'neutral',description:'Nebraska has one officially nonpartisan legislative chamber, so the usual two-chamber trifecta label does not apply.'};
  const {governor,chambers={}}=government || {};
  const controls=[governor?.party,chamberControl(chambers.house),chamberControl(chambers.senate)];
  if (controls.every(value=>value==='D') || controls.every(value=>value==='R')) {
    const party=controls[0];
    return {title:parties[party]+' trifecta',tone:party==='D' ? 'dem' : 'rep',description:(party==='D' ? 'Democrats' : 'Republicans')+' hold the governorship and majorities in both legislative chambers in this archived election snapshot.'};
  }
  if (controls.every(value=>['D','R'].includes(value))) return {title:'Divided government',tone:'split',description:'The governorship and legislative majorities are split between Democrats and Republicans in this archived election snapshot.'};
  return {title:'Control not determined',tone:'neutral',description:'The archive does not establish a single-party majority for every part of state government.'};
}
function node(tag,text,className) {
  const e=document.createElement(tag);e.textContent=text || '';if(className)e.className=className;return e;
}
export function renderGovernment(container,profile,abbr,links,currentGovernor) {
  const government=profile?.government;
  const status=governmentStatus(government,abbr);
  container.replaceChildren();container.hidden=false;
  container.className='state-government is-'+status.tone;
  snapshot(container,government,status);
  if (!government) return;
  const grid=node('div','','government-offices');
  const governor=currentGovernor || government.governor;
  const governorTone=governor?.party==='D' ? 'dem' : governor?.party==='R' ? 'rep' : 'neutral';
  const governorCard=node('a','','government-office government-governor tone-'+governorTone);
  governorCard.href=currentGovernor ? currentGovernor.biography : links.governor;
  const governorHead=node('div','','government-card-heading');
  governorHead.append(node('span',parties[governor?.party] || 'Independent / other','government-party-badge'));
  const spotlight=node('div','','government-governor-spotlight');
  const initials=governor?.name.trim().split(/\s+/).filter(Boolean).map(word=>word[0]);
  const monogram=node('span',initials?.length ? initials[0]+(initials.length>1 ? initials.at(-1) : '') : '—','government-monogram');
  monogram.setAttribute('aria-hidden','true');
  const person=node('div');
  person.append(node('strong',governor?.name || 'Winner unavailable','government-governor-name'),node('span',currentGovernor ? 'Meet the governor ↗' : 'Explore governor result →','government-card-action'));
  if (!currentGovernor) person.append(node('small',governor ? 'Elected '+governor.electionYear : 'No governor result in this archive','government-governor-date'));
  if (currentGovernor?.image) {
    const portrait=document.createElement('img');
    portrait.className='government-portrait';portrait.src=currentGovernor.image;
    portrait.alt=governor.name;portrait.width=64;portrait.height=64;portrait.loading='lazy';
    portrait.addEventListener('error',()=>portrait.replaceWith(monogram),{once:true});
    spotlight.append(portrait,person);
  } else spotlight.append(monogram,person);
  governorCard.append(spotlight,governorHead);
  if (abbr!=='DC' && governor) {
    grid.append(node('h3',currentGovernor ? 'Current governor' : 'Governor in this snapshot','government-section-heading'),governorCard);
  }
  const chambers=node('div','','government-legislature');
  for (const key of ['house','senate']) {
    const counts=government.chambers[key];if(!counts)continue;
    const party=chamberControl(counts);
    const tone=party==='D' ? 'dem' : party==='R' ? 'rep' : 'neutral';
    const total=counts.reduce((sum,n)=>sum+n,0);
    const majority=Math.floor(total/2)+1;
    const label=abbr==='NE' ? 'Unicameral legislature' : key==='senate' ? 'State Senate' : ['MD','VA','WV'].includes(abbr) ? 'House of Delegates' : abbr==='NJ' ? 'General Assembly' : ['CA','NV','NY','WI'].includes(abbr) ? 'State Assembly' : 'State House';
    const card=node('a','','government-office government-chamber tone-'+tone);
    const target=new URL(links.legislature);target.searchParams.set('chamber',key);
    card.href=target;
    const head=node('div','','government-card-heading');
    head.append(node('span',label,'government-office-label'),node('span',total+' seats','government-seat-total'));
    card.append(head,node('strong',party ? parties[party]+(abbr==='AK' ? ' seat majority' : ' majority') : abbr==='NE' ? 'Nonpartisan' : 'No party majority','government-majority-label'));
    const names=['Democratic','Republican',abbr==='NE' ? 'Nonpartisan' : 'Other','Vacant'];
    const colors=['dem','rep','other','vacant'];
    const values=node('div','','government-seat-values');
    for (let i=0;i<counts.length;i++) {
      if (!counts[i] && (i>1 || abbr==='NE')) continue;
      const item=node('span','','government-seat-stat seat-'+colors[i]);
      item.append(node('strong',String(counts[i]),'government-seat-value'),node('small',names[i],'government-seat-label'));
      values.append(item);
    }
    card.append(values);
    const track=node('div','','government-seat-bar');
    track.setAttribute('role','img');
    track.setAttribute('aria-label',label+': '+counts.map((n,i)=>n+' '+names[i]).join(', ')+'. '+majority+' seats for a majority.');
    const fill=node('div','','government-seat-fill');fill.setAttribute('aria-hidden','true');
    // Put Democrats on the left and Republicans on the right, with other and
    // vacant seats between them so the majority marker reads from either side.
    for (const i of [0,2,3,1]) {
      if (!counts[i]) continue;
      const segment=node('span','','government-seat-segment segment-'+colors[i]);
      segment.style.flexGrow=counts[i];fill.append(segment);
    }
    track.append(fill);
    if (total && abbr!=='NE') {
      const marker=node('i','','government-majority-marker');marker.setAttribute('aria-hidden','true');
      marker.style.left=(party==='R' ? (total-majority)/total*100 : majority/total*100)+'%';
      track.append(marker);
    }
    const foot=node('div','','government-chamber-footer');
    foot.append(node('small','Majority: '+majority+' seats'),node('span','Explore chamber →','government-card-action'));
    card.append(track,foot);chambers.append(card);
  }
  if (chambers.childElementCount) grid.append(node('h3','State legislature','government-section-heading'),chambers);
  container.append(grid);
  const note=node('small',currentGovernor ? 'Chamber control reflects the dated election snapshot above. Governor roster checked November 21, 2026. ' : 'Chamber control reflects the dated election snapshot above. ','government-note');
  if(currentGovernor) {
    const credit=node('a','Portrait source ↗');credit.href=currentGovernor.photoSource;
    note.append(credit);
  }
  container.append(note);
}

function snapshot(container,government,status) {
  const summary=node('div','','government-snapshot');
  const header=node('div','','government-snapshot-heading');
  header.append(node('span',government ? government.year+' ELECTION SNAPSHOT' : 'STATE GOVERNMENT','government-date'));
  if (government) header.append(node('span','Archived','government-archive-badge'));
  summary.append(header,node('h3',status.title));
  container.append(summary,node('p',status.description,'government-summary-note'));
}
