import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {countyCandidates,candidateColor} from '../public/candidate-colors.js';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const read=async p=>JSON.parse(await readFile(p,'utf8'));

test('Historical county batch preserves tallies, contest scope, grouping and reconciliation limits',async()=>{
 let counties=0,races=0;
 for(let year=1990;year<=2002;year+=2){
  const states=await read(`public/data/congress/senate-${year}.json`);
  for(const [state,records] of Object.entries(states))for(const race of records){
   if(!race.counties)continue;
   races++;
   assert.equal(race.special,false);
   assert.notEqual(race.round,'First round');
   assert.equal(race.countySource,'https://doi.org/10.5281/zenodo.22976553');
   assert.match(race.countyNote,/CC BY 4.0/);
   const sums={D:0,R:0,O:0};
   for(const [id,votes] of Object.entries(race.counties)){
    counties++;assert.ok(id.startsWith(state));assert.equal(votes.length,3);
    assert.ok(votes.every(v=>Number.isInteger(v)&&v>=0));
    const rows=countyCandidates(race,id);
    assert.equal(rows.reduce((a,b)=>a+b.votes,0),votes.reduce((a,b)=>a+b,0));
    for(const item of rows){
     sums[item.party]+=item.votes;
     if(item.party==='O'){assert.equal(item.grouped,true);assert.match(item.name,/not itemized/);}
     else assert.ok(race.candidates.some(c=>c[0]===item.name&&c[1]===item.party));
    }
   }
   for(const p of 'DRO'){
    const expected=race.candidates.filter(c=>c[1]===p).reduce((n,c)=>n+(c[3]||0),0);
    assert.ok(Math.abs(expected-sums[p])<=Math.max(20,expected*.001),`${year} ${state} ${p}`);
   }
  }
 }
 assert.equal(counties,12760);assert.equal(races,190);
 const audit=await read('scripts/data/senate/county-import-audit.json');
 assert.equal(audit.excluded.length,34);
 assert.ok(audit.excluded.some(r=>r.year===1996&&r.state==='08'));
 const colorado=await read('public/data/congress/senate-1996.json');
 assert.equal(colorado['08'][0].counties,undefined);
});

test('New county routes include real candidate numbers, attribution, history and sitemap entries',async()=>{
 const race=(await read('public/data/congress/senate-1992.json'))['53'][0];
 const rows=countyCandidates(race,'53033');
 const dem=rows.find(c=>c.party==='D');
 assert.equal(candidateColor(race,dem.name,'D'),'#369eea');
 const path='/senate/1992/washington/king-county';
 const response=await worker.fetch(new Request('https://theelectionstandard.com'+path),env);
 assert.equal(response.status,200);const html=await response.text();
 assert.match(html,/1992 King County, Washington U.S. Senate Election Results/);
 assert.match(html,/Patty Murray/);assert.match(html,/County data source/);
 assert.match(html,/Paul Heideman/);assert.match(html,/CC BY 4.0/);
 assert.match(html,/remaining candidates are grouped/);
 assert.ok(html.includes(dem.votes.toLocaleString('en-US')));
 const sitemap=await readFile('dist/sitemaps/senate-1992.xml','utf8');
 assert.ok(sitemap.includes(path+'<'));
 const missing=await worker.fetch(new Request('https://theelectionstandard.com/senate/1996/colorado/denver-county'),env);
 assert.equal(missing.status,404);
 const special=(await read('public/data/congress/senate-1994.json'))['47'].find(r=>r.special);
 assert.equal(special.counties,undefined);
 const virginia=await read('dist/data/routes/senate-1990.json');
 assert.equal(virginia.states['51'].areas['51560'].name,'Clifton Forge City');
 assert.equal(virginia.states['51'].areas['51780'].name,'South Boston City');
});
