import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {financePanel} from './candidate-finance-render.mjs';
import {pacSummary,stockSummary,disclosureIndicator,disclosuresPanel} from './candidate-disclosures-render.mjs';
import {dashboard,financeHistory,influencePanel,donorMap,disclosureResearch,voteStats,votingResearch,legislativeResearch,money,esc} from './candidate-research-render.mjs';

const root='content/national-research/';
const load=name=>JSON.parse(gunzipSync(readFileSync(root+name+'.json.gz')));
export const snapshot=JSON.parse(readFileSync(root+'snapshot.json'));
const archive={sessions:Object.fromEntries(snapshot.sessions.map(k=>[k,load(k)]))};
const states=new Map();
export function memberResearch(m){
 if(!states.has(m.code))states.set(m.code,load(m.code));
 const data=states.get(m.code)[m.slug];
 if(!data)throw Error('Missing member research: '+m.slug);
 const {finance:f,personal:p}=data;
 const pac=pacSummary(f?.donors),stocks=stockSummary(p.stock);
 return {...data,stocks,pac,corporate:pac?.classified?(pac.corporate.net===0?'zero':'positive'):'unknown',holdings:stocks?.count?'positive':'unknown'};
}
function cycleData(m,f){
 const cycles={};
 for(const [year,id,end,receipts,spending,,individual] of m.finance){
  cycles[year]={receipts,spending,individual,end,source:'https://www.fec.gov/data/candidate/'+id+'/?cycle='+year};
  if(Number.isFinite(f?.historical[year]))Object.assign(cycles[year],{corporate:f.historical[year],corporateSource:'https://www.fec.gov/files/bulk-downloads/'+year+'/pas2'+String(year).slice(-2)+'.zip'});
 }
 return cycles;
}
export function researchPanels(m,state,geometry){
 const {finance:f,personal:p,legislative:l,stocks,pac}=memberResearch(m);
 const path='/candidates/'+m.slug;
 const extra={...p,legislative:l,cycles:cycleData(m,f),outside:f?.outside};
 const links=[['finance-history','Cycle history'],['financial-disclosures','PACs & stocks'],...(f?[['political-influence','Special interests'],['donor-geography','Donor map']]:[]),['personal-finance','Personal disclosures'],['stock-transactions','Stock trades']];
 const nav='<nav class="research-links" aria-label="Finance sections">'+links.map(([id,label])=>'<a href="'+path+'#'+id+'">'+label+'</a>').join('')+'</nav>';
 const filings=(p.filings||[]).map(r=>'<a href="'+esc(r.url)+'">'+(r.kind==='A'?'Amendment':'Annual filing')+' · '+esc(r.filed)+'</a>').join(' · ');
 const notice=filings?'<p class="candidate-note">'+filings+'</p><p class="candidate-note">House report values are extracted automatically from identified rows. Check the original for omitted assets, amendments and ownership details. A missing value does not mean zero.</p>':'';
 const disclosure=disclosuresPanel(f,p.stock)+notice;
 const campaign=nav+financeHistory(f||{},extra,path)+(f?
  financePanel({...f,partial:!f.from},disclosure)+influencePanel(f,extra,f.fec)+donorMap(f,extra,geometry,state.abbreviation,state.name):
  '<p>No verified principal committee match. <a href="https://www.fec.gov/data/candidates/">Search FEC records</a>.</p>'+disclosure)
  +disclosureResearch(extra,p,p.stock,m.office==='senate');
 const stats=voteStats(archive,m.slug,m.office,m.party);
 const votes=stats.rows.map(({date,measure,title,question,outcome,url,vote,topic})=>({date,measure,title,question,outcome,url,vote,topic}));
 writeFileSync('dist/data/candidate-research/'+m.slug+'-votes.json',JSON.stringify(votes));
 const examples=l.examples.map(([date,number,title,url,action])=>'<article class="candidate-vote"><small>'+esc(date)+'</small><h4><a href="'+esc(url)+'">'+esc(number)+'</a> · '+esc(title)+'</h4><p>'+esc(action)+'</p></article>').join('');
 const legislation=legislativeResearch(extra)+(examples?'<h3>Recently introduced measures</h3>'+examples:'');
 const compare={
  corporate:pac?.classified?money(pac.corporate.net):'Unavailable',
  stocks:stocks?money(stocks.low)+' – '+money(stocks.high):'Unavailable',stockYear:stocks?'2025':'Unreviewed',
  alignment:stats.alignmentEligible?(stats.aligned/stats.alignmentEligible*100).toFixed(1)+'%':'Unavailable',
  missed:stats.eligible?stats.missed+' of '+stats.eligible:'Unavailable',
  coverage:stats.archived+' / '+stats.expected,legislation:String(l.sponsored)
 };
 if(f?.to)Object.assign(compare,{receipts:money(f.receipts),spending:money(f.spending),cash:money(f.cash),period:'2026 cycle through '+f.to});
 return {campaign,legislation,compare,indicator:disclosureIndicator(f,path),hero:dashboard(f,p.stock,false),voting:votingResearch(stats,m.slug)};
}
