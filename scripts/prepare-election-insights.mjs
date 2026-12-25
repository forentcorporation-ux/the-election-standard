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
   // In governor data column five identifies incumbency, not a grouped entry.
   const races=office==='governor'?[{...archive[code],candidates:archive[code].candidates.map(c=>c.slice(0,4))}]:archive?.[code];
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
     record.runnerParty=second?.party;
     if(record.insightBasis==='candidate votes'&&(!second||first.votes===second.votes)){
      record.simpleRows=rows.map(({name,party,votes})=>({name,party:party==='dem'?'D':party==='rep'?'R':party,votes}));
     }
     record.areaId=id;
     record.stateSlug=state.slug;
     if(office!=='presidential'){
      record.alternateInsights={};
      for(const alt of races||[]){
       if(alt.id===record.raceId||!alt.counties?.[id]?.some(v=>v>0))continue;
       const av=alt.counties[id],at=sum(av),ar=countyCandidates(alt,id).sort((a,b)=>b.votes-a.votes),[a,b]=ar;
       if(!a||!Number.isSafeInteger(at)||at<=0||!av.every(v=>Number.isSafeInteger(v)&&v>=0)||!ar.every(r=>Number.isSafeInteger(r.votes)&&r.votes>=0)||sum(ar.map(r=>r.votes))!==at)continue;
       const ag=Boolean(a.grouped||b?.grouped||a.name==='Other candidates');
       const partial=alt.countyRound||alt.rankedChoice||alt.round==='First round'||alt.outcome==='disputed'||alt.ballotAccounting?.ambiguous;
       const data=calculateCountyInsights({year,total:at,winner:a.name,party:a.party,winnerVotes:a.votes,runner:b?.name,runnerVotes:b?.votes||0,grouped:ag,tied:a.votes===b?.votes,margin:(a.votes-(b?.votes||0))/at*100,drMargin:(av[1]-av[0])/at*100,demVotes:av[1],repVotes:av[0],insightBasis:partial?'reported local round votes':ag?'reported party totals':'candidate votes'},[],record.insightContext);
       if(data){
        data.rows=ar.map(({name,party,votes})=>({name,party,votes}));
        data.code=code;data.focus=id;data.raceId=alt.id;
        record.alternateInsights[alt.id]=data;
       }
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
   const audited=records.filter(([,r])=>r.insightBasis==='candidate votes'&&r.runnerVotes>0&&!r.tied);
   audited.sort((a,b)=>a[1].margin-b[1].margin);
   let place=0;
   audited.forEach(([,r],i)=>{
    if(!i||r.margin-audited[i-1][1].margin>1e-9)place=i+1;
    r.localRank=[place,audited.length];
   });
   if(office==='presidential'&&local.voteBasis!=='two-party-only'&&!local.comparisonBlocked){
    const [rep,dem,total]=statewide[code],national=Object.values(statewide);
    const matched=records.every(([,r])=>r.comparisonKey)&&sum(records.map(([,r])=>r.repVotes))===rep&&sum(records.map(([,r])=>r.demVotes))===dem;
    for(const [,r] of records){
     if(matched&&Math.min(rep,dem)>total-rep-dem&&r.insightBasis==='candidate votes'&&['dem','rep'].includes(r.party)&&rep!==dem)r.net=(r.demVotes-r.repVotes)*Math.sign(dem-rep);
     if(r.comparisonKey&&national.length===51&&year>=2004)r.nationalMargin=100*sum(national.map(v=>v[1]-v[0]))/sum(national.map(v=>v[2]));
    }
   }
   if(['senate','governor'].includes(office)&&race&&!race.countyRound&&!race.rankedChoice&&!race.ballotAccounting?.ambiguous&&race.round!=='First round'&&race.outcome!=='disputed'){
    const [a,b]=[...race.candidates].sort((x,y)=>y[3]-x[3]);
    // Name and tally reconciliation prevents attributing grouped or incomplete returns.
    if(a&&b&&a[3]>b[3]&&b[3]>0&&new Set([a[1],b[1]]).size===2&&[a,b].every(c=>['D','R'].includes(c[1]))){
     const contributions=records.map(([,r])=>{
      if(r.insightBasis!=='candidate votes')return null;
      const counts=new Map([[r.winner,r.winnerVotes],[r.runner,r.runnerVotes]]);
      return counts.has(a[0])&&counts.has(b[0])?[counts.get(a[0]),counts.get(b[0])]:null;
     });
     if(contributions.every(Boolean)&&[a,b].every((c,i)=>sum(contributions.map(pair=>pair[i]))===c[3])){
      records.forEach(([,r],i)=>{r.net=contributions[i][0]-contributions[i][1]});
     }
    }
   }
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
  // A small lookup for optional comparisons. No cross-state history downloads.
  if(office!=='house'){
   const lookup={};
   for(const [id,list] of Object.entries(areas)){
    const series=list.filter(r=>r.comparisonKey&&r.insightBasis==='candidate votes'&&r.demVotes>0&&r.repVotes>0&&r.insightContext);
    if(!series.length)continue;
    lookup[id]=series.map(r=>[r.year,+r.drMargin.toFixed(4),r.insightContext.name,r.slug,r.raceId,r.comparisonKey.replace(r.insightContext.name,'')]);
   }
   await writeFile(`dist/data/routes/history/peers-${office}-${code}.json`,JSON.stringify(lookup));
  }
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
