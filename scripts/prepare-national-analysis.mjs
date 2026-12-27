import {prepareHouseInsights} from '../public/house-insight-math.js';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {presidentialRows} from '../public/presidential-history.js';
import {analyzeNational,renderNationalAnalysis,sum} from '../public/national-analysis-math.js';
const load=async path=>JSON.parse(await readFile(path,'utf8'));
const index=await load('dist/data/routes/index.json');
const control=await load('scripts/data/national/congress-control.json');
const boundaries=await load('scripts/data/national/house-comparability.json');
const electoral=Object.fromEntries(await Promise.all([2020,2024].map(async y=>[y,await load(`scripts/data/national/electoral-${y}.json`)])));
const party=p=>p==='D'||p==='dem'?'D':p==='R'||p==='rep'?'R':'O';
const contestNotes=await load('scripts/data/national/contest-notes.json');
const archive=[];
for(const office of ['presidential','senate','house','governor']){
 for(const year of index.offices[office].years){
  const data=await load(`dist/data/${office==='presidential'?`${year}-state`:office==='governor'?`governor/${year}`:`congress/${office}-${year}`}.json`);
  const extras=office==='presidential'&&year<2004?await load(`dist/data/${year}-candidates.json`):{};
  const records=[],notes=[];
  for(const [code,raw] of Object.entries(data)){
   const state=index.states[code];if(!state)continue;
   const url=`/${office}/${year}/${state.slug}`;
   if(office==='presidential'){
    const rows=presidentialRows(year,raw,extras[code]||[],code).map(r=>({...r,party:party(r.party)}));
    records.push({office,year,code,name:state.name,url,rows,total:raw[2],validVotes:raw[2]>0&&rows.every(r=>Number.isSafeInteger(r.votes)&&r.votes>=0)&&sum(rows.map(r=>r.votes))===raw[2],final:true,special:false,round:'general',basis:'candidate-votes',comparisonBlocked:year===1960&&code==='01'});
    continue;
   }
   const override=contestNotes[`${office}-${year}-${code}`];
   const races=(office==='governor'?[raw]:raw).map(r=>override?{...r,special:override.special}:r);
   if(override)notes.push(override.note+' Source: '+override.source);
   const grouped=new Map();
   for(const race of races){
    const key=`${race.special?'special:':'regular:'}${office==='house'?race.district:race.termEnd||'seat'}`;
    if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(race);
   }
   for(const group of grouped.values()){
    const race=group.find(r=>r.round==='Runoff')||group.find(r=>r.round!=='First round')||group[0];
    const finalRace=race.rankedChoice||race;
    const rows=finalRace.candidates.map(([name,p,label,votes])=>({name,party:party(p),label,votes}));
    const final=!race.reportedAt&&race.round!=='First round'&&race.outcome!=='disputed';
    const total=finalRace.total;
    const validVotes=final&&!race.ballotAccounting?.ambiguous&&total>0&&rows.every(r=>Number.isSafeInteger(r.votes)&&r.votes>=0)&&sum(rows.map(r=>r.votes))===total;
    const district=String(race.district??'0');
    records.push({office,year,code,name:office==='house'?`${state.abbreviation}-${district==='0'?'AL':district.padStart(2,'0')}`:state.name,url:url+(office!=='governor'?'?race='+encodeURIComponent(race.id):''),raceId:race.id,rows,total,validVotes,final,special:Boolean(race.special),district,atLarge:office==='house'&&district==='0'&&races.filter(r=>!r.special).length===1,termCycle:race.termEnd?Number(race.termEnd)%6:year%6,round:race.rankedChoice?'ranked-final':race.round==='Runoff'?'runoff':race.round==='First round'?'preliminary':'general',roundLabel:race.rankedChoice?'Final RCV':race.round||'',basis:race.rankedChoice?'final-continuing-ballots':'candidate-votes'});
   }
  }
  if(office==='senate')notes.push('Historical Senate coverage, especially odd-year specials and early statewide-only records, is incomplete. Independent candidates retain their source party; caucus membership is not assumed.');
  if(office==='house')notes.push('Uncontested and zero-vote source records can be missing or have no usable totals. These are not assigned invented votes or margins. The analysis does not use district counts as an independent complete chamber census.');
  if(office==='presidential'&&year===1960)notes.push('The 1960 national candidate popular-vote margin is withheld because Alabama combines Kennedy and unpledged Democratic electors. The recorded ballot total remains available.');
  const januaryRunoffs=office==='senate'&&year===2021&&records.every(r=>r.code==='13'&&r.round==='runoff');
  archive.push({office,year,records,notes,...(januaryRunoffs?{controlYear:2020,calendarContext:'The 2021 Senate archive covers Georgia’s January runoffs from the 2020 election cycle, including a regular seat and a separate special election.'}:{})});
 }
}
await mkdir('dist/data/national-analysis',{recursive:true});
await mkdir('dist/data/state-insights',{recursive:true});
const report=[];
for(const current of archive){
 if(current.office==='house'){
  for(const code of new Set(current.records.map(r=>r.code))){
   const scoped=prepareHouseInsights(current,archive,{code,name:index.states[code].name},boundaries);
   await writeFile(`dist/data/state-insights/house-${current.year}-${code}.json`,JSON.stringify(scoped));
  }
 }
 const analysis=analyzeNational(current,archive,{control,boundaries,electoral:current.office==='presidential'?electoral[current.year]:null});
 const stats={office:current.office,year:current.year,available:analysis.available,audited:analysis.auditedCount,rankable:analysis.closest.length,matched:analysis.pairs.length,flips:analysis.flips.length,shifts:analysis.shifts.length,control:analysis.chamber?.label||null,tipping:analysis.tipping?.name||null};
 await writeFile(`dist/data/national-analysis/${current.office}-${current.year}.json`,JSON.stringify({html:renderNationalAnalysis(analysis),stats}));
 report.push(stats);
}
await writeFile('dist/data/national-analysis/coverage.json',JSON.stringify(report,null,2)+'\n');
console.log(`Prepared national Election Analysis for ${report.length} office/year pages with build-time comparisons.`);
