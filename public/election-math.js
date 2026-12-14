// Non-candidate ballot categories must never be inferred from a substring of a name.
export function ballotCategory(name) {
  const label=String(name).trim().toLowerCase().replace(/\s+/g,' ');
  if (/^(?:blank(?: votes?)?|void(?: votes?)?|spoiled(?: ballots?)?|invalid(?: votes?| ballots?)?|overvotes?|undervotes?|unrecorded(?: ballots?)?)$/.test(label)) return 'excluded';
  if (/^(?:blank vote\/scattering|blank vote\/void vote\/scattering)$/.test(label)) return 'mixed';
  return null;
}
export const sumVotes=rows=>rows.reduce((n,c)=>n+(Number.isFinite(c[3])?c[3]:0),0);
export const percentageTotal=race=>race.ballotAccounting?.ambiguous ? null : race.total;
const grouped=name=>/^(?:write[- ]?ins?|scatter(?:ed|ing)?|others?|other candidates)$/i.test(name);
export function candidateMargin(race) {
  const rows=[...race.candidates].filter(c=>Number.isFinite(c[3])&&!ballotCategory(c[0])).sort((a,b)=>b[3]-a[3]);
  const [first,second]=rows;
  return first&&second&&!grouped(first[0])&&!grouped(second[0])&&percentageTotal(race)>0
    ? (first[3]-second[3])/percentageTotal(race)*100 : null;
}
export function ballotNote(race) {
  const b=race.ballotAccounting;
  if(!b)return '';
  const excluded=b.rows.map(r=>`${r[0]}: ${r[1].toLocaleString('en-US')}`).join('; ');
  return `Ballot accounting — ${excluded}. Original archive total including these categories: ${b.sourceTotal.toLocaleString('en-US')}. `+
    (b.ambiguous?'Mixed blank/scattered-write-in categories cannot be separated in this source. The displayed total contains itemized candidate votes only; percentages and margins are withheld.':'Blank, void and spoiled ballots are excluded from candidate vote shares and margins. Scattered write-in votes remain included.')+
    (b.unallocatedVotes?` Another ${b.unallocatedVotes.toLocaleString('en-US')} source votes are not itemized.`:'');
}
export function normalizeRace(original,correction) {
  const race=structuredClone(original);
  const rejected=race.candidates.filter(c=>ballotCategory(c[0]));
  if(rejected.length){
    const remainder=race.total-sumVotes(race.candidates);
    race.candidates=race.candidates.filter(c=>!ballotCategory(c[0]));
    race.ballotAccounting={sourceTotal:race.total,rows:rejected.map(c=>[c[0],c[3],ballotCategory(c[0])]),ambiguous:rejected.some(c=>ballotCategory(c[0])==='mixed'),unallocatedVotes:remainder};
    race.total-=sumVotes(rejected);
  }
  if(correction){
    for(const c of race.candidates)if(Object.hasOwn(correction.votes||{},c[0]))c[3]=correction.votes[c[0]];
    race.total=correction.total;
    race.round=correction.round??race.round;
    race.source=correction.source;
    race.notes=[...(race.notes||[]),correction.note];
  }
  // Stable ordering does not combine distinct candidates or their party identities.
  race.candidates.sort((a,b)=>(b[3]??-1)-(a[3]??-1));
  return race;
}
// A same county name/FIPS is necessary but not proof of unchanged boundaries.
// Only make comparisons for matching office/contest/round and known vote bases.
export function historyComparisonKey(office,year,code,race,areaName='') {
  if(office==='presidential')return year===2024&&code==='36'||year===1960&&code==='01'?null:`presidential:reported-vote:${areaName}`;
  if(!race||race.special||race.outcome==='disputed'||race.ballotAccounting?.ambiguous)return null;
  if(office==='house')return null; // District boundaries and county portions have not been reconciled across cycles.
  if(office==='senate'){
    if(race.round==='First round')return null;
    return `senate:regular:class-cycle-${year%6}:${race.termEnd?race.termEnd%6:''}:${race.countyRound||race.round||'general'}:${areaName}`;
  }
  return `governor:regular:${race.countyRound||race.round||'general'}:${areaName}`;
}
export const comparableHistory=(a,b)=>Boolean(a?.comparisonKey&&a.comparisonKey===b?.comparisonKey&&a.runner&&b?.runner&&a.demVotes>0&&a.repVotes>0&&b.demVotes>0&&b.repVotes>0);
