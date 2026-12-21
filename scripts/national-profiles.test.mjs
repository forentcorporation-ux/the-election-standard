import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profileUrl} from '../public/candidate-profile-links.js';
import identities from '../public/national-identities.js';
const {people,rolls}=JSON.parse(readFileSync('content/national-profiles.json'));
test('National snapshot has distinct sitting members across all 49 additional states',()=>{
 assert.equal(new Set(people.map(m=>m.code)).size,49);
 assert.equal(new Set(people.map(m=>m.id)).size,520);
 assert.equal(people.length,identities.length);
 assert.equal(people.filter(m=>m.office==='senate').length,98);
 assert.ok(!people.some(m=>m.id==='G000585'||m.code==='53'||m.code==='11'));
 for(const m of people){
  assert.equal(profileUrl(m.name,m.office,m.code),'/candidates/'+m.slug);
  assert.ok(Object.keys(m.votes).length);
  for(const key of Object.keys(m.votes))assert.ok(key.startsWith(m.office)&&rolls[key].date>=m.start);
  for(const [year,id,date,...amounts] of m.finance){
   assert.equal(id[0],m.office[0].toUpperCase());
   assert.ok(+date.slice(0,4)<=year);
   assert.ok(amounts.every(Number.isFinite));
  }
 }
});
test('Ballot aliases are scoped to the correct state and chamber',()=>{
 assert.equal(profileUrl('Bernie Sanders','senate','50'),'/candidates/bernard-sanders');
 assert.equal(profileUrl('Nick Begich','house','02'),'/candidates/nicholas-j-begich-iii');
 assert.equal(profileUrl('Ted Cruz','house','48'),null);
 assert.equal(profileUrl('Ted Cruz','senate','06'),null);
 assert.equal(profileUrl('Cruz','senate','48'),null);
});
