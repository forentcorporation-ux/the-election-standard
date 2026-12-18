import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateCountyInsights,renderCountyInsights,setCountyLeanRanks,countyInsight,historyShard} from '../public/local-insight-math.js';
import {prepareHouseInsights} from '../public/house-insight-math.js';
import {readFileSync} from 'node:fs';
const context={office:'presidential',code:'53',state:'Washington',name:'King County'};
const county=(year,drMargin=20,extra={})=>({year,drMargin,total:1000,demVotes:(100+drMargin)*5,repVotes:(100-drMargin)*5,insightBasis:'candidate votes',comparisonKey:'presidential:King County',runner:'Opponent',winner:'Winner',winnerVotes:600,runnerVotes:400,party:'dem',margin:20,...extra});
test('county metrics use prior records, ignore future years and normalize party names',()=>{
 const now=county(2024,30,{stateMargin:10,total:1200}),old=county(2020,10),future=county(2028,-10);
 setCountyLeanRanks([now,county(2024,40),county(2024,30)]);
 const result=calculateCountyInsights(now,[old,now,future],context);
 assert.equal(result.swing,20);assert.equal(result.votePercent,20);assert.equal(result.stateDifference,20);assert.equal(result.streak,2);
 assert.equal(result.winnerParty,'D');assert.deepEqual(result.leanRank,{position:2,count:3});
 assert.match(renderCountyInsights(result),/Election Insights/);
 assert.match(renderCountyInsights(result),/Political shift/);
 assert.doesNotMatch(renderCountyInsights(result),/2028/);
});
test('county refuses incompatible historical vote bases and stops streaks at gaps',()=>{
 const now=county(2024,30),old=county(2016,10),limited=county(2020,20,{insightBasis:'recorded two-party votes'});
 const result=calculateCountyInsights(now,[now,old,limited],context);
 assert.equal(result.previousYear,2016);assert.equal(result.streak,1);
 const only=calculateCountyInsights(now,[now,limited],context);
 assert.equal(only.previousYear,undefined);
});
test('House county totals do not imply candidate winners or historical district comparisons',()=>{
 const now=county(2024,20,{grouped:true,insightBasis:'reported party totals'});
 const result=calculateCountyInsights(now,[now,county(2020)],{...context,office:'house'});
 assert.equal(result.winner,undefined);assert.equal(result.previousYear,undefined);
 assert.match(renderCountyInsights(result),/historical county swings are withheld/i);
 assert.doesNotMatch(renderCountyInsights(result),/Winning margin/);
});
test('incomplete or round-specific county returns are not treated as final outcomes',()=>{
 const data=calculateCountyInsights(county(2024,20,{insightBasis:'reported local round votes',comparisonKey:null}),[],context);
 assert.equal(data.winner,undefined);
 assert.equal(calculateCountyInsights(county(2024,20,{insightBasis:null}),[],context),null);
});
test('race-specific county lookup never substitutes a different contest',()=>{
 const rows=[{year:2024,raceId:'a',insight:{name:'main'},alternateInsights:{b:{name:'alternate'}}}];
 assert.equal(countyInsight(rows,2024,'').name,'main');assert.equal(countyInsight(rows,2024,'a').name,'main');
 assert.equal(countyInsight(rows,2024,'b').name,'alternate');assert.equal(countyInsight(rows,2024,'c'),null);
 assert.equal(countyInsight(rows,2024,'__proto__'),null);assert.equal(historyShard('53033'),historyShard('53033'));
});
const race=(year,code,district,d,r,extra={})=>({office:'house',year,code,district,name:'District '+district,url:'/house/'+year+'/test?race='+district,raceId:district,final:true,validVotes:true,special:false,round:'general',basis:'candidate-votes',rows:[{name:'Dem candidate',party:'D',votes:d},{name:'Rep candidate',party:'R',votes:r}],total:d+r,...extra});
test('House state and individual district show valid boundary-verified changes',()=>{
 const prior={office:'house',year:2022,records:[race(2022,'53','1',45,55),race(2022,'53','2',30,70)]};
 const current={office:'house',year:2024,records:[race(2024,'53','1',52,48),race(2024,'53','2',35,65)]};
 const b={intervals:[{current:2024,previous:2022,excludedStates:['01']}]};
 const p=prepareHouseInsights(current,[prior,current],{code:'53',name:'Washington'},b);
 assert.match(p.default,/District wins/);assert.match(p.default,/Winning-party changes/);assert.match(p.default,/Closest district/);
 assert.match(p.races['1'],/Political shift/);assert.match(p.races['1'],/Competitiveness in state/);
 assert.match(p.races['1'],/Winning party changed/);
});
test('redistricted and unaudited districts never get manufactured changes',()=>{
 const prior={office:'house',year:2022,records:[race(2022,'01','1',45,55)]};
 const current={office:'house',year:2024,records:[race(2024,'01','1',52,48),race(2024,'01','2',1,0,{validVotes:false})]};
 const p=prepareHouseInsights(current,[prior,current],{code:'01',name:'Alabama'},{intervals:[{current:2024,previous:2022,excludedStates:['01']}]});
 assert.doesNotMatch(p.races['1'],/Political shift/);assert.match(p.races['1'],/No verified previous contest/);assert.equal(p.races['2'],undefined);
});
test('both server and interactive explorer use the same county renderer and House assets',()=>{
 const worker=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
 const browser=readFileSync(new URL('../public/state-insights.js',import.meta.url),'utf8');
 assert.match(worker,/if\(state&&!area\)\{/);assert.match(worker,/renderCountyInsights\(countyInsight/);
 assert.match(browser,/renderCountyInsights\(countyInsight/);assert.doesNotMatch(browser,/office==='house'\|\|area/);
});

import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import worker from '../worker/index.js';

test('fixture build generates real shards and House fragments, then Worker serves matching direct routes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tes-local-insights-'));
 try{
  const put=(path,object)=>{const target=join(dir,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,JSON.stringify(object));};
  const states={'53':{name:'Washington',slug:'washington',abbreviation:'WA'}};
  const localState={...states['53'],areas:{'53033':{name:'King County',slug:'king-county'}}};
  const index={states,offices:{presidential:{years:[2020,2024],states:{2020:['53'],2024:['53']}},house:{years:[2022,2024],states:{2022:['53'],2024:['53']}},senate:{years:[],states:{}},governor:{years:[],states:{}}}};
  put('dist/data/routes/index.json',index);
  for(const year of [2020,2024]){
   put('dist/data/routes/presidential-'+year+'.json',{states:{'53':localState}});
   put('dist/data/'+year+'-state.json',{'53':[400,600,1000]});
   put('dist/data/'+year+'-53.json',{rows:[['53033','King County',year===2024?300:400,year===2024?700:600,1000]]});
  }
  for(const year of [2022,2024]){
   put('dist/data/routes/house-'+year+'.json',{states:{'53':localState}});
   const make=(id,d,r)=>({id,district:id,round:'',special:false,total:d+r,candidates:[['Dem candidate','D','Democratic',d],['Rep candidate','R','Republican',r]],counties:{'53033':[10,20,0]}});
   put('dist/data/congress/house-'+year+'.json',{'53':[make('1',year===2024?60:40,year===2024?40:60),make('2',30,70)]});
   put('dist/data/congress/house-counties-'+year+'.json',{'53':{'53033':[20,40,0]}});
  }
  for(const path of ['congress-control','contest-notes','electoral-2020','electoral-2024'])put('scripts/data/national/'+path+'.json',{});
  // Electoral files may be null when a fixture is intentionally incomplete.
  put('scripts/data/national/electoral-2020.json',null);put('scripts/data/national/electoral-2024.json',null);
  put('scripts/data/national/house-comparability.json',{intervals:[{previous:2022,current:2024,excludedStates:['01']}]});
  for(const name of ['prepare-election-insights.mjs','prepare-national-analysis.mjs']){
   const result=spawnSync(process.execPath,[fileURLToPath(new URL('./'+name,import.meta.url))],{cwd:dir,encoding:'utf8'});
   assert.equal(result.status,0,result.stderr);
  }
  const shard=JSON.parse(readFileSync(join(dir,'dist/data/routes/history/presidential-53-'+historyShard('53033')+'.json'),'utf8'));
  assert.equal(countyInsight(shard['53033'],2024).swing,20);
  const h=JSON.parse(readFileSync(join(dir,'dist/data/state-insights/house-2024-53.json'),'utf8'));
  assert.match(h.default,/Winning-party changes/);assert.match(h.races['1'],/Political shift/);
  const countyHouse=JSON.parse(readFileSync(join(dir,'dist/data/routes/history/house-53-'+historyShard('53033')+'.json'),'utf8'))['53033'];
  assert.equal(countyInsight(countyHouse,2024,'1').winner,'Dem candidate');
  assert.equal(countyInsight(countyHouse,2024).winner,undefined);
  const template='<html><head><title>Fixture</title><link rel="canonical" href="/"></head><body><main><div class="explorer-title"><h1>Election</h1><p>Results</p></div><section id="state-election-insights" hidden></section><section id="national-election-analysis" hidden></section></main></body></html>';
  const env={ASSETS:{async fetch(req){const path=new URL(req.url).pathname;if(['/house','/president'].includes(path))return new Response(template);try{return new Response(readFileSync(join(dir,'dist',path)));}catch{return new Response('missing',{status:404});}}}};
  for(const [path,expected] of [['/house/2024/washington','Closest district'],['/house/2024/washington?race=1','Political shift'],['/house/2024/washington/king-county','Recorded votes'],['/presidential/2024/washington/king-county','Political shift']]){
   const response=await worker.fetch(new Request('https://theelectionstandard.com'+path),env);
   assert.equal(response.status,200,path);const html=await response.text();
   assert.match(html,/Election Insights/,path);assert.ok(html.includes(expected),path);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

import {mountStateInsights} from '../public/state-insights.js';
test('interactive filter changes select the right payload and discard stale responses',async()=>{
 const section={dataset:{},innerHTML:'',hidden:true,addEventListener(){}};
 const root={querySelector:()=>section};
 const originalFetch=globalThis.fetch;
 let delayed;
 try{
  globalThis.fetch=async path=>{
   if(path.includes('state-insights/house-2024-53'))return {ok:true,json:async()=>({default:'HOUSE STATE',races:{'1':'HOUSE DISTRICT'}})};
   if(path.includes('history/house-53-'))return {ok:true,json:async()=>({'53033':[{year:2024,insight:{...context,year:2024,total:60,basis:'reported party totals'}}]})};
   return new Promise(resolve=>{delayed=resolve;});
  };
  const view=mountStateInsights(root);
  await view.update('house',2024,'53','');
  assert.equal(section.innerHTML,'HOUSE STATE');
  await view.update('house',2024,'53','1');
  assert.equal(section.innerHTML,'HOUSE DISTRICT');
  await view.update('house',2024,'53','','53033');
  assert.match(section.innerHTML,/King County/);
  const stale=view.update('senate',2024,'53','x');
  await view.update('house',2024,'53','1');
  delayed({ok:true,json:async()=>({races:{x:'STALE'}})});
  await stale;
  assert.equal(section.innerHTML,'HOUSE DISTRICT');
  await view.update('house',2024,'','');
  assert.equal(section.hidden,true);
 }finally{globalThis.fetch=originalFetch;}
});
