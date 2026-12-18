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


import {receiptSources,financePanel,votingPanel} from './candidate-finance-render.mjs';
test('finance sources reconcile and all rankings are scoped, descending, sourced',()=>{
 const profiles=JSON.parse(readFileSync(new URL('../content/candidate-profiles.json',import.meta.url)));
 const f=JSON.parse(readFileSync(new URL('../content/candidate-finance.json',import.meta.url)));
 assert.equal(Object.keys(f.members).length,12);
 for(const [slug,,id] of profiles.members){
  const row=f.members[slug];assert.ok(row.source.includes(id));assert.ok(row.from<row.to);
  assert.match(row.committee,/^C\d{8}$/);
  assert.equal(receiptSources(row).reduce((n,[,v])=>n+Math.round(v*100),0),Math.round(row.receipts*100));
  const donors=row.donors.entries;
  assert.ok(donors.length>0);assert.equal(new Set(donors.map(x=>x.id)).size,donors.length);
  for(let i=0;i<donors.length;i++){assert.match(donors[i].id,/^C\d{8}$/);assert.ok(donors[i].amount>0);if(i)assert.ok(donors[i-1].amount>=donors[i].amount);}
  const markup=financePanel(row);assert.match(markup,/Largest reported committee contributors/);assert.match(markup,/donor-side file/);
  assert.ok(markup.includes(row.to));assert.ok(markup.includes(donors[0].id));
  if(!row.geography)assert.match(markup,/Geographic aggregates are not available/);
 }
 assert.throws(()=>receiptSources({receipts:1,itemized:2,unitemized:0,otherCommittee:0,party:0,candidate:0,transfers:0}),/exceed/);
});
test('portraits and expanded official voting snapshots cover the roster',()=>{
 const profiles=JSON.parse(readFileSync(new URL('../content/candidate-profiles.json',import.meta.url)));
 const portraits=JSON.parse(readFileSync(new URL('../content/candidate-portraits.json',import.meta.url)));
 const votes=JSON.parse(readFileSync(new URL('../content/candidate-votes.json',import.meta.url)));
 for(const [slug,id] of profiles.members){
  assert.equal(Buffer.from(portraits[id],'base64').subarray(8,12).toString(),'WEBP');
  assert.ok(votes[slug].length>=4);
  assert.ok(votes[slug].every(x=>['Yea','Nay','Present','Not Voting'].includes(x.vote)&&/^https:\/\/(clerk.house.gov|www.senate.gov)\//.test(x.url)));
  assert.match(votingPanel(votes[slug],'https://clerk.house.gov/Votes'),/data-vote-topic/);
 }
});
