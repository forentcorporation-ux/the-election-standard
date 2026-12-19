import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {calculateStateInsights,renderStateInsights,drMargin} from '../public/state-insight-math.js';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const candidate=(name,party,votes)=>({name,party,votes});
const area=(id,name,rep,dem)=>({id,name,rep,dem,other:0,total:rep+dem,namedMajor:true,rows:[candidate('Dem Candidate','D',dem),candidate('Rep Candidate','R',rep)],url:'/presidential/2024/test/'+id});
const record=(year,areas)=>({office:'presidential',state:'Example',year,raceId:'',label:'Presidential election',source:'https://example.org/official',rows:[candidate('Dem Candidate','D',areas.reduce((n,a)=>n+a.dem,0)),candidate('Rep Candidate','R',areas.reduce((n,a)=>n+a.rep,0))],denominator:areas.reduce((n,a)=>n+a.total,0),rep:areas.reduce((n,a)=>n+a.rep,0),dem:areas.reduce((n,a)=>n+a.dem,0),final:true,comparisonKey:'presidential:EX',totalBasis:'candidate-votes',majorComplete:true,fullCountyReconciliation:true,notes:[],areas});
const current=()=>record(2024,[area('a','Alpha County',20,80),area('b','Beta County',60,40),area('c','Gamma County',40,60)]);
const prior=()=>record(2020,[area('a','Alpha County',40,60),area('b','Beta County',40,60),area('c','Gamma County',60,40)]);

test('State metrics use explicit denominators, correct swing signs, net contributions and recorded-vote changes',()=>{
 const a=current(),b=prior();
 const data=calculateStateInsights(a,[a,b]);
 assert.equal(data.outcome.votes,60);assert.equal(data.outcome.points,20);
 assert.equal(data.swing,20-(160-140)/300*100);
 assert.equal(data.demShift.name,'Alpha County');assert.equal(data.demShift.shift,40);
 assert.equal(data.repShift.name,'Beta County');assert.equal(data.repShift.shift,-40);
 assert.equal(data.flips.length,2);assert.equal(data.matchedCount,3);
 assert.deepEqual(data.positiveContributions.map(a=>[a.name,a.net]),[['Alpha County',60],['Gamma County',20]]);
 assert.equal(data.totalChange.votes,0);
 assert.deepEqual(data.winDistribution.map(a=>[a.name,a.count]),[['Dem Candidate',2],['Rep Candidate',1]]);
 assert.equal(data.countyWinDenominator,3);
 assert.equal(data.closest.ties,2);assert.equal(data.closest.points,20);
 assert.equal(data.historicalRank.position,2);assert.equal(data.historicalRank.count,2);
 assert.equal(drMargin({rep:0,dem:100}),null);
});

test('Previous comparable election excludes different Senate cycles, special/first rounds, future records and missing vote bases',()=>{
 const now={...current(),comparisonKey:'senate:class-1'};
 const correct={...prior(),year:2018,comparisonKey:'senate:class-1'};
 const wrong={...prior(),year:2022,comparisonKey:'senate:class-3'};
 const future={...prior(),year:2030,comparisonKey:'senate:class-1'};
 const bad={...prior(),year:2023,comparisonKey:'senate:class-1',final:false};
 const data=calculateStateInsights(now,[correct,wrong,future,bad]);
 assert.equal(data.previousYear,2018);assert.equal(data.history.length,2);
 assert.equal(calculateStateInsights({...now,final:false},[correct]),null);
 assert.equal(calculateStateInsights({...now,denominator:null},[correct]),null);
});

test('Partial counties cannot produce complete county-win shares, unmatched shifts or fabricated contributions',()=>{
 const a={...current(),areas:current().areas.slice(0,2),fullCountyReconciliation:false,majorComplete:false};
 const data=calculateStateInsights(a,[prior()]);
 assert.deepEqual(data.winDistribution,[]);assert.equal(data.contributionComplete,false);
 assert.equal(data.demShift,null);assert.equal(data.closest,null);assert.equal(data.matchedCount,0);
 assert.notEqual(data.swing,null,'Verified statewide swing does not depend on county coverage');
 const changed=prior();changed.areas[0].name='Renamed reporting unit';
 const pair=calculateStateInsights(current(),[changed]);assert.equal(pair.matchedCount,2);
});

test('Ties and absent opposition do not become wins, flips or manufactured margins',()=>{
 const a=current();a.areas=[area('t','Tied County',50,50),...a.areas];a.fullCountyReconciliation=false;
 const data=calculateStateInsights(a,[prior()]);
 assert.equal(data.closest.points,0);assert.equal(data.flips.some(a=>a.id==='t'),false);
 assert.equal(calculateStateInsights({...a,rows:[candidate('A','D',100)]},[]),null);
 assert.equal(calculateStateInsights({...a,rows:[candidate('A','D',50),candidate('B','R',50)]},[]),null);
});

