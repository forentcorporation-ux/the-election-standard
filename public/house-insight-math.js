import {story,historyItem,overview} from './insight-story.js';
import {auditedOutcome,twoPartyMargin,analyzeNational,partyName} from './national-analysis-math.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n).toLocaleString('en-US');
const pp=n=>Math.abs(n).toFixed(2)+' pp';
const tone=p=>p==='D'?'dem':p==='R'?'rep':'';
const card=(title,value,detail,party='')=>`<article class="insight-stat ${tone(party)}"><h3>${esc(title)}</h3><strong class="insight-value">${value}</strong><p>${detail}</p></article>`;
const link=r=>`<a href="${esc(r.url)}">${esc(r.name)}</a>`;
const panel=(title,body)=>`<details open class="insight-detail"><summary><span>${esc(title)}</span><span aria-hidden="true">＋</span></summary>${body}</details>`;
const list=rows=>'<ul class="insight-county-list">'+rows.map(([name,value])=>`<li>${name}<strong>${value}</strong></li>`).join('')+'</ul>';
function wrap(state,year,scope,cards,panels,notes){
 return `<div class="insights-inner"><header class="insights-heading"><div><span class="insights-eyebrow">THE RESULTS, EXPLAINED</span><h2 id="state-insights-heading">Election Insights</h2><p>${esc(state)} · ${year} · ${esc(scope)}</p></div><a href="/methodology#local-election-insights">How we calculate this ↗</a></header><div class="insight-stats">${cards}</div>${panels?'<div class="insight-panels">'+panels+'</div>':''}<details class="insight-coverage"><summary>Coverage &amp; calculation notes</summary><p>${esc(notes)}</p></details></div>`;
}
export function prepareHouseInsights(current,archive,state,boundaries){
 const local={...current,records:current.records.filter(r=>r.code===state.code)};
 const d=analyzeNational(local,archive,{boundaries});
 const notes='Regular final district contests with reconciled vote totals. Unusable and missing races are not inferred. Winning-party changes are election-to-election, not incumbent status. District history requires the same decisive round, vote basis, and verified boundary continuity (2022–2024 unchanged-boundary states or statewide at-large seats). Vote counts are not turnout rates.';
 let cards=card('Audited recorded votes',d.auditedCount?num(d.totalVotes):'Unavailable',d.auditedCount+' of '+d.available+' archived regular district contests');
 if(d.outcomes.length)cards+=card('District wins',d.partyWins.D+' D · '+d.partyWins.R+' R',d.partyWins.O+' other / independent · '+d.outcomes.length+' usable outcomes');
 if(d.closest[0])cards+=card('Closest district',pp(d.closest[0].outcome.points),link(d.closest[0])+' · '+num(d.closest[0].outcome.gap)+' votes',d.closest[0].outcome.winner.party);
 if(d.pairs.length)cards+=card('Winning-party changes',String(d.flips.length),d.pairs.length+' boundary-verified comparable district contests');
 if(d.shifts[0])cards+=card('Largest D–R shift',pp(d.shifts[0].shift),link(d.shifts[0].current)+' · toward '+(d.shifts[0].shift>0?'Democrats':'Republicans'),d.shifts[0].shift>0?'D':'R');
 const single=d.outcomes.filter(r=>r.rows.filter(x=>x.votes>0).length===1);
 if(single.length)cards+=card('One candidate with recorded votes',String(single.length),'Audited contests; does not infer a missing opponent');
 if(d.comparableVotes?.previous>0)cards+=card('Comparable recorded vote change',(d.comparableVotes.percent>=0?'+':'−')+Math.abs(d.comparableVotes.percent).toFixed(1)+'%',d.comparableVotes.count+' matched districts');
 let panels='';
 if(d.closest.length)panels+=panel('Closest district results',list(d.closest.slice(0,10).map(r=>[link(r),pp(r.outcome.points)])));
 if(d.pairs.length)panels+=panel('Districts changing winning party',d.flips.length?list(d.flips.map(p=>[link(p.current),esc(p.before.winner.party)+' → '+esc(p.now.winner.party)])):'<p>No party changes among the matched district contests.</p>');
 if(d.shifts.length)panels+=panel('Largest partisan shifts',list(d.shifts.slice(0,10).map(p=>[link(p.current),pp(p.shift)+' '+(p.shift>0?'D':'R')])));
 if(d.specialOutcomes.length)panels+=panel('Special-election results',list(d.specialOutcomes.map(r=>[link(r),esc(r.outcome.winner.name)])));
 const payload={default:wrap(state.name,current.year,'All regular U.S. House districts',cards,panels,notes).replace('</header>',()=>'</header>'+overview(d,state.name)),defaultRaceId:'',races:{}};
 for(const r of local.records){
  if(!r.validVotes||!r.final)continue;
  const outcome=auditedOutcome(r),margin=twoPartyMargin(r),pair=d.pairs.find(p=>p.current.raceId===r.raceId);
  let detail=card('Recorded votes',num(r.total),r.roundLabel?esc(r.roundLabel):'Final candidate votes');
  if(outcome){
   if(outcome.points!==null){
    const peers=d.closest.filter(x=>x.raceId!==r.raceId);
    if(!r.special&&peers.length&&d.closest.some(x=>x.raceId===r.raceId))detail+=card('Competitiveness in state','#'+(1+peers.filter(x=>x.outcome.points<outcome.points-1e-9).length)+' <small>/ '+d.closest.length+'</small>','Smallest margin first · tied ranks shared');
   }else if(r.rows.filter(x=>x.votes>0).length===1)detail+=card('Recorded candidate coverage','One','Only one candidate has positive recorded votes; no margin is inferred.');
  }
  if(margin!==null)detail+=card('D–R two-party margin',pp(margin),margin===0?'Tied':(margin>0?'Democratic':'Republican')+' lead',margin>0?'D':margin<0?'R':'');
  if(pair){
   if(pair.now&&pair.before)detail+=card('Previous winning party',esc(partyName(pair.before.winner.party)),pair.before.winner.party===pair.now.winner.party?'Party retained in '+r.year:'Winning party changed in '+r.year,pair.before.winner.party);
  }
  const history=pair?.before?.runner&&outcome?.runner?[historyItem(pair.previous,pair.before,twoPartyMargin(pair.previous),pair.previous.url),historyItem(r,outcome,margin,r.url)]:[];
  const feature=story({office:'house',year:r.year,place:r.name,total:r.total,rows:r.rows,party:outcome?.winner.party,winner:outcome?.winner.name,runner:outcome?.runner?.name,
    margin:outcome?.points,gap:outcome?.gap,dr:margin,previousYear:pair?.previous.year,swing:pair?.shift,history,
    change:pair&&pair.previous.total>0?{votes:r.total-pair.previous.total,percent:100*(r.total/pair.previous.total-1)}:null});
  payload.races[r.raceId]=wrap(state.name,current.year,r.name+(r.special?' · Special election':''),detail,'',notes+(!pair?' No verified previous contest is available for this district.':'')).replace('</header>',()=>'</header>'+feature);
 }
 return payload;
}
