import {limitedStory} from '../public/insight-story.js';
// Precompute compact state-specific HTML once per build, shared by SSR and map controls.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {presidentialRows} from '../public/presidential-history.js';
import {countyCandidates} from '../public/candidate-colors.js';
import {historyComparisonKey,percentageTotal} from '../public/election-math.js';
import {calculateStateInsights,renderStateInsights} from '../public/state-insight-math.js';
const cache=new Map();
async function read(key){if(!cache.has(key))cache.set(key,JSON.parse(await readFile(`dist/data/${key}.json`,'utf8')));return cache.get(key);}
const index=await read('routes/index');
const sum=values=>values.reduce((a,b)=>a+b,0);
const party=p=>p==='D'||p==='dem'||p==='rep'||p==='R'?(p==='D'||p==='dem'?'D':'R'):'O';
const objectRows=rows=>rows.map(([name,p,label,votes])=>({name,party:party(p),label,votes}));
const totals=rows=>['R','D','O'].map(p=>sum(rows.filter(r=>r.party===p).map(r=>r.votes||0)));
const all=[];
await mkdir('dist/data/state-insights',{recursive:true});
for(const office of ['presidential','senate','governor']){
 for(const year of index.offices[office].years){
  const catalog=await read(`routes/${office}-${year}`);
  const archive=await read(office==='presidential'?`${year}-state`:office==='senate'?`congress/senate-${year}`:`governor/${year}`);
  const extras=office==='presidential'&&year<2004?await read(`${year}-candidates`):{};
  for(const [code,state] of Object.entries(catalog.states)){
   const contests=office==='presidential'?[null]:office==='senate'?archive[code]:[archive[code]];
   for(const race of contests){
    const finalRace=race?.rankedChoice||race;
    const rows=office==='presidential'?presidentialRows(year,archive[code],extras[code]||[],code).map(r=>({...r,party:party(r.party),grouped:r.name==='Other candidates'})):objectRows(finalRace.candidates);
    const denominator=office==='presidential'?archive[code][2]:percentageTotal(race)===null?null:finalRace.total;
    const counts=office==='presidential'?[archive[code][0],archive[code][1],archive[code][2]-archive[code][0]-archive[code][1]]:totals(rows);
    const rowSum=sum(rows.map(r=>r.votes||0));
    const final=office==='presidential'||(race.round!=='First round'&&race.outcome!=='disputed');
    let comparisonKey=office==='presidential'?(year===1960&&code==='01'?null:`presidential:${code}`):historyComparisonKey(office,year,code,race);
    if(race?.rankedChoice)comparisonKey=null; // No round-equivalent county history is certified by this archive.
    const areas=[];
    let local=null;
    const namedRace=race?{...race,candidates:race.candidates.map(c=>c.slice(0,4))}:null;
    if(office==='presidential')local=await read(`${year}-${code}`);
    const rawAreas=office==='presidential'?Object.fromEntries(local.rows.map(r=>[r[0],r])):race.counties||{};
    for(const [id,area] of Object.entries(state.areas)){
     const raw=rawAreas[id];if(!raw)continue;
     let areaRows,votes;
     if(office==='presidential'){
      const [rep,dem,total]=raw.slice(2,5);votes=[rep,dem,total-rep-dem];
      areaRows=presidentialRows(year,[rep,dem,total],local.candidates?.[id]||[],code).map(r=>({...r,party:party(r.party),grouped:r.name==='Other candidates'}));
     }else{
      votes=raw;
      areaRows=countyCandidates(namedRace,id).map(r=>({...r,party:party(r.party)}));
     }
     areas.push({id,name:area.name,url:`/${office}/${year}/${state.slug}/${area.slug}${office==='senate'?'?race='+encodeURIComponent(race.id):''}`,rows:areaRows,rep:votes[0],dem:votes[1],other:votes[2],total:sum(votes),namedMajor:['D','R'].every(p=>areaRows.filter(r=>r.party===p&&!r.grouped).length===1)});
    }
    const localTotals=[sum(areas.map(a=>a.rep)),sum(areas.map(a=>a.dem)),sum(areas.map(a=>a.other))];
    const sameRound=!race?.rankedChoice&&!race?.countyRound&&!local?.comparisonBlocked;
    const notes=[];
    if(local?.voteBasisNote)notes.push(local.voteBasisNote);
    if(race?.countyRound)notes.push(`County data: ${race.countyRound}. Statewide results use the final tabulation; county shifts, contributions and candidate county-win shares are omitted.`);
    if(race?.ballotAccounting?.ambiguous)notes.push('Candidate-vote denominator is unresolved; this contest does not receive calculated insights.');
    if(!areas.length)notes.push('County returns are unavailable for this contest.');
    if(!sameRound)notes.push('County-to-state round or vote-basis equivalence is not established.');
    if(!['02','09'].includes(code))notes.push('County and equivalent reporting areas are matched by identifier and name; this is not a claim of independently verified historical boundary equivalence.');
    all.push({office,year,code,state:state.name,stateSlug:state.slug,raceId:race?.id??'',label:office==='presidential'?'Presidential election':office==='governor'?'Governor election':`U.S. Senate · ${race.special?'Special election':'Regular election'}${race.round?' · '+race.round:''}`,
     rows,denominator,rep:counts[0],dem:counts[1],areas,
     final:final&&rowSum===denominator&&!(office==='presidential'&&year===1960&&code==='01'),comparisonKey:final?comparisonKey:null,totalBasis:race?.rankedChoice?'final-continuing-ballots':'candidate-votes',
     countyRoundComparable:sameRound,majorComplete:sameRound&&areas.length>0&&localTotals[0]===counts[0]&&localTotals[1]===counts[1],
     fullCountyReconciliation:sameRound&&areas.length>0&&localTotals.every((v,i)=>v===counts[i])&&sum(localTotals)===denominator,
     source:race?.rankedChoice?.source||race?.source||(office==='presidential'?'https://theelectionstandard.com/methodology#presidential':''),
     countySource:race?.countySource||race?.localSource||(office==='presidential'?'https://theelectionstandard.com/methodology#presidential':''),notes,
    });
   }
  }
 }
}
let count=0;
const groups=new Map();
for(const record of all){const k=`${record.office}-${record.year}-${record.code}`;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(record);}
for(const [key,records] of groups){
 const html={default:'',defaultRaceId:'',races:{}};
 for(const current of records){
  const peers=all.filter(r=>r.office===current.office&&r.code===current.code);
  const result=calculateStateInsights(current,peers);
  const markup=result?renderStateInsights(result):limitedStory(current);
  if(markup){html.races[current.raceId]=markup;count++;}
 }
 const regular=records.find(r=>r.final&&html.races[r.raceId]&&!r.label.includes('Special election'));
 html.default=regular?html.races[regular.raceId]:'';html.defaultRaceId=regular?.raceId||'';
 // The default race used to be serialized twice, including every historical chart.
 if(regular)delete html.races[regular.raceId];
 await writeFile(`dist/data/state-insights/${key}.json`,JSON.stringify(html));
}
console.log(`Prepared Election Insights for ${count.toLocaleString('en-US')} state contests; calculations run only at build time.`);