test('Same-party and minor-party contests use named opponents and do not invent Democratic–Republican swing',()=>{
 const a=current();a.rows=[candidate('A','D',180),candidate('B','D',120)];a.rep=0;a.dem=300;
 const data=calculateStateInsights(a,[{...a,year:2020}]);
 assert.equal(data.outcome.runner.name,'B');assert.equal(data.swing,null);assert.equal(data.demShift,null);
 const minor={...current(),rows:[candidate('Independent','O',180),candidate('A','D',120)]};
 assert.equal(calculateStateInsights(minor,[]).outcome.winner.party,'O');
});

test('Insight markup has crawlable county links, escaping, accessible values and explicit coverage notes',()=>{
 const data=calculateStateInsights(current(),[prior()]);data.state='<script>bad</script>';
 const html=renderStateInsights(data);
 assert.match(html,/Election Insights/);assert.match(html,/href="\/presidential\/2024\/test\/a" data-insight-county="a"/);
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>bad/);
 assert.match(html,/Coverage &amp; calculation notes/);assert.match(html,/two-party/);
 assert.match(html,/opposing county margins offset/);assert.match(html,/33\.3%/);
});

test('Real state, county and House routes contain correctly scoped precomputed insights before JavaScript',async()=>{
 const get=async path=>(await worker.fetch(new Request('https://theelectionstandard.com'+path),env)).text();
 const html=await get('/presidential/2024/washington');
 assert.match(html,/id="state-election-insights"[^>]*data-insight-key="presidential-2024-53:"/);
 assert.match(html,/Election Insights/);assert.match(html,/Winning margin/);
 assert.ok(html.indexOf('id="state-election-insights"')>html.indexOf('id="map-frame"'));
 assert.ok(html.indexOf('id="state-election-insights"')<html.indexOf('class="card listing explorer-list"'));
 assert.match(html,/href="\/presidential\/2024\/washington\//);
 assert.doesNotMatch(await get('/presidential/2024'),/<h2 id="state-insights-heading">/);
 const county=await get('/presidential/2024/washington/king-county');
 assert.match(county,/<h2 id="state-insights-heading">Election Insights<\/h2><p>King County · Washington · 2024/);
 const house=await get('/house/2024/washington');
 assert.match(house,/<h2 id="state-insights-heading">Election Insights<\/h2><p>Washington · 2024 · All regular U.S. House districts/);
 const ny=await get('/senate/2016/new-york');assert.match(ny,/Election Insights/);assert.match(ny,/43\.44 pp/);
 const runoff=await get('/senate/2022/georgia?race=0');assert.doesNotMatch(runoff,/<h2 id="state-insights-heading">/);
 const sameParty=await get('/senate/2016/california');assert.match(sameParty,/Election Insights/);assert.doesNotMatch(sameParty,/Political swing ·/);
 const payload=JSON.parse(await readFile('dist/data/state-insights/presidential-2024-36.json','utf8'));
 assert.doesNotMatch(payload.default,/Largest Democratic shift|Counties won by candidate|Closest county \/ equivalent/);
});

test('Different county tabulation rounds cannot produce candidate contribution claims',()=>{
 const data=calculateStateInsights({...current(),countyRoundComparable:false,majorComplete:false,fullCountyReconciliation:false},[prior()]);
 assert.equal(data.contributionComplete,false);
 assert.deepEqual(data.positiveContributions,[]);
 assert.equal(data.closest,null);
});

test('Map filters discard stale responses and load correctly scoped county and House insights',async()=>{
 const {mountStateInsights}=await import('../public/state-insights.js');
 const section={dataset:{},hidden:true,innerHTML:'',addEventListener(){}};
 const root={querySelector:()=>section};
 const original=globalThis.fetch,pending=[];
 globalThis.fetch=()=>new Promise(resolve=>pending.push(resolve));
 try{
  const controller=mountStateInsights(root);
  const first=controller.update('senate',2020,'01');
  const second=controller.update('senate',2022,'02');
  pending[1]({ok:true,json:async()=>({default:'Current state',races:{}})});await second;
  assert.equal(section.innerHTML,'Current state');assert.equal(section.hidden,false);
  pending[0]({ok:true,json:async()=>({default:'Stale state',races:{}})});await first;
  assert.equal(section.innerHTML,'Current state');
  const county=controller.update('senate',2022,'02','','02001');
  assert.equal(section.hidden,true);assert.equal(section.innerHTML,'');
  pending[2]({ok:true,json:async()=>({})});await county;
  assert.equal(section.hidden,true);assert.equal(section.innerHTML,'');
  const house=controller.update('house',2022,'02');
  assert.equal(section.hidden,true);
  pending[3]({ok:true,json:async()=>({default:'House state',races:{}})});await house;
  assert.equal(section.innerHTML,'House state');assert.equal(section.hidden,false);
  await controller.update('senate',2022,'02');assert.equal(section.innerHTML,'Current state');
 }finally{globalThis.fetch=original;}
});
