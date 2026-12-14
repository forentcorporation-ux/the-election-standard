import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {ballotCategory,normalizeRace,percentageTotal,candidateMargin,historyComparisonKey,comparableHistory} from '../public/election-math.js';
import {matchReportingAreas} from '../public/election-swing.js';
import {describeResult} from '../worker/election-insights.js';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const request=async path=>(await worker.fetch(new Request('https://theelectionstandard.com'+path),env)).text();

test('Blank/void rows are separate accounting categories; real names and valid scattered write-ins survive',()=>{
 for(const name of ['Blank Vote','Void Vote','Blank Votes','Spoiled'])assert.equal(ballotCategory(name),'excluded');
 for(const name of ['Eric Blankenburg','Wendell "Wells" Blankenship','Scatter','Scattering','Write-ins'])assert.equal(ballotCategory(name),null);
 const raw={total:110,candidates:[['Candidate A','D','Democratic',60],['Blank Vote','O','',10],['Candidate B','R','Republican',35],['Scatter','O','',5]]};
 const r=normalizeRace(raw);
 assert.equal(r.total,100);assert.equal(percentageTotal(r),100);assert.equal(candidateMargin(r),25);
 assert.equal(r.ballotAccounting.sourceTotal,110);assert.equal(raw.candidates.length,4);
 assert.equal(r.candidates.at(-1)[0],'Scatter');
 const mixed=normalizeRace({total:110,candidates:[['A','D','',60],['B','R','',35],['Blank Vote/Scattering','O','',15]]});
 assert.equal(mixed.total,95);assert.equal(percentageTotal(mixed),null);assert.equal(candidateMargin(mixed),null);
 assert.equal(mixed.ballotAccounting.rows[0][1],15);
});

test('NY 2016 Senate matches FEC candidate tallies, valid denominator, share and margin',async()=>{
 const r=(await read('dist/data/congress/senate-2016.json'))['36'][0];
 assert.equal(r.total,7396305);assert.deepEqual(r.candidates.map(c=>c[3]),[5221945,2009355,113413,48120,3472]);
 assert.equal((r.candidates[0][3]/r.total*100).toFixed(2),'70.60');
 assert.equal(candidateMargin(r).toFixed(2),'43.44');
 assert.deepEqual(r.counties,(await read('public/data/congress/senate-2016.json'))['36'][0].counties,'County votes must never be rescaled to the revised statewide source');
 const html=await request('/senate/2016/new-york');
 assert.match(html,/5,221,945/);assert.match(html,/70\.6%/);assert.match(html,/7,396,305/);assert.match(html,/Blank Vote: 400,943/);assert.match(html,/Void Vote: 3,474/);
 assert.doesNotMatch(html,/<th scope="row">Blank Vote/);
});

test('Mixed blank/scattering rows never get candidate shares or an invented valid-vote denominator',async()=>{
 const r=(await read('dist/data/congress/house-2010.json'))['36'][0];
 assert.equal(r.ballotAccounting.ambiguous,true);assert.equal(percentageTotal(r),null);
 const html=await request('/house/2010/new-york?race=1');
 const table=html.match(/<table><caption>Archived vote totals[\s\S]*?<\/table>/)[0];
 assert.doesNotMatch(table,/\d+\.\d+%/);
 assert.match(html,/percentages and margins are withheld/);
});

test('Maine 2018 CD2 uses certified final continuing votes; ranked-choice SSR and maps keep rounds distinct',async()=>{
 const r=(await read('dist/data/congress/house-2018.json'))['23'].find(r=>r.id==='2');
 assert.equal(r.round,'Final ranked-choice round');assert.equal(r.total,281371);
 assert.deepEqual(r.candidates.map(c=>c[3]),[142440,138931]);
 assert.equal(r.candidates.reduce((n,c)=>n+c[3],0),r.total);
 const html=await request('/house/2018/maine?race=2');assert.match(html,/142,440/);assert.match(html,/138,931/);
 const alaska=await request('/senate/2022/alaska');
 assert.match(alaska,/136,330/);assert.match(alaska,/117,534/);assert.match(alaska,/253,864/);
 const firstChoice=describeResult({total:100,rows:[{name:'A',votes:60},{name:'B',votes:40}],provisional:true},'Example County','AK',2022,'senate');
 assert.doesNotMatch(firstChoice.summary,/won/);assert.match(firstChoice.summary,/reported tally for this round/);
});

test('Historical swing requires the same contest cycle, round, reporting name and two actual major-party tallies',()=>{
 const race={special:false,round:'',candidates:[]};
 const rec=(year,r=race)=>({comparisonKey:historyComparisonKey('senate',year,'53',r,'King County'),runner:'B',demVotes:60,repVotes:40});
 assert.equal(comparableHistory(rec(2022),rec(2016)),true);
 assert.equal(comparableHistory(rec(2022),rec(2020)),false);
 assert.equal(comparableHistory(rec(2022),rec(2016,{...race,special:true})),false);
 assert.equal(comparableHistory(rec(2022),rec(2016,{...race,round:'First-choice votes'})),false);
 assert.equal(comparableHistory(rec(2022),{...rec(2016),repVotes:0}),false);
 assert.equal(historyComparisonKey('house',2024,'53',race,'King County'),null);
 const a={rows:[['36001','Albany County',10,20,30]]};
 assert.equal(matchReportingAreas(a,{...a,comparisonBlocked:true}).size,0);
 assert.equal(matchReportingAreas(a,{rows:[['36001','Different County',10,20,30]]}).size,0);
});

test('Same-party candidates are opponents; ordering and missing totals do not manufacture a margin',()=>{
 assert.equal(candidateMargin({total:100,candidates:[['B','D','',40],['A','D','',60]]}),20);
 assert.equal(candidateMargin({total:100,candidates:[['A','D','',60],['B','R','',40]]}),20);
 assert.equal(candidateMargin({total:0,candidates:[['A','D','',null]]}),null);
 assert.equal(candidateMargin({total:100,candidates:[['A','D','',60],['Write-ins','O','',40]]}),null);
});

test('Every built election result family passes the full numeric and reconciliation-invariant audit',()=>{
 assert.doesNotThrow(()=>execFileSync('python3',['scripts/audit-election-data.py'],{encoding:'utf8'}));
});


test('Unreconciled legislative source percentages are preserved separately and withheld without inventing votes',async()=>{
 const original=(await read('public/data/legislature-2023-FL.json')).races.find(r=>r.chamber==='house'&&r.district==='24');
 const prepared=(await read('dist/data/legislature-2023-FL.json')).races.find(r=>r.chamber==='house'&&r.district==='24');
 assert.match(prepared.shareBasisNote,/withheld/);
 assert.deepEqual(prepared.candidates.map(c=>c.votes),original.candidates.map(c=>c.votes));
 assert.deepEqual(prepared.candidates.map(c=>c.sourceShare),original.candidates.map(c=>c.share));
 assert.ok(prepared.candidates.every(c=>c.share===null));
});

test('Limited NY 2024 county coverage is labeled and never described as a full-vote historical swing',async()=>{
 const html=await request('/presidential/2024/new-york/albany-county');
 assert.match(html,/recorded two-party tally/);assert.match(html,/Third-party and write-in totals are not included/);
 assert.doesNotMatch(html,/Compared with 2020/);
});
