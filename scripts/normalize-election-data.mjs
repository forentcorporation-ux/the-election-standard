// Offline build step: retain public/data as the unmodified source archive.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {normalizeRace} from '../public/election-math.js';
const corrections=JSON.parse(await readFile('content/election-data-corrections.json','utf8'));
let races=0,ballots=0;
for(const folder of ['congress','governor'])for(const file of await readdir(`dist/data/${folder}`)){
 if(!(folder==='congress'?/^(house|senate)-\d{4}\.json$/:/^\d{4}\.json$/).test(file))continue;
 const data=JSON.parse(await readFile(`dist/data/${folder}/${file}`,'utf8'));
 for(const [code,records] of Object.entries(data)){
  const normalized=(Array.isArray(records)?records:[records]).map(r=>{
   const next=normalizeRace(r,corrections[`${file.slice(0,-5)}/${code}/${r.id||'0'}`]);
   if(next.counties){
    const countyTotals=[0,1,2].map(i=>Object.values(next.counties).reduce((n,v)=>n+v[i],0));
    const statewideTotals=['R','D','O'].map(p=>next.candidates.filter(c=>p==='O'?!['R','D'].includes(c[1]):c[1]===p).reduce((n,c)=>n+(c[3]||0),0));
    if(countyTotals.some((v,i)=>v!==statewideTotals[i])){
     next.countyReconciliation={statewide:statewideTotals,county:countyTotals};
     const note='Stored county sums do not exactly reconcile with statewide candidate totals. Coverage, source revisions or tabulation rounds may differ; county votes are not rescaled to match. This discrepancy remains under review.';
     next.countyNote=[next.countyNote,note].filter(Boolean).join(' ');
    }
   }
   races++;if(next.ballotAccounting)ballots++;return next;
  });
  data[code]=Array.isArray(records)?normalized:normalized[0];
 }
 await writeFile(`dist/data/${folder}/${file}`,JSON.stringify(data));
}
console.log(`Processed ballot classification across ${races} races; isolated non-candidate categories in ${ballots} records.`);

// The 2024 NY county archive contains only R+D totals despite statewide third-party votes.
// Preserve every stored vote; disclose that limited basis and block all-vote swing claims.
const nyPath='dist/data/2024-36.json';
const ny=JSON.parse(await readFile(nyPath,'utf8'));
ny.voteBasis='two-party-only';
ny.comparisonBlocked=true;
ny.voteBasisNote='This county archive contains Republican and Democratic votes only. Third-party and write-in totals are not included. Shares use the recorded two-party total; a full-vote historical swing is unavailable.';
await writeFile(nyPath,JSON.stringify(ny));
// Do not invent a denominator from an incomplete legislative candidate list.
let withheld=0;
for(const file of await readdir('dist/data')){
 if(!/^legislature-\d{4}-[A-Z]{2}\.json$/.test(file))continue;
 const path=`dist/data/${file}`,data=JSON.parse(await readFile(path,'utf8'));
 for(const race of data.races||[]){
  const cs=race.candidates,total=cs.reduce((n,c)=>n+(c.votes||0),0);
  if(cs.length&&cs.every(c=>Number.isFinite(c.votes))&&total>0&&cs.some(c=>Number.isFinite(c.share)&&Math.abs(c.share-c.votes/total*100)>.11)){
   for(const c of cs){c.sourceShare=c.share;c.share=null;}
   race.shareBasisNote='Source percentages do not reconcile with the itemized candidate votes. The original shares are retained in the data as sourceShare; displayed shares and margins are withheld pending verification of the full denominator.';
   withheld++;
  }
 }
 await writeFile(path,JSON.stringify(data));
}
console.log(`Withheld percentages for ${withheld} legislative contests with an unreconciled source denominator.`);
