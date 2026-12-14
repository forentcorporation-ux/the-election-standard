import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {countyResearch,closestRace,margin,mean} from './research-math.mjs';
import {presidentialRows} from '../public/presidential-history.js';
const read=async p=>JSON.parse(await readFile('dist/data/'+p+'.json','utf8'));
const index=await read('routes/index');
const studies={
 'competitive-counties':['America’s most competitive counties','Mean absolute Democratic–Republican margin across comparable archived presidential elections; smaller is more competitive.','pp',true],
 'political-shifts':['America’s largest political shifts','Absolute change in Democratic–Republican margin between first and last comparable county records.','pp',false],
 'swing-states':['Historically significant swing states','Share of available presidential elections with a Democratic–Republican margin under five points.','%',false],
 'voting-streaks':['Counties with the longest partisan voting streaks','Consecutive same-party wins in available comparable records, ending at the selected period. Missing contests are not inferred.','elections',false],
 'closest-presidential':['Closest presidential elections','National popular-vote margin between the two leading named candidates; not Electoral College margin.','pp',true],
 'closest-senate-governor':['Closest Senate and gubernatorial elections','Final candidate margin, excluding disputed, preliminary and incomplete tallies.','pp',true],
 'county-state-differences':['Counties voting differently from their state','Absolute mean signed county-minus-state Democratic–Republican margin; requires at least two matched records.','pp',false],
 'state-realignments':['States undergoing political realignment','Absolute change in statewide Democratic–Republican margin between selected endpoints.','pp',false]
};
const years=index.offices.presidential.years.filter(y=>y>=2004).sort((a,b)=>a-b);
const ranges=years.flatMap((a,i)=>years.slice(i+1).map(b=>[a,b]));
const data=Object.fromEntries(Object.keys(studies).map(k=>[k,[]]));
const stateHistory={};
const add=(key,range,row)=>data[key].push({...row,from:range[0],to:range[1]});
for(const [code,state] of Object.entries(index.states)){
 for(let shard=0;shard<8;shard++){
  let histories;try{histories=await read('routes/history/presidential-'+code+'-'+shard);}catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const records of Object.values(histories)){
   for(const range of ranges){
    const m=countyResearch(records,...range);if(!m)continue;
    const label=m.last.slug.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())+', '+state.abbreviation;
    const base={name:label,year:m.last.year,office:'Presidential',url:'/presidential/'+m.last.year+'/'+state.slug+'/'+m.last.slug,count:m.count};
    add('competitive-counties',range,{...base,value:m.competitive});
    add('political-shifts',range,{...base,value:Math.abs(m.shift),detail:m.shift>=0?'Toward Democrats':'Toward Republicans'});
    if(m.streak)add('voting-streaks',range,{...base,value:m.streak,detail:m.last.party});
    if(m.relativeCount>=2)add('county-state-differences',range,{...base,value:Math.abs(m.relative),detail:m.relative>=0?'More Democratic':'More Republican',count:m.relativeCount});
   }
  }
 }
}
for(const year of index.offices.presidential.years){
 const states=await read(year+'-state'),extras=year<2004?await read(year+'-candidates'):{};
 const totals=new Map();let total=0;
 for(const [code,v] of Object.entries(states)){
  if(!index.states[code]||!(v[2]>0))continue;
  (stateHistory[code]??=[]).push({year,value:margin(...v)});
  total+=v[2];
  for(const r of presidentialRows(year,v,extras[code]||[],code)){const key=r.name;const old=totals.get(key)||{...r,votes:0};old.votes+=r.votes;totals.set(key,old);}
 }
 const value=year===1960?null:closestRace([...totals.values()],total);
 if(value!==null)data['closest-presidential'].push({name:year+' presidential election',year,office:'Presidential',value,url:'/presidential/'+year});
}
for(const [code,records] of Object.entries(stateHistory)){
 const state=index.states[code];if(state.abbreviation==='DC')continue;
 for(const range of ranges){
  const rows=records.filter(r=>r.year>=range[0]&&r.year<=range[1]).sort((a,b)=>a.year-b.year);if(rows.length<2)continue;
  const first=rows[0],last=rows.at(-1),base={name:state.name,year:last.year,office:'Presidential',url:'/presidential/'+last.year+'/'+state.slug,count:rows.length};
  add('swing-states',range,{...base,value:mean(rows.map(r=>Math.abs(r.value)<5?100:0))});
  add('state-realignments',range,{...base,value:Math.abs(last.value-first.value),detail:last.value>=first.value?'Toward Democrats':'Toward Republicans'});
 }
}
for(const office of ['senate','governor'])for(const year of index.offices[office].years){
 const archive=await read(office==='governor'?'governor/'+year:'congress/senate-'+year);
 for(const [code,raw] of Object.entries(archive)){
  const state=index.states[code];if(!state)continue;
  for(const race of office==='governor'?[raw]:raw){
   if(race.round==='First round'||race.outcome==='disputed'||race.ballotAccounting?.ambiguous)continue;
   const final=race.rankedChoice||race;
   const value=closestRace(final.candidates.map(([name,party,label,votes])=>({name,party,votes})),final.total);
   if(value!==null)data['closest-senate-governor'].push({name:state.name+(race.special?' (special)':''),year,office:office==='senate'?'Senate':'Governor',value,url:'/'+office+'/'+year+'/'+state.slug+(office==='senate'?'?race='+encodeURIComponent(race.id):'')});
  }
 }
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const origin=process.env.SITE_URL||'https://theelectionstandard.com';
const nav='<nav class="group-nav wrap"><a href="/">Home</a><a href="/elections">Election results</a><a href="/insights/">Election Insights</a><a href="/methodology.html">Data &amp; coverage</a></nav>';
const page=(title,description,path,body)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' | The Election Standard</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+origin+path+'"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/editorial.css"><link rel="stylesheet" href="/research.css"></head><body class="editorial-page">'+nav+'<main class="wrap research">'+body+'</main></body></html>';
await mkdir('dist/insights',{recursive:true});
await writeFile('dist/insights/index.html',page('Election Insights','Original research from archived American election returns.','/insights/','<h1>Election Insights</h1><p>Explore original research calculated from The Election Standard’s historical election archive.</p><div class="research-grid">'+Object.entries(studies).map(([key,[title,method]])=>'<a href="/insights/'+key+'/" class="research-card"><h2>'+esc(title)+'</h2><p>'+esc(method)+'</p></a>').join('')+'</div>'));
for(const [key,[title,method,unit,ascending]] of Object.entries(studies)){
 const rows=data[key].sort((a,b)=>(ascending?1:-1)*(a.value-b.value)||a.name.localeCompare(b.name));
 const latest=ranges.find(r=>r[0]===years[0]&&r[1]===years.at(-1));
 const selected=rows.filter(r=>!r.from||r.from===latest[0]&&r.to===latest[1]);
 const table=selected.slice(0,100).map(r=>'<tr><th scope="row"><a href="'+esc(r.url)+'">'+esc(r.name)+'</a></th><td>'+r.year+'</td><td>'+esc(r.office)+'</td><td>'+r.value.toFixed(2)+'</td><td>'+esc(r.detail||'')+'</td></tr>').join('');
 const dir='dist/insights/'+key;await mkdir(dir,{recursive:true});
 await writeFile(dir+'/data.json',JSON.stringify({rows,unit,ascending,ranges,latest}));
 await writeFile(dir+'/index.html',page(title,method,'/insights/'+key+'/','<a href="/insights/">All research</a><h1>'+esc(title)+'</h1><p>'+esc(method)+'</p><p id="research-finding">'+(selected.length?esc(selected[0].name)+' leads this ranking at '+selected[0].value.toFixed(2)+' '+esc(unit)+'. '+selected.length+' qualifying records.':'No qualifying records.')+'</p><div id="research-controls"></div><div id="research-chart"></div><div class="research-table"><table><caption>Ranked results ('+esc(unit)+')</caption><thead><tr><th>Place / contest</th><th>Year</th><th>Election</th><th>Metric</th><th>Direction</th></tr></thead><tbody id="research-rows">'+table+'</tbody></table></div><p>Methodology: '+esc(method)+' Coverage is limited to available archived returns. Reporting boundaries and vote bases may change. <a href="/methodology.html">Sources and coverage</a>.</p><script type="module" src="/research.js"></script>'));
}
console.log('Generated '+Object.keys(studies).length+' research studies.');
