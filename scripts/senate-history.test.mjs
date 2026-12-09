import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isDecidedSenateRace,senateRaceName,congressionalMargin} from '../public/senate-history.js';
import {candidateColor} from '../public/candidate-colors.js';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const data=year=>read(`public/data/congress/senate-${year}.json`);

test('The historical Senate extension covers every even year from 1928 through 2002 with valid statewide records',async()=>{
 const index=await read('public/data/congress/senate-index.json');
 assert.equal(Math.min(...Object.keys(index.years).map(Number)),1928);
 let count=0;
 for(let year=1928;year<=2002;year+=2){
  const states=await data(year);
  assert.deepEqual([...index.years[year]].sort(),Object.keys(states).sort());
  assert.ok(Object.keys(states).length>=30,year);
  for(const [code,races] of Object.entries(states)){
   assert.equal(new Set(races.map(r=>r.id)).size,races.length,`${year} ${code}`);
   for(const r of races){
    count++;
    assert.ok(r.candidates.length);
    assert.ok(Number.isInteger(r.total)&&r.total>=0);
    assert.ok(r.source.startsWith('https://doi.org/'));
    if(r.counties){
     assert.ok(year>=1990,'Earlier county returns are not imported yet');
     assert.equal(r.countySource,'https://doi.org/10.5281/zenodo.22976553');
     assert.ok(!r.special&&r.round!=='First round');
    }
    let sum=0;
    for(const [name,party,label,votes] of r.candidates){
     assert.ok(name&&label);
     assert.ok(['D','R','O'].includes(party));
     assert.ok(votes===null||Number.isInteger(votes)&&votes>=0);
     sum+=votes||0;
     if(party==='D')assert.match(label,/Democratic/);
     if(party==='R')assert.match(label,/Republican/);
    }
    // The MEDSL 2002 Minnesota published total includes three unallocated votes.
    assert.ok(sum===r.total||year===2002&&code==='27'&&r.total-sum===3,`${year} ${code}`);
   }
  }
 }
 assert.equal(count,1344);
});

test('Historical minor parties, fusion ballots, and write-in winners retain their real identities',async()=>{
 const farmerLabor=(await data(1928))['27'][0];
 assert.equal(farmerLabor.candidates[0][0],'Henrik Shipstead');
 assert.equal(farmerLabor.candidates[0][1],'O');
 const kennedy=(await data(1952))['25'][0];
 assert.equal(kennedy.candidates[0][0],'John F. Kennedy');
 assert.equal(kennedy.candidates[0][1],'D');
 assert.equal(candidateColor(kennedy,...kennedy.candidates[0].slice(0,2)),'#369eea');
 const aiken=(await data(1968))['50'][0];
 assert.equal(aiken.candidates.filter(c=>c[0]==='George D. Aiken').length,1);
 assert.equal(aiken.candidates[0][1],'R');
 assert.equal(aiken.candidates[0][3],157154);
 const thurmond=(await data(1954))['45'][0];
 assert.equal(thurmond.candidates[0][0],'Strom Thurmond');
 assert.equal(thurmond.candidates[0][4],true);
 assert.ok(congressionalMargin(thurmond)>20,'Write-in winners must be included in the margin');
});

test('Simultaneous contests and first rounds stay separate, and the disputed NH tally is not a decided win',async()=>{
 const nebraska=(await data(1954))['31'];
 assert.equal(nebraska.length,3);
 assert.equal(new Set(nebraska.map(senateRaceName)).size,3);
 const tennessee=(await data(1964))['47'];
 assert.equal(tennessee.find(r=>r.candidates[0][0]==='Ross Bass').special,true);
 assert.equal(tennessee.find(r=>r.candidates[0][0]==='Albert Gore').special,false);
 const alaska=(await data(1958))['02'];
 assert.equal(alaska.length,2);
 assert.equal(new Set(alaska.map(senateRaceName)).size,2);
 const georgia=(await data(1992))['13'];
 assert.equal(georgia.filter(isDecidedSenateRace).length,1);
 assert.equal(georgia.find(isDecidedSenateRace).candidates[0][0],'Paul Coverdell');
 assert.equal(isDecidedSenateRace((await data(1974))['33'][0]),false);
});

test('Unreported uncontested totals are unavailable, never one vote or a manufactured 100% share',async()=>{
 for(const [year,state] of [[1966,'05'],[1978,'22'],[1984,'22'],[1990,'22'],[1992,'22']]){
  const race=(await data(year))[state][0];
  assert.equal(race.total,0);
  assert.equal(race.candidates[0][3],null);
  assert.equal(congressionalMargin(race),null);
 }
 const response=await worker.fetch(new Request('https://theelectionstandard.com/senate/1966/arkansas'),env);
 assert.equal(response.status,200);
 const html=await response.text();
 assert.match(html,/John L. McClellan/);
 assert.match(html,/Votes:|Votes<\/th>/);
 assert.match(html,/Unavailable/);
 assert.doesNotMatch(html,/>100\.0%<\/td>|>0\.0%<\/td>/);
});

test('New years get crawlable state routes, accurate source notes, search entries, and sitemap shards',async()=>{
 for(const [year,state,candidate] of [[1928,'minnesota','Henrik Shipstead'],[1952,'massachusetts','John F. Kennedy'],[2002,'minnesota','Norm Coleman']]){
  const response=await worker.fetch(new Request(`https://theelectionstandard.com/senate/${year}/${state}`),env);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes(candidate));
  if(year<1990)assert.match(html,/County-level returns are unavailable/);
  assert.match(html,/Statewide data source/);
 }
 const absent=await worker.fetch(new Request('https://theelectionstandard.com/senate/1928/minnesota/hennepin-county'),env);
 assert.equal(absent.status,404);
 const sitemap=await readFile('dist/sitemaps/senate-1928.xml','utf8');
 assert.ok(sitemap.includes('https://theelectionstandard.com/senate/1928/minnesota<'));
 assert.ok(!sitemap.includes('hennepin-county'));
 const search=await read('dist/data/site-search.json');
 assert.ok(search.some(r=>r[2]==='/senate/1928'));
});
