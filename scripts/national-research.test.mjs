import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {memberResearch,snapshot} from './national-research-render.mjs';
import {receiptSources} from './candidate-finance-render.mjs';
import {donorMap} from './candidate-research-render.mjs';
const {people}=JSON.parse(readFileSync('content/national-profiles.json'));
test('National PAC data reconciles and missing coverage stays unknown',()=>{
 let pacs=0,geographies=0,reports=0;
 for(const m of people){
  const {finance:f,pac,corporate,personal,legislative}=memberResearch(m);
  assert.equal(corporate,pac?.classified?(pac.corporate.net?'positive':'zero'):'unknown');
  if(f?.from)assert.equal(receiptSources(f).reduce((n,[,v])=>n+Math.round(v*100),0),Math.round(f.receipts*100));
  if(f?.donors){
   pacs++;assert.ok(pac);
   assert.ok(pac.corporate.net>=0&&pac.corporate.net<=pac.corporate.gross);
   assert.equal(f.fec[0],m.office[0].toUpperCase());
   assert.ok(f.outside.entries.every(e=>['S','O'].includes(e.direction)&&e.amount>0));
  }
  if(f?.geography){
   geographies++;assert.ok(f.geography.entries.every(x=>Object.keys(x).sort().join(',')==='amount,code,state'&&x.amount>0));
  }
  if(personal.annual)reports++;
  for(const t of personal.transactions||[]){
   assert.ok(t.date<=t.filed&&t.high>t.low);
   assert.ok(personal.ptrReports.some(r=>r.url===t.source));
  }
  assert.ok(legislative.sponsored>=legislative.enacted);
 }
 assert.ok(pacs>=500&&geographies>=500&&reports>=300);
});
test('Donor geography uses the member state',()=>{
 const map=donorMap({geography:{entries:[{code:'TX',state:'Texas',amount:123}]}},{},{'48':['TX','Texas','M0,0']},'TX','Texas');
 assert.match(map,/Texas<\/small><strong>\$123/);
 assert.doesNotMatch(map,/Washington/);
});
test('Each chamber session has unique, complete roll calls and stable member identities',()=>{
 const roster=new Map(people.map(m=>[m.slug,m.office]));
 for(const key of snapshot.sessions){
  const {expected,rows}=JSON.parse(gunzipSync(readFileSync('content/national-research/'+key+'.json.gz')));
  assert.equal(rows.length,expected);
  rows.forEach((row,i)=>{
   assert.equal(row.number,expected-i);
   for(const slug of Object.keys(row.votes))assert.equal(roster.get(slug),key.split('-')[0]);
  });
 }
});
