import {story} from './insight-story.js';
// Compact metrics are calculated at build time; this module also renders them
// identically in the Worker and the interactive explorer.
export const historyShard=id=>[...String(id)].reduce((hash,c)=>(hash*31+c.charCodeAt(0))>>>0,0)%8;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n).toLocaleString('en-US');
const sign=n=>n>0?'+':n<0?'−':'';
const pp=n=>Math.abs(n).toFixed(1)+' pp';
const tone=p=>p==='D'?'dem':p==='R'?'rep':'';
const normalizedParty=p=>p==='dem'?'D':p==='rep'?'R':p;
const party=p=>p==='D'?'Democratic':p==='R'?'Republican':'Other / independent';
const direction=n=>Math.abs(n)<.05?'Essentially unchanged':n>0?'Toward Democrats':'Toward Republicans';
const major=r=>r.demVotes>0&&r.repVotes>0&&Number.isFinite(r.drMargin);
const eligible=r=>r.insightBasis&&r.total>0&&major(r);
const comparable=(a,b)=>eligible(a)&&eligible(b)&&a.comparisonKey&&a.comparisonKey===b.comparisonKey&&a.insightBasis===b.insightBasis;
const step=(office,code)=>office==='presidential'?4:office==='senate'?6:office==='governor'&&['33','50'].includes(code)?2:4;
export function calculateCountyInsights(record,history,{office,code,name,state}){
 if(!record.insightBasis||!Number.isSafeInteger(record.total)||record.total<=0)return null;
 const result={office,name,state,year:record.year,basis:record.insightBasis,total:record.total};
 if(major(record))result.drMargin=record.drMargin;
 if(record.runner&&!record.grouped&&!record.tied&&record.runnerVotes>0&&record.insightBasis==='candidate votes'){
  result.winner=record.winner;result.winnerParty=normalizedParty(record.party);result.runner=record.runner;result.margin=record.margin;result.gap=record.winnerVotes-record.runnerVotes;
 }
 if(major(record)&&Number.isFinite(record.stateMargin))result.stateDifference=record.drMargin-record.stateMargin;
 if(record.leanRank)result.leanRank=record.leanRank;
 // House county portions are not verified across election cycles. Never infer matches.
 const series=office==='house'?[]:history.filter(r=>r.year<=record.year&&comparable(record,r)).sort((a,b)=>b.year-a.year);
 const prior=series.find(r=>r.year<record.year);
 if(prior){result.previousYear=prior.year;result.swing=record.drMargin-prior.drMargin;result.voteChange=record.total-prior.total;result.votePercent=100*result.voteChange/prior.total;}
 const decided=r=>!r.grouped&&!r.tied&&r.runner&&r.runnerVotes>0&&r.insightBasis==='candidate votes';
 if(decided(record)){
  const relevant=series.filter(decided);
  if(relevant.length>1){
   const closest=[...relevant].sort((a,b)=>a.margin-b.margin||b.year-a.year)[0];
   result.closest={year:closest.year,margin:closest.margin};
   result.rank={position:1+relevant.filter(r=>r.margin<record.margin-1e-9).length,count:relevant.length};
  }
  if(series.length&&['D','R'].includes(normalizedParty(record.party))){
   let streak=0,expected=record.year;
   for(const r of series){if(r.year!==expected||!decided(r)||normalizedParty(r.party)!==normalizedParty(record.party))break;streak++;expected-=step(office,code);}
   if(streak)result.streak=streak;
   const opposite=series.find(r=>decided(r)&&['D','R'].includes(normalizedParty(r.party))&&normalizedParty(r.party)!==normalizedParty(record.party));
   if(opposite)result.opposing={year:opposite.year,winner:opposite.winner};
  }
 }
 return result;
}
export function setCountyLeanRanks(records){
 const groups=new Map();
 for(const r of records){if(!eligible(r)||!['candidate votes','reported party totals','recorded two-party votes'].includes(r.insightBasis))continue;const key=r.insightBasis;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 for(const group of groups.values()){
  group.sort((a,b)=>b.drMargin-a.drMargin);let rank=0,previous;
  group.forEach((r,i)=>{if(previous===undefined||Math.abs(previous-r.drMargin)>1e-9)rank=i+1;r.leanRank={position:rank,count:group.length};previous=r.drMargin;});
 }
}
export function countyInsight(records,year,raceId=''){
 const record=records?.find(r=>r.year===Number(year));
 if(!record)return null;
 if(raceId&&record.raceId!==raceId)return Object.hasOwn(record.alternateInsights||{},raceId)?record.alternateInsights[raceId]:null;
 const d=record.insight;
 if(!d)return null;
 const history=d.office==='house'?[]:records.filter(r=>r.year<=record.year&&comparable(record,r)&&r.insight?.winner).sort((a,b)=>a.year-b.year).map(r=>({
  year:r.year,total:r.total,margin:r.margin,party:r.insight.winnerParty,winner:r.winner,dr:r.drMargin,dem:100*r.demVotes/r.total,rep:100*r.repVotes/r.total,
  url:'/'+d.office+'/'+r.year+'/'+r.stateSlug+'/'+r.slug+(d.office==='senate'?'?race='+encodeURIComponent(r.raceId):'')
 }));
 const rows=record.simpleRows||(d.winner?[{name:d.winner,votes:record.winnerVotes,party:d.winnerParty},{name:d.runner,votes:record.runnerVotes,party:normalizedParty(record.runnerParty)},
  {name:'All remaining votes',party:'O',votes:d.total-record.winnerVotes-record.runnerVotes}]:[]);
 return {...d,history:d.winner?history:[],rows,code:record.areaId?.slice(0,2),focus:record.areaId,net:record.net,nationalMargin:record.nationalMargin,localRank:record.localRank};

}
const card=(title,value,detail,kind='')=>`<article class="insight-stat ${kind}"><h3>${esc(title)}</h3><strong class="insight-value">${value}</strong><p>${detail}</p></article>`;
export function renderCountyInsights(d){
 if(!d)return '';
 const feature=story({...d,place:d.name,local:true,party:d.winnerParty,difference:d.stateDifference,dr:d.drMargin,
  change:d.previousYear?{votes:d.voteChange,percent:d.votePercent}:null});
 let cards=d.rows?.length?'':card('Recorded votes',num(d.total),esc(d.basis)+' · not a turnout rate');
 if(d.localRank?.[1]>1)cards+=card('Competitiveness in state','#'+d.localRank[0]+' <small>/ '+d.localRank[1]+'</small>','Usable reporting areas ranked by winning margin');
 if(Number.isFinite(d.net))cards+=card('Net statewide contribution',sign(d.net)+num(Math.abs(d.net)), 'Votes toward the statewide D–R leader’s margin');
 if(Number.isFinite(d.nationalMargin)&&Number.isFinite(d.drMargin))cards+=card('Compared with the U.S.',pp(d.drMargin-d.nationalMargin),'D–R margin · '+direction(d.drMargin-d.nationalMargin));
 if(Number.isFinite(d.drMargin))cards+=card('Democratic–Republican margin',pp(d.drMargin),d.drMargin===0?'Tied D–R totals':(d.drMargin>0?'Democratic':'Republican')+' lead · share of recorded votes',d.drMargin>0?'dem':d.drMargin<0?'rep':'');
 if(d.leanRank?.count>1)cards+=card('Democratic lean rank','#'+d.leanRank.position+' <small>/ '+d.leanRank.count+'</small>','Most Democratic D–R margin first · matching reporting basis');
 if(d.streak)cards+=card('Winning streak',String(d.streak),esc(party(d.winnerParty))+' · consecutive comparable archived contests',tone(d.winnerParty));
 if(d.opposing)cards+=card('Last opposing major-party win',String(d.opposing.year),esc(d.opposing.winner)+' · available comparable history');
 if(d.closest)cards+=card('Closest comparable election',pp(d.closest.margin),String(d.closest.year)+' · through '+d.year);
 if(d.rank&&!d.history?.length)cards+=card('Historical competitiveness','#'+d.rank.position+' <small>/ '+d.rank.count+'</small>','Smallest named-candidate margin first · tied ranks shared');
 const notes=d.office==='house'?'House county totals may combine districts or represent a district portion. Historical county swings are withheld because district and county portions are not verified across cycles.':'Historical comparisons use matching reporting identifiers, contest types and vote bases; missing elections and boundary changes can limit coverage.';
 return `<div class="insights-inner"><header class="insights-heading"><div><span class="insights-eyebrow">THE RESULTS, EXPLAINED</span><h2 id="state-insights-heading">Election Insights</h2><p>${esc(d.name)} · ${esc(d.state)} · ${d.year}</p></div><a href="/methodology#local-election-insights">How we calculate this ↗</a></header>${feature}<div class="insight-stats">${cards}</div><details class="insight-coverage"><summary>Coverage &amp; calculation notes</summary><p>${esc(notes)} D–R margins use all recorded votes in this reporting basis, not a two-party-only denominator unless that is the source basis. County rankings cover usable archived reporting areas, not necessarily all counties. Vote growth is not voter turnout.</p></details></div>`;
}
