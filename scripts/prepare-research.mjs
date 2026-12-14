import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {researchGraphic} from './research-graphics.mjs';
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
const references=new WeakMap();
const add=(key,range,row,reference)=>{
 const entry={...row,from:range[0],to:range[1]};
 data[key].push(entry);
 if(reference&&range[0]===years[0]&&range[1]===years.at(-1))references.set(entry,reference);
};
for(const [code,state] of Object.entries(index.states)){
 for(let shard=0;shard<8;shard++){
  let histories;try{histories=await read('routes/history/presidential-'+code+'-'+shard);}catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const records of Object.values(histories)){
   for(const range of ranges){
    const m=countyResearch(records,...range);if(!m)continue;
    const label=m.last.slug.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())+', '+state.abbreviation;
    const base={name:label,year:m.last.year,office:'Presidential',url:'/presidential/'+m.last.year+'/'+state.slug+'/'+m.last.slug,count:m.count};
    add('competitive-counties',range,{...base,value:m.competitive});
    add('political-shifts',range,{...base,value:Math.abs(m.shift),detail:m.shift>=0?'Toward Democrats':'Toward Republicans'},{from:m.first.drMargin,to:m.last.drMargin,firstYear:m.first.year});
    if(m.streak)add('voting-streaks',range,{...base,value:m.streak,detail:m.last.party},m.streakYears);
    if(m.relativeCount>=2)add('county-state-differences',range,{...base,value:Math.abs(m.relative),detail:m.relative>=0?'More Democratic':'More Republican',count:m.relativeCount},m.relativeMargins);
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
  add('swing-states',range,{...base,value:mean(rows.map(r=>Math.abs(r.value)<5?100:0))},rows);
  add('state-realignments',range,{...base,value:Math.abs(last.value-first.value),detail:last.value>=first.value?'Toward Democrats':'Toward Republicans'},{from:first.value,to:last.value,firstYear:first.year});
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
// Reuse the actual built homepage shell, including its navigation and footer.
const home=await readFile('dist/index.html','utf8');
const shell=(home.match(/<header\b[\s\S]*?<\/header>/)||[])[0]||'';
const nav=(home.match(/<nav class="group-nav[^"]*"[\s\S]*?<\/nav>/)||[])[0]||'';
const footer=(home.match(/<footer class="site-footer"[\s\S]*?<\/footer>/)||[])[0]||'';
const absolute=html=>html.replace(/(href|src)="\.\//g,'$1="/');
const page=(title,description,path,body)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#10131e"><title>'+esc(title)+' | The Election Standard</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+origin+path+'"><meta property="og:type" content="website"><meta property="og:title" content="'+esc(title)+' | The Election Standard"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+origin+path+'"><meta property="og:image" content="'+origin+'/share-card.png"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/brand-mark.svg?v=3"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css?v=standard3"><link rel="stylesheet" href="/editorial.css?v=standard3"><link rel="stylesheet" href="/trust.css"><link rel="stylesheet" href="/research.css"><script type="module" src="/site-search.js"></script><script type="module" src="/site-info.js"></script></head><body class="editorial-page"><a class="skip-link" href="#main-content">Skip to content</a>'+absolute(shell+nav).replace('href="/insights/"','href="/insights/" aria-current="page"')+'<main class="wrap research" id="main-content">'+body+'</main>'+absolute(footer)+'</body></html>';
const latestRange=[years[0],years.at(-1)];
const rank=(key)=>data[key].filter(r=>!r.from||r.from===latestRange[0]&&r.to===latestRange[1]).sort((a,b)=>(studies[key][3]?1:-1)*(a.value-b.value)||a.name.localeCompare(b.name));
const hooks=['Where every vote matters','The places changing fastest','The battlegrounds that keep coming back','Loyalty across generations','When America was nearly tied','Races decided on a knife edge','Counties that break the mold','A changing political landscape'];
const card=(key,i)=>{const [title,method,unit]=studies[key],rows=rank(key),top=rows[0];return '<a class="research-card" href="/insights/'+key+'/"><div class="research-card-top"><span class="research-kicker">Research / '+String(i+1).padStart(2,'0')+'</span><span aria-hidden="true">↗</span></div>'+researchGraphic(key,rows,references.get(top))+'<span class="research-hook">'+esc(hooks[i])+'</span><h2>'+esc(title)+'</h2>'+(top?'<div class="research-card-stat"><strong>'+top.value.toFixed(2)+' <small>'+esc(unit)+'</small></strong><span>'+esc(top.name)+'</span></div>':'<p>Coverage unavailable</p>')+'<p>'+esc(method)+'</p><span class="research-open">Explore the data →</span></a>';};
const featured=rank('political-shifts')[0];
const graphicsScript='<script type="module" src="/research-motion.js"></script>';
const hero='<section class="research-hero"><div><span class="research-kicker">THE STANDARD / ORIGINAL RESEARCH</span><h1>Beyond the <em>ballot.</em></h1><p>Discover the places, patterns and political shifts shaping America. Explore the stories hidden inside decades of election returns.</p><a class="editorial-primary" href="#research-studies">Explore the research ↓</a></div><div class="research-hero-art" aria-hidden="true"><svg viewBox="0 0 400 240"><g fill="none" stroke="#64748b" opacity=".25"><path d="M20 40H380M20 90H380M20 140H380M20 190H380"/><path d="M60 20V220M130 20V220M200 20V220M270 20V220M340 20V220"/></g><path class="research-line" d="M20 180L80 150 140 165 200 95 260 110 320 45 380 60" fill="none" stroke="#60a5fa" stroke-width="5" stroke-linecap="round"/><path class="research-line" d="M20 65L80 95 140 80 200 145 260 125 320 190 380 170" fill="none" stroke="#f87171" stroke-width="5" stroke-linecap="round"/></svg><span>Explore the patterns behind the results</span></div></section>';
await mkdir('dist/insights',{recursive:true});
await writeFile('dist/insights/index.html',page('Election Insights','Original research from archived American election returns.','/insights/',hero+'<div class="research-strip"><div><strong>'+Object.keys(studies).length+'</strong><span>Original research tools</span></div><div><strong>'+years[0]+'–'+years.at(-1)+'</strong><span>County comparison period</span></div><div><strong>Live archive</strong><span>Recalculated on every build</span></div></div>'+(featured?'<a class="research-feature" href="/insights/political-shifts/"><span class="research-kicker">FROM THE DATA</span><h2>'+esc(featured.name)+' recorded a '+featured.value.toFixed(2)+' point partisan shift</h2><p>'+esc(featured.detail)+' across its comparable archived records in the selected period.</p>'+researchGraphic('political-shifts',[featured],references.get(featured))+'<span>See the biggest shifts →</span></a>':'')+'<section id="research-studies"><div class="editorial-section-heading"><h2>Find your next discovery</h2></div><div class="research-grid">'+Object.keys(studies).map(card).join('')+'</div></section>'+graphicsScript));
const historical=rank('closest-presidential').slice(0,3);
const historySection=historical.length?'<section class="home-section home-discovery" aria-labelledby="history-heading"><div class="editorial-section-heading"><h2 id="history-heading">History was closer than you think.</h2><a href="/insights/closest-presidential/">Explore close elections ↗</a></div><p>Discover the narrowest national popular-vote margins in our comparable presidential archive.</p><div class="home-discovery-grid">'+historical.map(r=>'<a href="'+'/presidential/'+r.year+'"><span class="research-kicker">PRESIDENTIAL ELECTION</span><strong>'+r.year+'</strong><span>'+r.value.toFixed(2)+' percentage-point margin</span><span class="research-open">Explore results →</span></a>').join('')+'</div></section>':'';
const snapshot=await read('ap-midterms-2026');
const counties=await read('midterm-counties-2026');
const datasetDate=v=>{const d=v?.retrievedAt||v?.date;return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(0,10):null;};
const datasets=[['2026 election results',datasetDate(snapshot),'/midterms'],['2026 county returns',datasetDate(counties),'/midterms']].filter(r=>r[1]).sort((a,b)=>b[1].localeCompare(a[1]));
const archiveLinks=Object.entries(index.offices).filter(([k,v])=>['presidential','senate','house','governor'].includes(k)&&v.years.length).map(([k,v])=>{const year=Math.max(...v.years);return '<a href="/'+k+'/'+year+'"><span>'+esc(({presidential:'President',senate:'U.S. Senate',house:'U.S. House',governor:'Governor'})[k])+'</span><strong>'+year+'</strong></a>';}).join('');
const datasetSection='<section class="home-section home-datasets" aria-labelledby="dataset-heading"><div class="editorial-section-heading"><h2 id="dataset-heading">Inside the archive</h2><a href="/methodology">Data &amp; methodology ↗</a></div><div class="home-dataset-layout"><div><span class="research-kicker">DATED DATA SNAPSHOTS</span>'+ (datasets.length?datasets.map(([label,date,url])=>'<a class="home-dataset-row" href="'+url+'"><span>'+esc(label)+'</span><time datetime="'+date+'">'+date+'</time></a>').join(''):'<p>See source notes for snapshot dates.</p>')+'<small>Recorded snapshot dates, not a live feed.</small></div><div><span class="research-kicker">LATEST ARCHIVED ELECTION YEARS</span><div class="home-archive-links">'+archiveLinks+'</div></div></div></section>';
const homeSection='<section class="home-section research-home" aria-labelledby="research-home-heading"><div class="editorial-section-heading"><h2 id="research-home-heading">Election Insights</h2><a href="/insights/">All research ↗</a></div><p>Original findings calculated from our historical election database. Explore the evidence behind each discovery.</p>'+(featured?'<a class="home-finding" href="/insights/political-shifts/"><span class="research-kicker">FROM THE DATA</span><strong>'+esc(featured.name)+' · '+featured.value.toFixed(2)+' point shift</strong><span>'+esc(featured.detail)+' · '+latestRange.join('–')+' comparison window</span><span class="research-open">Explore the largest shifts →</span></a>':'')+'<div class="research-grid">'+['competitive-counties','political-shifts','swing-states'].map(k=>card(k,Object.keys(studies).indexOf(k))).join('')+'</div></section>';
let homepage=home.replace('</head>','<link rel="stylesheet" href="/research.css">'+graphicsScript+'</head>').replace('<section class="home-section" aria-labelledby="explore-heading">',homeSection+'<section class="home-section" aria-labelledby="explore-heading">').replace('<section class="home-section home-guide"',historySection+datasetSection+'<section class="home-section home-guide"').replace(/href="(?:\.\/|\/)methodology\.html"/g,'href="/methodology"').replace('href="./president.html#sources">Data &amp; methodology','href="/methodology">Data &amp; methodology');
// Keep the newsroom above the longer explanatory guide, preserving all its searchable copy.
const guide=homepage.match(/<section class="home-section home-guide"[\s\S]*?<\/section>\s*<section class="home-section" aria-labelledby="latest-heading">/);
if(guide){const marker='<section class="home-section" aria-labelledby="latest-heading">';const guideHtml=guide[0].slice(0,guide[0].lastIndexOf(marker));homepage=homepage.replace(guide[0],marker).replace('<footer id="sources"',guideHtml+'<footer id="sources"');}
await writeFile('dist/index.html',homepage);
for(const [key,[title,method,unit,ascending]] of Object.entries(studies)){
 const rows=data[key].sort((a,b)=>(ascending?1:-1)*(a.value-b.value)||a.name.localeCompare(b.name));
 const latest=ranges.find(r=>r[0]===years[0]&&r[1]===years.at(-1));
 const selected=rows.filter(r=>!r.from||r.from===latest[0]&&r.to===latest[1]);
 const table=selected.slice(0,100).map(r=>'<tr><th scope="row"><a href="'+esc(r.url)+'">'+esc(r.name)+'</a></th><td>'+r.year+'</td><td>'+esc(r.office)+'</td><td>'+r.value.toFixed(2)+'</td><td>'+esc(r.detail||'')+'</td></tr>').join('');
 const dir='dist/insights/'+key;await mkdir(dir,{recursive:true});
 await writeFile(dir+'/data.json',JSON.stringify({rows,unit,ascending,ranges,latest}));
 await writeFile(dir+'/index.html',page(title,method,'/insights/'+key+'/','<a class="research-back" href="/insights/">← All research</a><section class="research-study-head"><span class="research-kicker">ORIGINAL RESEARCH / '+esc(unit)+'</span><h1>'+esc(title)+'</h1><p>'+esc(method)+'</p></section><p id="research-finding">'+(selected.length?esc(selected[0].name)+' leads this ranking at '+selected[0].value.toFixed(2)+' '+esc(unit)+'. '+selected.length+' qualifying records.':'No qualifying records.')+'</p><div id="research-controls"></div><div id="research-chart"></div><div class="research-table"><table><caption>Ranked results ('+esc(unit)+')</caption><thead><tr><th>Place / contest</th><th>Year</th><th>Election</th><th>Metric</th><th>Direction</th></tr></thead><tbody id="research-rows">'+table+'</tbody></table></div><p>Methodology: '+esc(method)+' Coverage is limited to available archived returns. Reporting boundaries and vote bases may change. <a href="/methodology">Sources and coverage</a>.</p><script type="module" src="/research.js"></script>'));
}
console.log('Generated '+Object.keys(studies).length+' research studies.');
