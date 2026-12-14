import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {analyzeNational,auditedOutcome,comparableNational,renderNationalAnalysis,robustTippingPoint,twoPartyMargin} from '../public/national-analysis-math.js';
import {mountNationalAnalysis} from '../public/national-analysis.js';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const rows=(d,r)=>[{name:'D Candidate',party:'D',label:'Democratic',votes:d},{name:'R Candidate',party:'R',label:'Republican',votes:r}];
const race=(year,code,d,r,extra={})=>({office:'presidential',year,code,name:'State '+code,url:`/presidential/${year}/state-${code}`,rows:rows(d,r),total:d+r,final:true,validVotes:true,special:false,basis:'candidate-votes',round:'general',...extra});
const election=(year,records,office='presidential')=>({year,office,records,notes:[]});
const boundary={source:'https://www.census.gov/example',intervals:[{previous:2022,current:2024,excludedStates:['36']}]};

test('National margins retain full vote denominators and two-party shifts exclude other candidates',()=>{
 const now=race(2024,'01',60,30);now.rows.push({name:'Other candidates',party:'O',votes:10});now.total=100;
 assert.equal(auditedOutcome(now).points,30);assert.ok(Math.abs(twoPartyMargin(now)-100/3)<1e-9);
 const prior=race(2020,'01',40,60);
 const data=analyzeNational(election(2024,[now]),[election(2020,[prior])]);
 assert.equal(data.flips.length,1);assert.ok(Math.abs(data.shifts[0].shift-(100/3+20))<1e-9);
 assert.equal(data.comparableVotes.change,0);assert.equal(data.totalVotes,100);
});

test('Only one decisive regular contest contributes votes; specials and unresolved votes cannot create false close races',()=>{
 const normal=race(2024,'01',51,49),special=race(2024,'02',500,501,{special:true}),invalid=race(2024,'03',70,30,{validVotes:false});
 const d=analyzeNational(election(2024,[normal,special,invalid]),[]);
 assert.equal(d.available,2);assert.equal(d.auditedCount,1);assert.equal(d.totalVotes,100);assert.equal(d.closest.length,1);assert.equal(d.specials,1);
 assert.equal(auditedOutcome({...normal,final:false}),null);
 assert.equal(auditedOutcome(race(2024,'01',50,50)),null);
 assert.equal(auditedOutcome(race(2024,'01',100,0)).points,null,'Zero-vote opposition cannot manufacture a competitive margin');
 assert.equal(auditedOutcome({...normal,rows:[{name:'Write-ins',party:'O',votes:100}]}),null);
 assert.equal(auditedOutcome({...normal,rows:[{name:'Named',party:'D',votes:100}]}).points,null);
});

test('Same-party contests can be ranked closely while two-party swing remains unavailable',()=>{
 const now=race(2024,'01',51,49);now.rows[1].party='D';
 assert.equal(auditedOutcome(now).points,2);assert.equal(twoPartyMargin(now),null);
 const d=analyzeNational(election(2024,[now]),[election(2020,[race(2020,'01',51,49)])]);
 assert.equal(d.shifts.length,0);
});

test('Senate comparisons match the six-year seat cycle and never jump over incompatible or invalid preceding contests',()=>{
 const now=race(2024,'01',60,40,{office:'senate',termCycle:2});
 const wrong=race(2022,'01',30,70,{office:'senate',termCycle:0});
 const correct=race(2018,'01',40,60,{office:'senate',termCycle:2});
 assert.equal(comparableNational(now,wrong),false);assert.equal(comparableNational(now,correct),true);
 const d=analyzeNational(election(2024,[now],'senate'),[election(2022,[wrong],'senate'),election(2018,[correct],'senate')]);
 assert.equal(d.pairs[0].previous.year,2018);
 for(const bad of [{...correct,validVotes:false},{...correct,final:false},{...correct,round:'runoff'}]){
  const older={...correct,year:2012};
  assert.equal(analyzeNational(election(2024,[now],'senate'),[election(2018,[bad],'senate'),election(2012,[older],'senate')]).pairs.length,0);
 }
});

