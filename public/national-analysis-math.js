import {overview as resultOverview} from './insight-story.js';
// Build-time analysis only. No source returns are changed or estimated here.
export const nationalTitles={presidential:'Presidential',senate:'U.S. Senate',house:'U.S. House',governor:'Gubernatorial'};
export const sum=values=>values.reduce((n,v)=>n+v,0);
const grouped=r=>r.grouped||/^(?:other candidates|others?|write[- ]?ins?|scatter(?:ed|ing)?)(?: \(|$)/i.test(r.name);
export const partyName=p=>p==='D'?'Democratic':p==='R'?'Republican':'Other / independent';
export function auditedOutcome(r){
 if(!r.final||!r.validVotes||r.comparisonBlocked)return null;
 const rows=[...r.rows].sort((a,b)=>b.votes-a.votes),[winner,runner]=rows;
 if(!winner||grouped(winner)||winner.votes<=0||winner.votes===runner?.votes)return null;
 return {winner,runner:runner&&runner.votes>0&&!grouped(runner)?runner:null,gap:runner&&runner.votes>0&&!grouped(runner)?winner.votes-runner.votes:null,points:runner&&runner.votes>0&&!grouped(runner)?(winner.votes-runner.votes)/r.total*100:null};
}
export function twoPartyMargin(r){
 const d=r.rows.filter(x=>x.party==='D'),rep=r.rows.filter(x=>x.party==='R');
 if(!r.validVotes||d.length!==1||rep.length!==1||d[0].votes<=0||rep[0].votes<=0)return null;
 return (d[0].votes-rep[0].votes)/(d[0].votes+rep[0].votes)*100;
}
export function comparableNational(a,b,boundaries){
 if(!a.final||!b.final||a.special||b.special||a.code!==b.code||a.office!==b.office||b.year>=a.year||a.basis!==b.basis||a.round!==b.round)return false;
 if(a.office==='presidential')return a.year-b.year===4&&!a.comparisonBlocked&&!b.comparisonBlocked;
 if(a.office==='senate')return a.year-b.year===6&&a.termCycle===b.termCycle;
 if(a.office==='house'){
  if(a.year-b.year!==2||a.district!==b.district)return false;
  if(a.atLarge&&b.atLarge)return true;
  return Boolean(boundaries?.intervals.some(x=>x.current===a.year&&x.previous===b.year&&!x.excludedStates.includes(a.code)));
 }
 return a.office==='governor'&&a.year-b.year===(['33','50'].includes(a.code)?2:4);
}
// Missing Maine/Nebraska district margins cannot be treated as statewide margins.
// Return a tipping state only when every possible placement of the winner's
// split-state electors leaves the same state crossing the majority threshold.
export function robustTippingPoint(records,electoral){
 if(!electoral)return null;
 const awards=Object.entries(electoral.awards),winner=electoral.winnerParty;
 if(awards.length!==51||sum(awards.map(([,a])=>a.total))!==538||sum(awards.map(([,a])=>a[winner]))!==electoral.winnerVotes)return null;
 const byCode=new Map(records.map(r=>[r.code,r]));
 let unknown=0;const blocks=[];
 for(const [code,award] of awards){
  const ev=award[winner];if(!ev)continue;
  if(code==='23'||code==='31'){unknown+=ev;continue;}
  const r=byCode.get(code),o=r&&auditedOutcome(r);
  if(!o||o.winner.party!==winner||o.points===null||ev!==award.total)return null;
  blocks.push({...r,ev,points:o.points});
 }
 blocks.sort((a,b)=>b.points-a.points||a.code.localeCompare(b.code));
 let accumulated=0;
 for(let i=0;i<blocks.length;i++){
  const r=blocks[i],before=accumulated;accumulated+=r.ev;
  if(before+unknown<electoral.threshold&&accumulated>=electoral.threshold){
   if(blocks.some((b,j)=>j!==i&&Math.abs(b.points-r.points)<1e-9))return null;
   return {...r,before,unknown,after:accumulated,threshold:electoral.threshold,source:electoral.source};
  }
 }
 return null;
}
export function analyzeNational(current,archive,{control,boundaries,electoral}={}){
 const records=current.records.filter(r=>!r.special),audited=records.filter(r=>r.validVotes&&r.final),outcomes=audited.flatMap(r=>{const o=auditedOutcome(r);return o?[{...r,outcome:o}]:[];});
 const peers=archive.filter(a=>a.office===current.office&&a.year<current.year);
 const pairs=[];
 for(const r of records){
  const prior=peers.flatMap(a=>a.records).filter(b=>!b.special&&b.office===r.office&&b.code===r.code&&(
   r.office==='house'?b.district===r.district:
   r.office==='senate'?r.year%6===b.year%6&&r.termCycle===b.termCycle:true)).sort((a,b)=>b.year-a.year);
  // Missing or unresolved nearest contest must not be skipped to find a nicer comparison.
  const b=prior[0];
  if(!b||!comparableNational(r,b,boundaries)||!r.validVotes||!b.validVotes)continue;
  const now=auditedOutcome(r),before=auditedOutcome(b),nm=twoPartyMargin(r),bm=twoPartyMargin(b);
  pairs.push({current:r,previous:b,now,before,shift:nm!==null&&bm!==null?nm-bm:null});
 }
 const flips=pairs.filter(p=>p.now&&p.before&&p.now.winner.party!==p.before.winner.party);
 const shifts=pairs.filter(p=>p.shift!==null&&Math.abs(p.shift)>1e-9).sort((a,b)=>Math.abs(b.shift)-Math.abs(a.shift)||a.current.name.localeCompare(b.current.name));
 const closest=outcomes.filter(r=>r.outcome.points!==null).sort((a,b)=>a.outcome.points-b.outcome.points||a.name.localeCompare(b.name));
 const partyWins=Object.fromEntries(['D','R','O'].map(p=>[p,outcomes.filter(r=>(['D','R'].includes(r.outcome.winner.party)?r.outcome.winner.party:'O')===p).length]));
 const totalVotes=sum(audited.map(r=>r.total));
 const comparableVotes=pairs.length?{count:pairs.length,current:sum(pairs.map(p=>p.current.total)),previous:sum(pairs.map(p=>p.previous.total)),years:[...new Set(pairs.map(p=>p.previous.year))].sort((a,b)=>a-b)}:null;
 if(comparableVotes){comparableVotes.change=comparableVotes.current-comparableVotes.previous;comparableVotes.percent=comparableVotes.previous>0?comparableVotes.change/comparableVotes.previous*100:null;}
 const allYears=[...archive,current].filter(a=>a.office===current.office&&a.year<=current.year);
 const step=current.office==='senate'?6:current.office==='house'?2:4;
 const history=allYears.filter(a=>(current.year-a.year)%step===0).sort((a,b)=>b.year-a.year).slice(0,8).map(a=>{
  const valid=a.records.filter(r=>r.final&&!r.special&&r.validVotes);
  return {year:a.year,url:`/${a.office}/${a.year}`,count:valid.length,available:a.records.filter(r=>!r.special).length,votes:sum(valid.map(r=>r.total))};
 });
 const controlYear=current.controlYear??current.year;
 const official=control?.elections?.[controlYear],previousControl=control?.elections?.[controlYear-2];
 const chamber=['senate','house'].includes(current.office)&&official?{party:official[current.office],label:official[current.office+'Label'],previous:previousControl?.[current.office],previousLabel:previousControl?.[current.office+'Label'],term:official.term,congress:official.congress,source:control.source,note:control.notes?.[controlYear]||''}:null;
 const presidency=current.office==='presidential'&&official?.presidency?{party:official.presidency,source:control.source}:null;
 let popular=null;
 if(current.office==='presidential'&&audited.length===records.length&&!records.some(r=>r.comparisonBlocked)){
  const d=sum(audited.flatMap(r=>r.rows.filter(x=>x.party==='D').map(x=>x.votes))),rep=sum(audited.flatMap(r=>r.rows.filter(x=>x.party==='R').map(x=>x.votes)));
  const candidate=audited.flatMap(r=>r.rows).find(r=>r.party===(d>rep?'D':'R'));
  if(candidate&&d!==rep)popular={party:d>rep?'D':'R',name:candidate.name,votes:Math.max(d,rep),gap:Math.abs(d-rep),points:Math.abs(d-rep)/totalVotes*100,total:totalVotes};
 }
 const specialOutcomes=current.records.filter(r=>r.special&&r.final&&r.validVotes).flatMap(r=>{const outcome=auditedOutcome(r);return outcome?[{...r,outcome}]:[];});
 return {...current,specialOutcomes,available:records.length,auditedCount:audited.length,specials:current.records.filter(r=>r.special).length,totalVotes,partyWins,outcomes,closest,pairs,flips,shifts,comparableVotes,history,chamber,presidency,popular,electoral,tipping:current.office==='presidential'?robustTippingPoint(records,electoral):null,boundarySource:boundaries?.source};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('en-US');
const pp=n=>Math.abs(n).toFixed(2)+' pp';
const signed=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
const tone=p=>p==='D'?'dem':p==='R'?'rep':'other';
const link=r=>`<a href="${esc(r.url)}" data-national-state="${esc(r.code)}"${r.raceId!==undefined?` data-national-race="${esc(r.raceId)}"`:''}>${esc(r.name)}</a>`;
const ordinal=n=>n+((n%100>=11&&n%100<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));
const years=values=>values.length===1?String(values[0]):`${values[0]}–${values.at(-1)}`;
const card=(title,value,detail,party='')=>`<article class="insight-stat ${tone(party)}"><h3>${esc(title)}</h3><strong class="insight-value">${value}</strong><p>${detail}</p></article>`;
const detail=(title,body,open=false)=>`<details class="insight-detail"${open?' open':''}><summary><span>${title}</span><span aria-hidden="true">＋</span></summary>${body}</details>`;
const currentCalendar=d=>d.calendarContext?d.calendarContext+' ':'';
export function renderNationalAnalysis(d){
 const office=d.office,first=d.closest[0],vote=d.comparableVotes;
 let overview=currentCalendar(d);
 if(office==='presidential'){
  if(d.presidency)overview+=`${partyName(d.presidency.party)} victory in the ${d.year} presidential election. `;
  if(d.popular)overview+=`${d.popular.name} led the archived national popular vote by ${fmt(d.popular.gap)} votes (${pp(d.popular.points)}). `;
  if(d.presidency&&d.popular&&d.presidency.party!==d.popular.party)overview+='The Electoral College winner and the popular-vote leader were from different parties. ';
  if(d.electoral)overview+=`The Electoral College result was ${d.electoral.winnerVotes} to ${538-d.electoral.winnerVotes}, with ${d.electoral.threshold} required for a majority. `;
 }else{
  const unit=office==='house'?'House districts':office==='senate'?'regular Senate contests':'regular governor races';
  overview+=`The ${d.year} archive contains ${d.available} ${unit}; ${d.auditedCount} have usable final candidate-vote totals. `;
  if(d.chamber?.party)overview+=`${partyName(d.chamber.party)} control is recorded for the ${ordinal(d.chamber.congress)} Congress (${d.chamber.term})${d.chamber.previous?`, ${d.chamber.previous===d.chamber.party?'the same party as':'a change from '+partyName(d.chamber.previous)+' control in'} the preceding Congress`:''}. `;
 }
 if(first)overview+=`${first.name} was the closest audited ${office==='presidential'?'state result':'contest'}, separated by ${fmt(first.outcome.gap)} votes (${pp(first.outcome.points)}). `;
 if(d.pairs.length)overview+=`${d.flips.length} ${office==='house'?(d.flips.length===1?'district':'districts'):office==='presidential'?'states / D.C.':(d.flips.length===1?'contest':'contests')} changed winning party across ${d.pairs.length} comparable archived elections. `;
 if(d.shifts[0])overview+=`The largest measured D–R two-party shift was in ${d.shifts[0].current.name}: ${pp(d.shifts[0].shift)} toward ${d.shifts[0].shift>0?'Democrats':'Republicans'}.`;
 let cards=card(office==='presidential'?'Recorded presidential votes':'Audited final-round votes',fmt(d.totalVotes),`${d.auditedCount} / ${d.available} regular ${office==='presidential'?'state records':'contests'} · vote totals, not a turnout rate`);
 if(d.popular)cards+=card('Popular-vote margin',pp(d.popular.points),`${esc(d.popular.name)} · ${fmt(d.popular.gap)} votes`,d.popular.party);
 if(d.chamber)cards+=card('Congressional control',esc(d.chamber.party?partyName(d.chamber.party):'Changed within term'),`${esc(d.chamber.term)} · ${d.chamber.previous&&d.chamber.party?d.chamber.previous===d.chamber.party?'Party control retained':`${partyName(d.chamber.previous)} → ${partyName(d.chamber.party)}`:'See official history and the notes below'}`,d.chamber.party);
 if(d.pairs.length)cards+=card('Winning-party changes',String(d.flips.length),`Across ${d.pairs.length} comparable contests · ${office==='house'?'boundary checks applied':'previous regular election for each contest'}`);
 if(vote&&vote.previous>0)cards+=card('Comparable recorded-vote change',signed(vote.change),`${vote.percent>=0?'+':'−'}${Math.abs(vote.percent).toFixed(1)}% · ${vote.count} matched contests<br>Baseline: ${years(vote.years)}`);
 if(d.tipping)cards+=card('Presidential tipping-point state',link(d.tipping),`${pp(d.tipping.points)} popular-vote margin · ${d.tipping.ev} electoral votes`,d.electoral.winnerParty);
 const closeBody=`<p>Winner minus the leading named opponent, divided by final candidate votes. Ties, unopposed races and unresolved denominators are not ranked. Showing ${Math.min(6,d.closest.length)} of ${d.closest.length} rankable regular contests.</p><ol class="national-race-list">${d.closest.slice(0,6).map(r=>`<li><span>${link(r)}<small>${esc(r.outcome.winner.name)} over ${esc(r.outcome.runner.name)}${r.roundLabel?' · '+esc(r.roundLabel):''}</small></span><strong class="insight-${tone(r.outcome.winner.party)}">${pp(r.outcome.points)}<small>${fmt(r.outcome.gap)} votes</small></strong></li>`).join('')}</ol>`;
 let panels=d.closest.length?detail('Closest races',closeBody):'';
 if(d.pairs.length)panels+=detail(`Winning-party changes <small>${d.flips.length} / ${d.pairs.length} comparable contests</small>`,`<p>Compared with each contest’s previous comparable regular election, not necessarily the incumbent’s party on election day. A state can hold several Senate seats; these are seat-specific comparisons. House matches exclude unverified boundary changes.</p>${d.flips.length?'<ul class="national-race-list">'+d.flips.map(p=>`<li><span>${link(p.current)}<small>${p.previous.year} → ${p.current.year}</small></span><strong>${esc(p.before.winner.party)} → ${esc(p.now.winner.party)}</strong></li>`).join('')+'</ul>':'<p>No winning-party changes in this matched coverage.</p>'}`);
 if(d.shifts.length)panels+=detail('Largest partisan shifts',`<p>Change in D–R two-party margin, excluding other candidates. Both elections must have one named Democratic and one named Republican candidate with positive votes. Showing the ${Math.min(6,d.shifts.length)} largest absolute nonzero changes among ${d.shifts.length} ranked pairs.</p><ol class="national-race-list">${d.shifts.slice(0,6).map(p=>`<li><span>${link(p.current)}<small>${p.previous.year} → ${p.current.year}</small></span><strong class="insight-${p.shift>0?'dem':'rep'}">${pp(p.shift)}<small>Toward ${p.shift>0?'Democrats':'Republicans'}</small></strong></li>`).join('')}</ol>`);
 if(d.outcomes.length)panels+=detail(office==='governor'?'Governorships won in audited contests':'Party wins in audited contests',`<p>${office==='presidential'?'Statewide popular-vote wins, including D.C.; these are not electoral-vote totals.':office==='senate'?'Wins among the usable regular contests in this archive, not the composition of the whole Senate.':office==='governor'?'Only the governorships contested in this archive year. This is not party control of all 50 governorships.':'Wins in audited regular district contests; incomplete vote records are excluded, so these counts can differ from the full chamber.'}</p><ul class="insight-win-list">${['D','R','O'].map(p=>`<li><span>${partyName(p)}</span><strong>${d.partyWins[p]}</strong><span class="insight-mini-track" aria-hidden="true"><i class="insight-${tone(p)}" style="width:${(d.partyWins[p]/d.outcomes.length*100).toFixed(2)}%"></i></span></li>`).join('')}</ul>${office==='governor'&&d.pairs.length?`<p>Election-to-election gains in the matched states: ${['D','R','O'].map(p=>`${partyName(p)} ${signed(d.flips.filter(x=>(['D','R'].includes(x.now.winner.party)?x.now.winner.party:'O')===p).length-d.flips.filter(x=>(['D','R'].includes(x.before.winner.party)?x.before.winner.party:'O')===p).length)}`).join('; ')}. Party switches between elections and unopposed/missing records are not inferred.</p>`:''}`);
 if(d.specialOutcomes.length)panels+=detail('Special-election results — separate coverage',`<p>These ${d.specialOutcomes.length} usable final special contests are separate from the regular-cycle vote totals, shifts and party-change counts above. No pre-election incumbent party or regular-seat comparison is inferred.</p><ul class="national-race-list">${d.specialOutcomes.map(r=>`<li><span>${link(r)}<small>${esc(r.outcome.winner.name)} · ${esc(r.roundLabel||'Special election')}</small></span><strong class="insight-${tone(r.outcome.winner.party)}">${r.outcome.points===null?'Margin unavailable':pp(r.outcome.points)}<small>${r.outcome.gap===null?'':fmt(r.outcome.gap)+' votes'}</small></strong></li>`).join('')}</ul>`);
 if(d.history.length>1){
  const max=Math.max(...d.history.map(r=>r.votes),1);
  panels+=detail('Historical vote comparison',`<p>${office==='senate'?'Six-year spacing follows the Senate class cycle.':office==='house'?'Two-year spacing follows regular House cycles.':'Four-year spacing provides election-cycle context.'} Bars show the sum of usable regular final-tabulation candidate votes, not eligible-voter turnout or unique people. Coverage and contest rounds can differ; use the counts beside each bar. This chart does not turn incomplete totals into national participation rates.</p><ul class="national-history">${d.history.map(r=>`<li><a href="${esc(r.url)}">${r.year}</a><span class="insight-mini-track" aria-hidden="true"><i style="width:${(r.votes/max*100).toFixed(2)}%"></i></span><strong>${fmt(r.votes)}<small>${r.count} / ${r.available} contests</small></strong></li>`).join('')}</ul>`);
 }
 let notes=[`${d.auditedCount} of ${d.available} stored regular contests have usable final vote totals. ${d.specials} stored special contests are excluded from these regular-election totals; preliminary rounds are never counted twice.`,
 'Other / independent groups retain source labels but transitions between two different minor-party labels are not classified as party flips. Margins use final candidate votes. RCV final rounds use continuing ballots and runoffs use the decisive round; mixing these totals does not measure unique voters or turnout. A same-party contest can be close without measuring a Democratic–Republican swing.',
 office==='house'?'Multi-district House comparisons are enabled only for the independently checked 2022–2024 unchanged-boundary states. Alabama, Georgia, Louisiana, New York and North Carolina are excluded from that 2022–2024 multi-district comparison. Earlier comparisons are restricted to stable statewide at-large seats. Matching district numbers alone does not establish matching voters.':office==='senate'?'Senate comparisons match the same state, regular class cycle and final round. A change from the previous two-year national Senate map is not labeled a seat swing. Special elections and disputed outcomes are excluded.':office==='governor'?'Governor comparisons use the preceding regular cycle for each state (two years in New Hampshire and Vermont; four in the other states), with the same round and vote basis; baseline years can differ. These results do not establish all 50 incumbent officeholders.':'Presidential comparisons require the immediately preceding four-year election. New states and D.C. enter only when archived. Alabama’s 1960 combined Kennedy/unpledged-elector returns cannot support a candidate-specific national popular margin or a party comparison for that state.',
 `${d.pairs.length} comparable vote pairs and ${d.shifts.length} nonzero two-party shifts are available. Missing or unresolved nearest contests are not replaced by a more distant convenient baseline.`,
 d.chamber?'Chamber control is independently sourced from the House Historian, including the following Congress and the source’s exceptions. It is not inferred from the races contested here. '+d.chamber.note:'',
 d.tipping?'Tipping point: order the electoral winner’s states from strongest to weakest popular-vote margin and identify the state crossing the electoral majority. Maine/Nebraska district margins are unavailable: the result is shown only when every possible placement of their winner-awarded electors produces the same tipping state. This is a descriptive ordering, not a prediction or a uniform-swing simulation.':office==='presidential'?'Tipping point is omitted without verified year-specific electoral awards and an unambiguous majority-crossing calculation; modern electoral allocations are never applied to older years.':'',
 ...d.notes].filter(Boolean);
 const sources=[['Archive methodology','/methodology#national-election-analysis'],...(d.chamber||d.presidency?[['Official congressional / presidential history',d.chamber?.source||d.presidency.source]]:[]),...(d.electoral?[['National Archives electoral results',d.electoral.source]]:[]),...(office==='house'?[['Census boundary comparison',d.boundarySource]]:[])];
 return `<div class="insights-inner"><header class="insights-heading"><div><span class="insights-eyebrow">THE NATIONAL PICTURE</span><h2 id="national-analysis-heading">${d.year} Election Analysis</h2><p>${nationalTitles[office]} results · United States</p></div><a href="/methodology#national-election-analysis">Sources &amp; calculations</a></header>${resultOverview(d,'United States')}<p class="national-overview">${esc(overview)}</p><div class="insight-stats">${cards}</div><div class="insight-panels national-panels">${panels}</div><p class="insight-coverage">Archive coverage: ${d.auditedCount} / ${d.available} regular contests passed the vote-total checks. Comparisons and party-change counts cover matched records only.</p><details class="insight-coverage"><summary>Coverage, definitions &amp; sources</summary><ul>${notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul><p>${sources.filter(([,u])=>u).map(([n,u])=>`<a href="${esc(u)}">${esc(n)}</a>`).join(' · ')}</p></details></div>`;
}
