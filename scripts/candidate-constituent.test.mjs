import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {congressionalMap,constituentPanel} from './candidate-constituent-render.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const geography=read('content/candidate-congressional-geography.json'), offices=read('content/candidate-constituent-offices.json'), research=read('content/candidate-research.json').members;
const roster=read('content/candidate-profiles.json').members;
const member=(slug)=>{const [s,id,fec,p,district]=roster.find(r=>r[0]===slug);return {slug:s,id,office:district?'house':'senate',district,name:slug.split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ')}};
test('Census data is the ten 119th Congress federal districts, not 49 legislative districts',()=>{
 assert.equal(geography.congress,119);assert.equal(geography.state,'WA');
 assert.deepEqual(Object.keys(geography.districts).sort((a,b)=>a-b),Array.from({length:10},(_,i)=>String(i+1)));
 for(const [i,d] of Object.entries(geography.districts)){assert.equal(d.geoid,'53'+i.padStart(2,'0'));assert.match(d.path,/^M/);assert.ok(d.places.length>0);}
 assert.ok(geography.districts['2'].places.some(p=>p.name==='Bellingham'));
 assert.ok(geography.districts['2'].places.some(p=>p.name==='Everett'));
});
test('House view zooms to selected federal district and includes statewide locator',()=>{
 const html=congressionalMap(member('rick-larsen'),geography);
 assert.match(html,/Washington’s 2nd Congressional District/);
 assert.match(html,/data-geoid="5302" class="constituent-map-selected"/);
 assert.match(html,/Bellingham/);assert.match(html,/Everett/);assert.match(html,/Location in Washington/);
 const boxes=[...html.matchAll(/viewBox="([^"]+)"/g)].map(x=>x[1].split(' ').map(Number));
 assert.equal(boxes.length,2);assert.ok(boxes[0][2]<boxes[1][2]);
});
test('senators are statewide rather than assigned any one House district',()=>{
 const html=congressionalMap(member('maria-cantwell'),geography);
 assert.match(html,/represents the entire state of Washington/);
 assert.equal((html.match(/class="constituent-map-selected"/g)||[]).length,10);
 assert.doesNotMatch(html,/Location in Washington/);
});
test('each profile has a verified office source, contact form and a local telephone',()=>{
 for(const [slug] of roster){
  const o=offices.members[slug];assert.ok(o,slug);
  assert.match(o.contact,/^https:\/\/[^/]+\.(house|senate)\.gov\//);
  assert.match(o.source,/^https:\/\/[^/]+\.(house|senate)\.gov\//);
  assert.ok(o.local.some(x=>x.phone),slug);
  const html=constituentPanel(member(slug),geography,research[slug]?.contact,o,offices.reviewed);
  assert.match(html,/Send a message/);assert.match(html,/Washington offices/);assert.match(html,/href="tel:\+1\d{10}"/);assert.match(html,/Official office listing/);
  assert.ok(html.indexOf('Washington offices')<html.indexOf('Capitol office'));
 }
});
test('reject mismatched or state-legislative district geometry',()=>{
 assert.throws(()=>congressionalMap(member('rick-larsen'),{...geography,congress:118}));
 const bad=structuredClone(geography);bad.districts['2'].geoid='5303';
 assert.throws(()=>congressionalMap(member('rick-larsen'),bad));
});