test('House comparisons require a checked unchanged-boundary interval or stable statewide at-large geography',()=>{
 const current=race(2024,'06',60,40,{office:'house',district:'13'}),previous={...current,year:2022};
 assert.equal(comparableNational(current,previous,boundary),true);
 assert.equal(comparableNational({...current,code:'36'},{...previous,code:'36'},boundary),false);
 assert.equal(comparableNational({...current,year:2020},{...previous,year:2018},boundary),false);
 assert.equal(comparableNational({...current,year:2020,district:'0',atLarge:true},{...previous,year:2018,district:'0',atLarge:true},boundary),true);
 assert.equal(comparableNational({...current,district:'0',atLarge:true},previous,boundary),false);
});

test('Governor comparisons respect two-year and four-year schedules and preserve actual baseline years',()=>{
 const nh=race(2024,'33',60,40,{office:'governor'}),ca={...nh,code:'06'};
 assert.equal(comparableNational(nh,{...nh,year:2022}),true);
 assert.equal(comparableNational(ca,{...ca,year:2022}),false);
 assert.equal(comparableNational(ca,{...ca,year:2020}),true);
 assert.equal(comparableNational(ca,{...ca,year:2020,special:true}),false);
});

test('Congressional control comes from the official chamber record, not wins among races on the ballot',()=>{
 const now=race(2024,'01',60,40,{office:'senate',termCycle:2});
 const d=analyzeNational(election(2024,[now],'senate'),[],{control:{source:'https://history.house.gov/source',elections:{2024:{senate:'R',senateLabel:'Republicans',congress:119,term:'2025–2027'},2022:{senate:'D',senateLabel:'Democrats'}}}});
 assert.equal(d.partyWins.D,1);assert.equal(d.chamber.party,'R');assert.equal(d.chamber.previous,'D');
 const html=renderNationalAnalysis(d);assert.match(html,/119th Congress/);assert.match(html,/not the composition of the whole Senate/);
});

test('Presidential electoral and popular winners are distinguished; Alabama elector aggregation cannot produce a candidate margin',()=>{
 const now=race(2000,'01',60,40);
 const options={control:{source:'https://history.house.gov/source',elections:{2000:{presidency:'R'}}}};
 const d=analyzeNational(election(2000,[now]),[],options);
 assert.equal(d.popular.party,'D');assert.match(renderNationalAnalysis(d),/Electoral College winner and the popular-vote leader were from different parties/);
 const blocked=analyzeNational(election(1960,[{...now,year:1960,comparisonBlocked:true}]),[]);
 assert.equal(blocked.popular,null);assert.equal(blocked.closest.length,0);
});

test('Tipping points use verified year-specific awards and are withheld when split-state district placement is ambiguous',async()=>{
 const electoral=JSON.parse(await readFile('scripts/data/national/electoral-2024.json','utf8'));
 const records=Object.entries(electoral.awards).map(([code,a])=>race(2024,code,a.D?60:40,a.R?60:40));
 assert.equal(robustTippingPoint(records,electoral),null,'Tied margins cannot identify one tipping state');
 const ambiguous=Object.entries(electoral.awards).map(([code,a],i)=>race(2024,code,a.R?100:200,a.R?(code==='48'?101:1000+i):100));
 assert.equal(robustTippingPoint(ambiguous,electoral),null,'An unknown split-state block can cross 270 before the weakest full state');
 assert.equal(robustTippingPoint(records,{...electoral,awards:{}}),null);
 assert.equal(robustTippingPoint(records,null),null);
});

test('National overview and historical chart are crawlable and escape all data content',()=>{
 const now=race(2024,'01',60,40,{name:'<script>bad</script>'});
 const d=analyzeNational(election(2024,[now]),[election(2020,[race(2020,'01',40,60)])]);
 const html=renderNationalAnalysis(d);
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>bad/);
 assert.match(html,/href="\/presidential\/2024\/state-01" data-national-state="01"/);
 assert.match(html,/Historical vote comparison/);assert.match(html,/not eligible-voter turnout/);assert.match(html,/1 \/ 1 contests/);
});

test('Filter changes clear stale national HTML, preserve the latest response and reuse cached fragments',async()=>{
 const section={dataset:{},hidden:true,innerHTML:'',addEventListener(){}};
 const root={querySelector:()=>section},pending=[];const original=globalThis.fetch;
 globalThis.fetch=()=>new Promise(resolve=>pending.push(resolve));
 try{
  const instance=mountNationalAnalysis(root);
  const old=instance.update('house',2022,'');const current=instance.update('house',2024,'');
  pending[1]({ok:true,json:async()=>({html:'New election'})});await current;
  pending[0]({ok:true,json:async()=>({html:'Old election'})});await old;
  assert.equal(section.innerHTML,'New election');
  await instance.update('house',2024,'06');assert.equal(section.hidden,true);assert.equal(section.innerHTML,'');
  await instance.update('house',2024,'');assert.equal(section.innerHTML,'New election');
 }finally{globalThis.fetch=original;}
});

