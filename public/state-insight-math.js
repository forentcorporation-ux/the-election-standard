// All calculations run offline at build time. No inferred or rescaled returns.
const sum=values=>values.reduce((n,v)=>n+v,0);
const key=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,'');
const major=p=>p==='D'||p==='R';
const grouped=r=>r.grouped||/^(?:other candidates|others?|write[- ]?ins?|scatter(?:ed|ing)?)(?: \(|$)/i.test(r.name);
export const drMargin=r=>r.rep>0&&r.dem>0?(r.dem-r.rep)/(r.dem+r.rep)*100:null;
export function resultMargin(record){
 const rows=record.rows.filter(r=>Number.isFinite(r.votes)).sort((a,b)=>b.votes-a.votes);
 const [a,b]=rows;
 return record.final&&record.denominator>0&&a&&b&&!grouped(a)&&!grouped(b)&&a.votes!==b.votes
  ? {winner:a,runner:b,votes:a.votes-b.votes,points:(a.votes-b.votes)/record.denominator*100}:null;
}
export function comparableState(a,b){
 return Boolean(a?.comparisonKey&&a.comparisonKey===b?.comparisonKey&&b.year<a.year&&a.final&&b.final&&a.denominator>0&&b.denominator>0);
}
const sameArea=(a,b)=>a.id===b.id&&a.name.toLowerCase().replace(/ county$/,'')===b.name.toLowerCase().replace(/ county$/,'');
export function calculateStateInsights(current,archive=[]){
 const outcome=resultMargin(current);
 if(!outcome)return null;
 const ordered=archive.filter(r=>comparableState(current,r)).sort((a,b)=>b.year-a.year);
 const previous=ordered[0];
 const historical=[current,...ordered].filter(r=>resultMargin(r));
 const rank=historical.length>1?{position:1+historical.filter(r=>resultMargin(r).points<outcome.points-1e-9).length,count:historical.length,firstYear:Math.min(...historical.map(r=>r.year))}:null;
 const canTwoParty=record=>record.rows.filter(r=>r.party==='D').length===1&&record.rows.filter(r=>r.party==='R').length===1&&drMargin(record)!==null;
 const twoParty=current.majorComplete&&canTwoParty(current);
 const eligible=current.areas.filter(a=>a.total>0&&a.rep>0&&a.dem>0&&a.namedMajor&&a.other<Math.max(a.rep,a.dem));
 const closest=twoParty&&eligible.length?eligible.filter(a=>drMargin(a)!==null).sort((a,b)=>Math.abs(drMargin(a))-Math.abs(drMargin(b))||a.name.localeCompare(b.name))[0]:null;
 const matched=previous&&twoParty&&previous.majorComplete&&canTwoParty(previous)?eligible.flatMap(a=>{
  const prior=previous.areas.find(b=>sameArea(a,b));
  return prior?.namedMajor&&prior.rep>0&&prior.dem>0&&prior.other<Math.max(prior.rep,prior.dem)?[{...a,shift:drMargin(a)-drMargin(prior),previousParty:prior.dem===prior.rep?'tie':prior.dem>prior.rep?'D':'R',nextParty:a.dem===a.rep?'tie':a.dem>a.rep?'D':'R'}]:[];
 }):[];
 const demShift=matched.filter(a=>a.shift>0.000000001).sort((a,b)=>b.shift-a.shift||a.name.localeCompare(b.name))[0]||null;
 const repShift=matched.filter(a=>a.shift<-.000000001).sort((a,b)=>a.shift-b.shift||a.name.localeCompare(b.name))[0]||null;
 const flips=matched.filter(a=>major(a.previousParty)&&major(a.nextParty)&&a.previousParty!==a.nextParty).sort((a,b)=>Math.abs(b.shift)-Math.abs(a.shift)||a.name.localeCompare(b.name));
 // A county's contribution is winner votes MINUS runner votes, not total population/votes.
 const candidateCount=(area,candidate)=>area.rows.find(r=>!grouped(r)&&key(r.name)===key(candidate.name))?.votes;
 const contributions=current.areas.map(a=>({...a,win:candidateCount(a,outcome.winner),lose:candidateCount(a,outcome.runner)}));
 const contributionComplete=current.countyRoundComparable!==false&&contributions.length>0&&contributions.every(a=>Number.isFinite(a.win)&&Number.isFinite(a.lose))&&sum(contributions.map(a=>a.win))===outcome.winner.votes&&sum(contributions.map(a=>a.lose))===outcome.runner.votes;
 const positiveContributions=contributionComplete?contributions.map(a=>({...a,net:a.win-a.lose})).filter(a=>a.net>0).sort((a,b)=>b.net-a.net||a.name.localeCompare(b.name)):[];
 // Winner shares are only calculated when the entire stored county tally reconciles.
 const countyWinners=current.fullCountyReconciliation?current.areas.filter(a=>a.total>0&&a.rows.length&&a.rows.every(r=>Number.isFinite(r.votes))&&sum(a.rows.map(r=>r.votes))===a.total).map(a=>{
  const sorted=[...a.rows].sort((x,y)=>y.votes-x.votes);
  return {...a,winner:sorted[0],tied:sorted[0]?.votes===sorted[1]?.votes};
 }).filter(a=>!grouped(a.winner)&&(!a.rows[1]||!grouped([...a.rows].sort((x,y)=>y.votes-x.votes)[1]))):[];
 const winDistribution=countyWinners.length?current.rows.filter(r=>!grouped(r)).map(r=>({name:r.name,party:r.party,count:countyWinners.filter(a=>!a.tied&&key(a.winner.name)===key(r.name)).length})):[];
 const ties=countyWinners.filter(a=>a.tied).length;
 const known=sum(winDistribution.map(r=>r.count))+ties===countyWinners.length;
 return {office:current.office,state:current.state,year:current.year,raceId:current.raceId,label:current.label,source:current.source,countySource:current.countySource,
  outcome,previousYear:previous?.year??null,
  swing:previous&&canTwoParty(current)&&canTwoParty(previous)?drMargin(current)-drMargin(previous):null,
  totalChange:previous&&current.totalBasis===previous.totalBasis?{votes:current.denominator-previous.denominator,percent:(current.denominator-previous.denominator)/previous.denominator*100,previous:previous.denominator,current:current.denominator}:null,
  closest:closest?{...closest,points:Math.abs(drMargin(closest)),ties:eligible.filter(a=>Math.abs(Math.abs(drMargin(a))-Math.abs(drMargin(closest)))<1e-9).length}:null,demShift:demShift?{...demShift,ties:matched.filter(a=>Math.abs(a.shift-demShift.shift)<1e-9).length}:null,repShift:repShift?{...repShift,ties:matched.filter(a=>Math.abs(a.shift-repShift.shift)<1e-9).length}:null,flips,matchedCount:matched.length,
  positiveContributions,contributionComplete,
  winDistribution:known?winDistribution:[],countyWinDenominator:known?countyWinners.length:0,tiedCount:known?ties:0,
  historicalRank:rank,history:historical.slice().sort((a,b)=>b.year-a.year).slice(0,7).map(r=>({year:r.year,points:resultMargin(r).points,party:resultMargin(r).winner.party})),
  coverage:{available:current.areas.length,eligible:eligible.length,fullReconciliation:current.fullCountyReconciliation,majorReconciliation:current.majorComplete,notes:[...new Set([...current.notes,...(previous?.notes||[])])]},
 };
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('en-US');
const signed=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
const pp=n=>Math.abs(n).toFixed(2)+' pp';
const tone=party=>party==='D'?'dem':party==='R'?'rep':'other';
const link=area=>`<a href="${esc(area.url)}" data-insight-county="${esc(area.id)}">${esc(area.name)} <span aria-hidden="true">↗</span></a>`;
const card=(title,value,detail,kind='')=>`<article class="insight-stat ${kind}"><h3>${title}</h3><strong class="insight-value">${value}</strong><p>${detail}</p></article>`;
export function renderStateInsights(data){
 if(!data)return '';
 const o=data.outcome;
 let cards=card('Winning margin',pp(o.points),`${esc(o.winner.name)} over ${esc(o.runner.name)}<br><b>${fmt(o.votes)}</b> votes`,tone(o.winner.party));
 if(data.swing!==null)cards+=card(`Political swing · ${data.previousYear} → ${data.year}`,pp(data.swing),`${Math.abs(data.swing)<.005?'Essentially unchanged':`Toward ${data.swing>0?'Democrats':'Republicans'}`}<br>D–R two-party margin`,data.swing>0?'dem':data.swing<0?'rep':'');
 if(data.totalChange)cards+=card('Change in recorded votes',signed(data.totalChange.votes),`${data.totalChange.percent>=0?'+':'−'}${Math.abs(data.totalChange.percent).toFixed(1)}% since ${data.previousYear}<br>Same recorded vote basis`);
 if(data.historicalRank)cards+=card('Historical competitiveness',`#${data.historicalRank.position}<small> / ${data.historicalRank.count}</small>`,`Closest margin first · tied ranks shared<br>Comparable archived contests since ${data.historicalRank.firstYear}`);
 if(data.closest)cards+=card('Closest county / equivalent',pp(data.closest.points),`${link(data.closest)}${data.closest.ties>1?` · tied with ${data.closest.ties-1} other area(s)`:""}<br>Smallest absolute D–R two-party margin`);
 if(data.demShift)cards+=card('Largest Democratic shift',pp(data.demShift.shift),`${link(data.demShift)}${data.demShift.ties>1?` · ${data.demShift.ties}-way tie`:""}<br>Two-party margin · ${data.previousYear} → ${data.year}`,'dem');
 if(data.repShift)cards+=card('Largest Republican shift',pp(data.repShift.shift),`${link(data.repShift)}${data.repShift.ties>1?` · ${data.repShift.ties}-way tie`:""}<br>Two-party margin · ${data.previousYear} → ${data.year}`,'rep');
 let panels='';
 if(data.matchedCount){
  panels+=`<details class="insight-detail"><summary><span><b>${data.flips.length}</b> D–R county flips <small>among ${data.matchedCount} matched reporting areas</small></span><span aria-hidden="true">＋</span></summary><p>Flips compare Democratic and Republican two-party leads; ties and minor-party transitions are excluded.</p>${data.flips.length?'<ul class="insight-county-list">'+data.flips.map(a=>`<li>${link(a)}<span class="insight-${tone(a.nextParty)}">${a.previousParty} → ${a.nextParty} · ${pp(a.shift)}</span></li>`).join('')+'</ul>':'<p>No Democratic–Republican flips in the matched returns.</p>'}</details>`;
 }
 if(data.positiveContributions.length){
  const top=data.positiveContributions.slice(0,5),max=top[0].net;
  panels+=`<details class="insight-detail"><summary><span>Where the winning margin came from</span><span aria-hidden="true">＋</span></summary><p>${esc(o.winner.name)} minus ${esc(o.runner.name)} in each reporting area. Showing the five largest positive contributions; opposing county margins offset these gains.</p><ol class="insight-contributions">${top.map(a=>`<li>${link(a)}<strong>+${fmt(a.net)} votes</strong><span class="insight-mini-track" aria-hidden="true"><i class="insight-${tone(o.winner.party)}" style="width:${(a.net/max*100).toFixed(2)}%"></i></span></li>`).join('')}</ol></details>`;
 }
 if(data.winDistribution.length){
  panels+=`<details class="insight-detail"><summary><span>Counties won by candidate <small>${data.countyWinDenominator} usable reporting areas</small></span><span aria-hidden="true">＋</span></summary><p>Each county or equivalent counts once, regardless of population. Denominator: ${data.countyWinDenominator} reconciled, itemized reporting areas; ties remain in that denominator.</p><ul class="insight-win-list">${data.winDistribution.map(r=>`<li><span>${esc(r.name)}</span><strong>${(r.count/data.countyWinDenominator*100).toFixed(1)}% <small>${r.count} / ${data.countyWinDenominator}</small></strong><span class="insight-mini-track" aria-hidden="true"><i class="insight-${tone(r.party)}" style="width:${(r.count/data.countyWinDenominator*100).toFixed(2)}%"></i></span></li>`).join('')}${data.tiedCount?`<li><span>Tied areas</span><strong>${data.tiedCount}</strong></li>`:''}</ul></details>`;
 }
 if(data.history.length>1){
  const max=Math.max(...data.history.map(r=>r.points),1);
  panels+=`<details class="insight-detail"><summary><span>Competitiveness over time</span><span aria-hidden="true">＋</span></summary><p>Winning margin in percentage points. Shorter bars indicate closer contests; this ranks available comparable archive records, not all elections ever held.</p><ul class="insight-history">${data.history.map(r=>`<li><span>${r.year}</span><span class="insight-mini-track" aria-hidden="true"><i class="insight-${tone(r.party)}" style="width:${(r.points/max*100).toFixed(2)}%"></i></span><strong>${pp(r.points)}</strong></li>`).join('')}</ul></details>`;
 }
 const coverage=data.coverage;
 const limits=[`${coverage.available} county/reporting-area records available in this archive.`,data.swing!==null?'Political swing and county shifts use (Democratic − Republican) ÷ (Democratic + Republican), excluding other candidates. Winning margins use the stated candidate-vote denominator.':'Political swing is omitted without a comparable regular contest and usable Democratic/Republican totals.',
  !coverage.fullReconciliation?'The full county tally does not reconcile with statewide candidate votes; candidate county-win shares are omitted.':'County-win shares refer only to usable itemized reporting areas.',
  !data.contributionComplete?'County contributions are omitted unless both leading candidates’ county sums reconcile exactly with their statewide tallies.':'County contributions use raw winner-minus-runner vote differences; no votes are estimated.',
  data.previousYear?`Previous comparable archived contest: ${data.previousYear}. Matching reporting-area codes and names cannot prove unchanged historical boundaries.`:'No comparable earlier archived contest was identified. Historical swing and vote-change claims are omitted.',
  ...coverage.notes];
 return `<div class="insights-inner"><header class="insights-heading"><div><span class="insights-eyebrow">THE RESULTS, EXPLAINED</span><h2 id="state-insights-heading">Election Insights</h2><p>${esc(data.state)} · ${data.year} · ${esc(data.label)}</p></div><a href="/methodology#state-election-insights">How we calculate this ↗</a></header><div class="insight-stats">${cards}</div>${panels?`<div class="insight-panels">${panels}</div>`:''}<p class="insight-coverage">${coverage.majorReconciliation?`${coverage.available} archived county/reporting areas. County metrics use reconciled returns; comparisons match area codes and names.`:"County metrics are limited or omitted because the archived returns do not establish complete, comparable statewide coverage."}</p><details class="insight-coverage"><summary>Coverage &amp; calculation notes</summary><ul>${limits.map(n=>`<li>${esc(n)}</li>`).join('')}</ul><p>${data.source?`<a href="${esc(data.source)}">Statewide source ↗</a>`:''}${data.countySource?` · <a href="${esc(data.countySource)}">County source ↗</a>`:''}</p></details></div>`;
}
