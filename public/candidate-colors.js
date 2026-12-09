const tones={D:['#369eea','#40bfea','#2460c4','#72bde6'],R:['#ed5969','#f78387','#c92f44','#ffb0b5'],O:['#ad86e8','#dfb74c','#55c7ad','#e582b4','#7ba2e5']};
export const candidateKey=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,'');
export function candidateColor(race,name,party='O') {
  const names=(race?.candidates || []).filter(c=>c[1]===party).map(c=>candidateKey(c[0]));
  const key=candidateKey(name);
  const known=names.indexOf(key);
  const index=known>=0 ? known : [...key].reduce((sum,c)=>sum+c.charCodeAt(0),0);
  return (tones[party] || tones.O)[index%((tones[party] || tones.O).length)];
}
export function shadeCandidate(color,margin=0) {
  const rgb=color.match(/\w\w/g).map(v=>parseInt(v,16));
  const amount=margin<5 ? .62 : margin<15 ? .32 : margin<30 ? 0 : -.24;
  return '#'+rgb.map(v=>Math.round(amount>=0 ? v+(255-v)*amount : v*(1+amount)).toString(16).padStart(2,'0')).join('');
}
export function countyCandidates(race,id) {
  if (race?.countyCandidates?.[id]) return race.countyCandidates[id].map(([name,party,label,votes])=>({name,party,label,votes})).sort((a,b)=>b.votes-a.votes);
  return (race?.counties?.[id] || []).map((votes,i)=>{
    const party=['R','D','O'][i];
    const matches=party==='O'&&race?.countyOtherGrouped ? [] : (race?.candidates || []).filter(c=>c[1]===party && !c[4]);
    return matches.length===1 ? {name:matches[0][0],party,label:matches[0][2],votes} : {name:party==='D' ? 'Democratic total (not itemized)' : party==='R' ? 'Republican total (not itemized)' : 'Other candidates (not itemized)',party,label:'Candidate detail unavailable in this source',votes,grouped:true};
  }).filter(c=>c.votes>0).sort((a,b)=>b.votes-a.votes);
}
