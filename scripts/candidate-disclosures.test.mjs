import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pacSummary,stockSummary,donorGroup,disclosureIndicator,disclosuresPanel} from './candidate-disclosures-render.mjs';
import {financePanel} from './candidate-finance-render.mjs';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const finance=read('../content/candidate-finance.json').members;
const stocks=read('../content/candidate-stock-disclosures.json').members;
const profilePath='/candidates/pramila-jayapal';
test('all 12 Washington profiles have classified FEC committee data and primary annual stock disclosures',()=>{
 assert.equal(Object.keys(finance).length,12);
 assert.deepEqual(Object.keys(finance).sort(),Object.keys(stocks).sort());
 for(const [slug,f] of Object.entries(finance)){
  const p=pacSummary(f.donors),s=stockSummary(stocks[slug]);
  assert.ok(p&&s,slug);
  assert.equal(p.groups.reduce((a,g)=>a+g.entries.length,0),f.donors.entries.length);
  assert.equal(Math.round(p.net*100),Math.round(p.groups.reduce((a,g)=>a+g.gross-g.refund,0)*100));
  assert.ok(p.groups.every(g=>g.net>=0&&g.refund<=g.gross));
  assert.equal(s.count,stocks[slug].holdings.length);
  const html=financePanel(f,disclosuresPanel(f,stocks[slug]));
  assert.match(html,/Committee contributions by type/);
  assert.match(html,/Corporate PAC money retained/);
  assert.ok(html.includes(stocks[slug].source));
  assert.ok(f.donors.entries.every(r=>html.includes(r.id)));
 }
});
test('Jayapal: corporate PAC contribution entirely refunded, 2025 disclosure no direct stock holdings',()=>{
 const f={...finance['pramila-jayapal'],donors:{...finance['pramila-jayapal'].donors,entries:[{id:'C00930727',name:'Little Tech PAC',amount:1500,refund:1500,committeeType:'Q',organizationType:'C'}]}},s={...stocks['pramila-jayapal'],holdings:[],hasUndisclosedStockExposure:false};
 const p=pacSummary(f.donors),entry=p.corporate.entries[0];
 assert.deepEqual([p.corporate.gross,p.corporate.refund,p.corporate.net],[1500,1500,0]);
 assert.equal(entry.id,'C00930727');
 assert.equal(stockSummary(s).count,0);
 assert.doesNotMatch(disclosureIndicator(f,profilePath),/stock|holding/i);
 assert.match(disclosureIndicator(f,profilePath),/\$0 net corporate PAC money/);
 const link=disclosureIndicator(f,profilePath).match(/href="([^"]+)"/)[1];
 assert.equal(new URL(link,'https://theelectionstandard.com/').href,'https://theelectionstandard.com/candidates/pramila-jayapal#financial-disclosures');
 assert.equal(disclosureIndicator(f,undefined),'');
 const html=disclosuresPanel(f,s);
 assert.match(html,/\$1,500 reported · \$1,500 refunded/);
 assert.match(html,/C00930727/);
});
test('no zero badge for missing, empty, positive or unclassified PAC records',()=>{
 const f={...finance['pramila-jayapal'],donors:{...finance['pramila-jayapal'].donors,entries:[]}};
 assert.equal(disclosureIndicator({},profilePath),'');
 assert.equal(disclosureIndicator(f,profilePath),'');
 assert.equal(disclosureIndicator(finance['emily-randall'],profilePath),'');
 assert.equal(disclosureIndicator({...f,donors:{...f.donors,entries:[{id:'C12345678',name:'Unknown',committeeType:null,organizationType:null,amount:1,refund:0}]}},profilePath),'');
 assert.match(disclosuresPanel({},null),/Not available/);
});
test('refunds stay with the contributing committee and cannot offset another donor',()=>{
 const donor=(id,amount,refund,organizationType='C')=>({id,name:id,amount,refund,organizationType,committeeType:'Q'});
 const d={...finance['pramila-jayapal'].donors,entries:[donor('C12345678',100,300),donor('C12345679',100,0),donor('C12345680',200,0,'T'),donor('C12345681',400,0,'W')]};
 const p=pacSummary(d);
 assert.deepEqual([p.corporate.gross,p.corporate.refund,p.corporate.net],[200,100,100]);
 assert.equal(donorGroup(d.entries[2]),'trade');
 assert.equal(donorGroup(d.entries[3]),'nonstock');
 assert.equal(donorGroup({...d.entries[0],committeeType:'Y'}),'party');
});
test('stock ranges sum only positive year-end entries',()=>{
 assert.deepEqual(stockSummary(stocks['rick-larsen']),{count:33,low:30033,high:453000});
 assert.deepEqual(stockSummary(stocks['kim-schrier']),{count:2,low:100002,high:200000});
 assert.deepEqual(stockSummary(stocks['adam-smith']),{count:1,low:1001,high:15000});
 assert.equal(stockSummary({...stocks['adam-smith'],holdings:[{name:'bad',owner:'Spouse',low:0,high:0}]}),null);
});
test('AOC and Jayapal use the same PAC-only badge, regardless of stock coverage',async()=>{
 const {memberResearch}=await import('./national-research-render.mjs');
 const aoc=memberResearch({code:'36',slug:'alexandria-ocasio-cortez'});
 for(const [slug,f] of [['alexandria-ocasio-cortez',aoc.finance],['pramila-jayapal',finance['pramila-jayapal']]]){
  const badge=disclosureIndicator(f,'/candidates/'+slug);
  assert.match(badge,/\$0 net corporate PAC money/);
  assert.ok(badge.includes('/candidates/'+slug+'#financial-disclosures'));
  assert.doesNotMatch(badge,/stock|holdings/i);
 }
});