test('Real national pages server-render office-specific analysis; state/county and unknown routes retain their behavior',async()=>{
 const get=async path=>{const r=await worker.fetch(new Request('https://theelectionstandard.com'+path),env);return {status:r.status,html:await r.text()};};
 for(const office of ['presidential','senate','house','governor']){
  const r=await get('/'+office+'/2024');assert.equal(r.status,200);assert.match(r.html,/data-analysis-key="[^"]+-2024"/);assert.match(r.html,/2024 Election Analysis/);
  assert.ok(r.html.indexOf('id="national-election-analysis"')>r.html.indexOf('id="map-frame"'));
  assert.ok(r.html.indexOf('id="national-election-analysis"')<r.html.indexOf('class="card listing explorer-list"'));
 }
 const p2024=await get('/presidential/2024');assert.match(p2024.html,/Pennsylvania/);assert.match(p2024.html,/312 to 226/);
 const p2020=await get('/presidential/2020');assert.match(p2020.html,/Presidential tipping-point state/);assert.match(p2020.html,/Wisconsin/);
 const p1960=await get('/presidential/1960');assert.doesNotMatch(p1960.html,/Popular-vote margin<\/h3>/);
 const p2016=await get('/presidential/2016');assert.match(p2016.html,/Electoral College winner and the popular-vote leader were from different parties/);
 const house=await get('/house/2024');assert.match(house.html,/\/house\/2024\/california\?race=13/);
 const gov=await get('/governor/2016');assert.match(gov.html,/11 regular governor races/);assert.match(gov.html,/remaining two years/);
 for(const path of ['/presidential/2024/washington','/house/2024/california?race=13','/senate/2016/new-york','/governor/2024/washington']){
  const r=await get(path);assert.doesNotMatch(r.html,/<h2 id="national-analysis-heading">/);
 }
 const absent=await get('/house/2024/imaginary');assert.equal(absent.status,404);
});


test('Zero partisan change is not described as movement toward either party',()=>{
 const now=race(2024,'01',60,40),prior=race(2020,'01',60,40);
 const data=analyzeNational(election(2024,[now]),[election(2020,[prior])]);
 assert.equal(data.pairs.length,1);assert.equal(data.shifts.length,0);
 assert.doesNotMatch(renderNationalAnalysis(data),/0\.00 pp toward/);
});

test('Every generated national archive page renders analysis with the correct year and source links',async()=>{
 const coverage=JSON.parse(await readFile('dist/data/national-analysis/coverage.json','utf8'));
 assert.equal(coverage.length,108);
 for(const record of coverage){
  const path=`/${record.office}/${record.year}`;
  const response=await worker.fetch(new Request('https://theelectionstandard.com'+path),env);
  assert.equal(response.status,200,path);
  const html=await response.text();
  assert.match(html,new RegExp(`data-analysis-key="${record.office}-${record.year}"`),path);
  assert.match(html,new RegExp(`<h2 id="national-analysis-heading">${record.year} Election Analysis</h2>`),path);
  assert.match(html,/href="\/methodology#national-election-analysis"/,path);
 }
 for(const [year,state] of [[2020,'Wisconsin'],[2024,'Pennsylvania']]){
  const data=JSON.parse(await readFile(`dist/data/national-analysis/presidential-${year}.json`,'utf8'));
  assert.equal(data.stats.tipping,state);
 }
});


test('Georgia January 2021 runoffs retain separate regular/special totals and the correct congressional control context',async()=>{
 const response=await worker.fetch(new Request('https://theelectionstandard.com/senate/2021'),env);
 const html=await response.text();
 assert.match(html,/January runoffs from the 2020 election cycle/);
 assert.match(html,/117th Congress/);assert.match(html,/Special-election results/);
 assert.match(html,/Raphael Warnock/);assert.match(html,/georgia\?race=0sr/);
 const data=JSON.parse(await readFile('dist/data/national-analysis/senate-2021.json','utf8'));
 assert.equal(data.stats.available,1);assert.equal(data.stats.audited,1);assert.equal(data.stats.control,'Democrats');
});
