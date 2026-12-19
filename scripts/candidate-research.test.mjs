import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {voteStats,topicFor,financeHistory,disclosureResearch,donorMap,dashboard,influencePanel} from './candidate-research-render.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const member='pramila-jayapal';
test('official archive tracks eligibility and party majorities without treating missing rows as abstentions',()=>{
 const row=(n,v,parties)=>({year:2026,number:n,date:'2026-01-04',title:'Housing bill',measure:'HR 1',question:'Passage',votes:v,parties});
 const archive={sessions:{'house-2026':{expected:5,rows:[row(1,{[member]:'Yea'},{D:[5,1],R:[6,1]}),row(2,{[member]:'Nay'},{D:[4,1],R:[1,4]}),row(3,{[member]:'Not Voting'},{D:[5,1],R:[1,5]}),row(4,{},{D:[5,1],R:[5,1]})]}}};
 const s=voteStats(archive,member,'house','D');
 assert.deepEqual([s.expected,s.archived,s.eligible,s.missed,s.cast,s.aligned,s.alignmentEligible,s.bipartisan],[5,4,3,1,2,1,2,1]);
 assert.equal(s.rows[0].topic,'Housing');assert.equal(topicFor('Patient healthcare insurance'),'Healthcare');
});
test('published data contains only source-linked roll calls and no duplicated rolls',()=>{
 const a=read('content/candidate-roll-archive.json');
 for(const s of Object.values(a.sessions)){assert.ok(s.expected>=s.rows.length);assert.equal(new Set(s.rows.map(r=>r.number)).size,s.rows.length);assert.ok(s.rows.every(r=>/^https:\/\/(clerk\.house\.gov|www\.senate\.gov)\//.test(r.url)))}
});
test('finance history uses four dated cycles; no missing data inferred as zero',()=>{
 const f=read('content/candidate-finance.json').members[member],m=read('content/candidate-research.json').members[member];const rendered=financeHistory(f,m,'/candidates/'+member);
 for(const y of [2020,2022,2024,2026])assert.match(rendered,new RegExp('data-cycle-row="'+y+'"'));
 assert.match(rendered,/net classified corporate PAC/);assert.match(influencePanel(f,m,'H6WA07458'),/United Democracy Project/);
 assert.match(dashboard(f,read('content/candidate-stock-disclosures.json').members[member],false),/Corporate PAC money retained/);
});
test('disclosures distinguish limited extracted values and stock transactions from total wealth',()=>{
 const d=read('content/candidate-disclosure-research.json').members[member], m=read('content/candidate-research.json').members[member];
 const html=disclosureResearch(m,d,{},false);assert.match(html,/not estimates of total wealth/);assert.match(html,/transaction date are distinct/);assert.match(html,/Official House transaction filings/);
});
test('donor geography includes a keyboard-operated map with stated denominator',()=>{
 const f=read('content/candidate-finance.json').members[member],geo=read('public/data/states.json');
 const html=donorMap(f,{},geo);assert.match(html,/data-donor-state="WA"/);assert.match(html,/tabindex="0"/);assert.match(html,/excluding unknown and other locations/);
});
