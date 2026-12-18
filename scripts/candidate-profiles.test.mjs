import test from 'node:test';
import assert from 'node:assert/strict';
import {identities,profileUrl,profileName} from '../public/candidate-profile-links.js';
import {readFileSync} from 'node:fs';
test('Washington roster has stable scoped candidate identities',()=>{
 assert.equal(identities.length,12);
 for(const [slug,office,...names] of identities)for(const name of names){
  assert.equal(profileUrl(name,office,'53'),'/candidates/'+slug);
  assert.equal(profileUrl(name,office,'41'),null);
 }
 assert.equal(profileUrl('Cantwell, Maria E.','senate','53'),'/candidates/maria-cantwell');
 assert.equal(profileUrl('Maria Cantwell','house','53'),null);
 assert.equal(profileUrl('Cantwell','senate','53'),null);
 assert.equal(profileUrl('Joe Kent','house','53'),null);
 assert.match(profileName('Maria Cantwell','senate','53',String),/href="\/candidates\/maria-cantwell"/);
});
test('each profile has dated, sourced seed data',()=>{
 const data=JSON.parse(readFileSync(new URL('../content/candidate-profiles.json',import.meta.url)));
 assert.equal(data.members.length,12);
 for(const [slug,id,fec,p,d,e,c,f,v] of data.members){
  assert.match(id,/^[A-Z]\d{6}$/);assert.match(fec,/^[HS]\dWA\d{5}$/);
  assert.ok(f.slice(0,3).every(Number.isFinite));
  assert.ok(f[3]<f[4]&&f[4]<=data.asOf);
  assert.ok(c.length&&data.biographies[slug][1].startsWith('https://'));
  assert.ok(['Yea','Nay','Present','Not Voting'].includes(v));
 }
});
