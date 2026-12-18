import {historyComparisonKey} from '../public/election-math.js';
import {historyShard,calculateCountyInsights,setCountyLeanRanks} from '../public/local-insight-math.js';
// Compact, build-time county histories use the same candidate helpers as the maps.
// Group by office/state to avoid one asset per county or archive reads per request.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {presidentialRows} from '../public/presidential-history.js';
import {countyCandidates} from '../public/candidate-colors.js';
const read=async key=>JSON.parse(await readFile('dist/data/'+key+'.json','utf8'));
const index=await read('routes/index');
const primary=rows=>rows.find(r=>!r.special&&r.round!=='First round')||rows.find(r=>!r.special)||rows[0];
const sum=values=>values.reduce((a,b)=>a+b,0);
await mkdir('dist/data/routes/history',{recursive:true});
let count=0;
for(const [office,meta] of Object.entries(index.offices)){
 const histories={};
 for(const year of meta.years){
  const catalog=await read(`routes/${office}-${year}`);
  const archive=office==='presidential'?null:await read(office==='governor'?`governor/${year}`:`congress/${office}-${year}`);
  const statewide=office==='presidential'?await read(`${year}-state`):null;
  const combined=office==='house'?await read(`congress/house-counties-${year}`):null;
  for(const [code,state] of Object.entries(catalog.states)){
   histories[code]??={};
   const local=office==='presidential'?await read(`${year}-${code}`):null;
   const races=office==='governor'?[archive[code]]:archive?.[code];
   const race=office==='presidential'?null:office==='governor'?races[0]:office==='senate'?primary(races):races.filter(r=>!r.special).length===1?races.find(r=>!r.special):null;
   const records=[];
   for(const [id,area] of Object.entries(state.areas)){
    let rows,votes,total,countyRace=null;
    if(local){const row=local.rows.find(r=>r[0]===id);votes=row.slice(2,5);total=row[4];rows=presidentialRows(year,votes,local.candidates?.[id]||[],code);}
    else{
     countyRace=race?.counties?.[id]?.some(v=>v>0)?race:null;
     votes=countyRace?.counties[id]||combined?.[code]?.[id];
     if(!votes)continue;
     total=sum(votes);
     rows=countyCandidates(countyRace||{counties:{[id]:votes},candidates:[]},id);
    }
    rows=[...rows].sort((a,b)=>b.votes-a.votes);const first=rows[0],second=rows[1];if(!first||!total)continue;
    const grouped=Boolean(first.grouped||second?.grouped||first.name==='Other candidates'||second?.name==='Other candidates');
    const record={year,slug:area.slug,winner:first.name,party:first.party,winnerVotes:first.votes,runner:second?.name||null,runnerVotes:second?.votes||0,total,margin:(first.votes-(second?.votes||0))/total*100,drMargin:(votes[1]-votes[0])/total*100,grouped,tied:Boolean(second&&first.votes===second.votes),raceId:countyRace?.id??null,demVotes:votes[1],repVotes:votes[0],comparisonKey:historyComparisonKey(office,year,code,countyRace,area.name)};
    const valid=Number.isSafeInteger(total)&&total>0&&votes.every(v=>Number.isSafeInteger(v)&&v>=0)&&rows.every(r=>Number.isSafeInteger(r.votes)&&r.votes>=0)&&sum(rows.map(r=>r.votes))===total;
    if(valid){
     record.insightBasis=local?.voteBasis==='two-party-only'?'recorded two-party votes':(local?.comparisonBlocked||office==='presidential'&&!record.comparisonKey)?'limited reported votes':countyRace?.countyRound||countyRace?.outcome==='disputed'||countyRace?.round==='First round'||countyRace?.rankedChoice||countyRace?.ballotAccounting?.ambiguous?'reported local round votes':grouped||office==='house'&&!countyRace?'reported party totals':'candidate votes';
     if(local?.comparisonBlocked||record.insightBasis==='reported local round votes'||record.insightBasis==='limited reported votes')record.comparisonKey=null;
     record.insightContext={office,code,name:area.name,state:state.name};
     if(office!=='presidential'){
      record.alternateInsights={};
      for(const alt of races||[]){
       if(alt.id===record.raceId||!alt.counties?.[id]?.some(v=>v>0))continue;
       const av=alt.counties[id],at=sum(av),ar=countyCandidates(alt,id).sort((a,b)=>b.votes-a.votes),[a,b]=ar;
       if(!a||!Number.isSafeInteger(at)||at<=0||!av.every(v=>Number.isSafeInteger(v)&&v>=0)||!ar.every(r=>Number.isSafeInteger(r.votes)&&r.votes>=0)||sum(ar.map(r=>r.votes))!==at)continue;
       const ag=Boolean(a.grouped||b?.grouped||a.name==='Other candidates');
       const partial=alt.countyRound||alt.rankedChoice||alt.round==='First round'||alt.outcome==='disputed'||alt.ballotAccounting?.ambiguous;
       const data=calculateCountyInsights({year,total:at,winner:a.name,party:a.party,winnerVotes:a.votes,runner:b?.name,runnerVotes:b?.votes||0,grouped:ag,tied:a.votes===b?.votes,margin:(a.votes-(b?.votes||0))/at*100,drMargin:(av[1]-av[0])/at*100,demVotes:av[1],repVotes:av[0],insightBasis:partial?'reported local round votes':ag?'reported party totals':'candidate votes'},[],record.insightContext);
       if(data)record.alternateInsights[alt.id]=data;
      }
      if(!Object.keys(record.alternateInsights).length)delete record.alternateInsights;
     }
    }
    // Use matching reported-vote bases only; ranked-choice rounds and partial returns are not interchangeable.
    if(office==='presidential'&&record.comparisonKey&&local.voteBasis!=='two-party-only'&&statewide[code]?.[2]>0){
     const [rep,dem,total]=statewide[code];
     record.stateMargin=(dem-rep)/total*100;
    }else if(countyRace&&record.comparisonKey&&!race.rankedChoice&&!race.countyRound&&!race.ballotAccounting?.ambiguous&&race.total>0){
     const dem=race.candidates.filter(c=>c[1]==='DEM'||c[1]==='D').reduce((n,c)=>n+c[3],0);
     const rep=race.candidates.filter(c=>c[1]==='REP'||c[1]==='R').reduce((n,c)=>n+c[3],0);
     if(dem>0&&rep>0)record.stateMargin=(dem-rep)/race.total*100;
    }
    records.push([id,record]);
    (histories[code]??={})[id]??=[];histories[code][id].push(record);count++;
   }
   setCountyLeanRanks(records.map(([,r])=>r));
   const comparable=records.filter(([,r])=>r.runner);
   comparable.sort((a,b)=>b[1].margin-a[1].margin);
   const allCounties=Object.values(state.areas).every(a=>/ County$/.test(a.name));
   let rank=0,previous=null;
   for(const [position,[,r]] of comparable.entries()){
    if(previous===null||Math.abs(previous-r.margin)>1e-9)rank=position+1;
    r.rank=rank;r.count=comparable.length;r.areaLabel=allCounties?'counties':'reporting areas';previous=r.margin;
   }
  }
 }
 for(const [code,areas] of Object.entries(histories)){
  const shards=Array.from({length:8},()=>({}));
  for(const [id,records] of Object.entries(areas)){
   for(const record of records){
    if(record.insightContext)record.insight=calculateCountyInsights(record,records,record.insightContext);
    delete record.insightContext;delete record.leanRank;
   }
   shards[historyShard(id)][id]=records;
  }
  for(const [shard,records] of shards.entries())await writeFile(`dist/data/routes/history/${office}-${code}-${shard}.json`,JSON.stringify(records));
 }
}
console.log(`Prepared data-driven summaries and county histories for ${count.toLocaleString('en-US')} archived results.`);
