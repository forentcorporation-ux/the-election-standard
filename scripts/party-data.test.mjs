import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {candidateColor,countyCandidates} from '../public/candidate-colors.js';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const majorLabels=new Map([
 ['democrat','D'],['democratic','D'],['democratic-farmer-labor','D'],
 ['democratic-nonpartisan league','D'],['democratic-npl','D'],['republican','R'],
]);
test('Major-party labels agree with party codes throughout the congressional archive',async()=>{
 for(const file of await readdir('public/data/congress')){
  if(!/^(house|senate)-\d{4}\.json$/.test(file))continue;
  const states=await read('public/data/congress/'+file);
  for(const [state,races] of Object.entries(states))for(const race of races){
   const rows=[...race.candidates,...Object.values(race.countyCandidates||{}).flat()];
   for(const [name,party,label] of rows){
    const expected=majorLabels.get(label.toLowerCase());
    if(expected)assert.equal(party,expected,`${file} ${state}: ${name} (${label})`);
   }
  }
 }
});
test('Illinois and Maryland 2022 Democrats have blue identities and accurate county party totals',async()=>{
 const races=await read('public/data/congress/senate-2022.json');
 for(const [state,name] of [['17','Tammy Duckworth'],['24','Chris Van Hollen']]){
  const race=races[state][0];
  assert.equal(race.candidates.find(c=>c[0]===name)[1],'D');
  assert.equal(candidateColor(race,name,'D'),'#369eea');
  for(const [id,rows] of Object.entries(race.countyCandidates)){
   const expected=['R','D'].map(p=>rows.filter(c=>c[1]===p).reduce((s,c)=>s+c[3],0));
   expected.push(rows.filter(c=>!['R','D'].includes(c[1])).reduce((s,c)=>s+c[3],0));
   assert.deepEqual(race.counties[id],expected);
   assert.equal(countyCandidates(race,id).find(c=>c.name===name).party,'D');
  }
 }
});
test('Multiple major-party candidates keep blue and red shades instead of orange or purple',()=>{
 for(const party of ['D','R']){
  const race={candidates:Array.from({length:8},(_,i)=>['Candidate '+i,party])};
  for(const [name] of race.candidates){
   const color=candidateColor(race,name,party),rgb=color.slice(1).match(/../g).map(n=>parseInt(n,16));
   if(party==='D')assert.ok(rgb[2]>rgb[0]&&rgb[2]>rgb[1],color);
   else assert.ok(rgb[0]>rgb[1]&&rgb[0]>rgb[2],color);
  }
 }
 const other={candidates:[['Independent A','O'],['Independent B','O']]};
 assert.notEqual(candidateColor(other,'Independent A','O'),candidateColor(other,'Independent B','O'));
});
test('North Dakota combined House counties match corrected district party totals',async()=>{
 for(const year of [2020,2024]){
  const races=await read(`public/data/congress/house-${year}.json`);
  const counties=await read(`public/data/congress/house-counties-${year}.json`);
  assert.deepEqual(counties['38'],races['38'][0].counties);
 }
});
test('The 2026 snapshot has complete race coverage, consistent totals, and uncalled Louisiana runoffs',async()=>{
 const data=await read('public/data/ap-midterms-2026.json');
 const races=data.races.filter(r=>r.returns);
 assert.equal(races.length,506);
 const house=races.filter(r=>r.office==='U.S. House');
 assert.equal(house.length,435);assert.equal(new Set(house.map(r=>r.district)).size,435);
 for(const race of races){
  const returns=race.returns;
  assert.equal(returns.candidates.reduce((s,[,v])=>s+v,0),returns.total);
  assert.ok(Number.isFinite(returns.counted)&&returns.counted>=0&&returns.counted<=100);
  assert.ok(race.retrievedAt&&race.sourceUpdatedAt);
  assert.equal(race.source,`https://www.foxnews.com/elections/2026/midterm-results/${race.office==='U.S. House'?'house':race.office==='U.S. Senate'?'senate':'governor'}`);
 }
 for(const district of ['LA-05','LA-06']){
  const race=house.find(r=>r.district===district);
  assert.equal(race.status,'uncalled');assert.equal(race.runoffPending,true);assert.equal(race.flip,false);
 }
});
