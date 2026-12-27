import {profileName} from '../public/candidate-profile-links.js';
import {countyInsight,renderCountyInsights} from '../public/local-insight-math.js';
import {analyticsPolicy} from './analytics-policy.js';
import {percentageTotal,ballotNote,comparableHistory} from '../public/election-math.js';
import {renderCountyAnalysis} from './county-analysis.js';
import {describeResult,historyShard} from './election-insights.js';
import {presidentialRows} from '../public/presidential-history.js';
import {countyCandidates} from '../public/candidate-colors.js';
const ORIGIN='https://theelectionstandard.com';
const aliases={president:'presidential',presidential:'presidential',senate:'senate',house:'house',governor:'governor'};
const titles={presidential:'Presidential',senate:'U.S. Senate',house:'U.S. House',governor:'Governor'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Number(n||0).toLocaleString('en-US');
const primary=rows=>rows.find(r=>!r.special&&r.round!=='First round')||rows.find(r=>!r.special)||rows[0];
async function asset(env,path){return env.ASSETS.fetch(new Request('https://assets.internal'+path));}
async function json(env,path){const r=await asset(env,'/data/'+path+'.json');if(!r.ok)throw Error('Missing archive asset: '+path);return r.json();}
async function countyHistory(env,office,code,area){
 const response=await asset(env,`/data/routes/history/${office}-${code}-${historyShard(area)}.json`);
 // A missing optional history file must not hide the current result.
 if(response.status===404)return [];
 if(!response.ok)throw Error('Could not retrieve archived election history');
 return (await response.json())[area]||[];
}
function page(template,title,description,path,heading,content,intro=description){
 let html=template.replace(/<title>[\s\S]*?<\/title>/,`<title>${esc(title)}</title>`);
 for(const [key,value] of [['name="description"',description],['property="og:title"',title],['property="og:description"',description],['property="og:url"',ORIGIN+path]]){
  html=html.replace(new RegExp('<meta\\s+'+key+'[^>]*>','i'),`<meta ${key} content="${esc(value)}">`);
 }
 html=html.replace(/<link\s+rel="canonical"[^>]*>/i,`<link rel="canonical" href="${ORIGIN+path}">`);
 html=html.replace(/<div class="explorer-title">[\s\S]*?<\/p><\/div>/,`<div class="explorer-title"><div class="eyebrow">ELECTION RESULTS ARCHIVE</div><h1>${esc(heading)}</h1><p>${esc(intro)}</p></div>`);
 html=html.replace(/href="[^"]*#(sources|main-content)"/g,(_,fragment)=>`href="${path}#${esc(fragment)}"`);
 html=html.replace('</main>',content+'</main>');
 if(html.includes('id="route-results-heading"'))html=html.replace(/(<div class="explorer-title">[\s\S]*?<\/p>)(<\/div>)/, '$1<nav class="route-quick-links" aria-label="Election page sections"><a href="#route-results-heading">Archived results &amp; insights</a></nav>$2');
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate'}});
}
function notFound(){return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Election result not found | The Election Standard</title><h1>Election result not found</h1><p>This election or reporting area is not in the archive.</p><a href="/elections">Browse available election results</a></html>',{status:404,headers:{'Content-Type':'text/html; charset=utf-8'}});}
const links=(entries)=>'<ul class="route-links">'+entries.map(([url,name])=>`<li><a href="${esc(url)}">${esc(name)}</a></li>`).join('')+'</ul>';
// Cross-office links explicitly identify the study's scope, including House pages.
function relatedResearch(office,code,area){
 const studies=[];
 if(office==='senate'||office==='governor')
  studies.push(['closest-senate-governor','Closest Senate and governor races']);
 if(area){
  studies.push(['county-state-differences','How counties differ from their state in presidential elections']);
  if(office==='presidential'||office==='house')
   studies.push(['competitive-counties','Most competitive presidential counties']);
 }else if(code){
  studies.push(['state-realignments','Changes in presidential margins by state']);
  if(studies.length===1)studies.push(['political-shifts','Largest county shifts in presidential voting']);
 }else{
  if(office==='presidential')studies.push(['closest-presidential','Closest presidential popular votes']);
  if(office==='house')studies.push(['voting-streaks','Presidential voting streaks by county']);
  studies.push(['swing-states','How often states vote within five points for president']);
 }
 return '<h3>Related election research</h3>'+links(studies.map(([key,label])=>['/insights/'+key+'/',label]));
}
function table(rows,total,denominator=total,office,code){return `<div class="route-table"><table><caption>Archived vote totals</caption><thead><tr><th scope="col">Candidate / party</th><th scope="col">Votes</th><th scope="col">Share</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${profileName(r.name,office,code,esc)}<small>${esc(r.label)}</small></th><td>${Number.isFinite(r.votes)?number(r.votes):'Unavailable'}</td><td>${denominator>0&&Number.isFinite(r.votes)?(r.votes/denominator*100).toFixed(1)+'%':'—'}</td></tr>`).join('')}</tbody></table></div>`;}
function contestLabel(office,race){
 if(!race)return '';
 const district=office==='house'&&race.district&&race.district!=='0'?'District '+race.district:'';
 const special=race.special?'Special election':'';
 return [district,special,race.round].filter(Boolean).join(' · ');
}
async function results(env,office,year,code,area,raceId){
 if(office==='presidential'){
  if(area){const local=await json(env,`${year}-${code}`),r=local.rows.find(r=>r[0]===area);if(!r)return null;return {rows:presidentialRows(year,r.slice(2,5),local.candidates?.[area]||[],code),total:r[4],note:local.voteBasisNote,limitedBasis:local.voteBasis==='two-party-only'};}
  const data=await json(env,`${year}-state`),extra=year<2004?await json(env,`${year}-candidates`):{};
  if(code)return {rows:presidentialRows(year,data[code],extra[code]||[],code),total:data[code][2]};
  const totals=Object.values(data).reduce((a,b)=>a.map((v,i)=>v+b[i]),[0,0,0]);return {rows:presidentialRows(year,totals),total:totals[2]};
 }
 const data=await json(env,office==='governor'?`governor/${year}`:`congress/${office}-${year}`);
 if(!code)return null;
 const races=office==='governor'?[data[code]]:data[code];
 const regular=races.filter(r=>!r.special);
 const race=office==='governor'?races[0]:races.find(r=>r.id===raceId)||(office==='senate'?primary(races):regular.length===1?regular[0]:null);
 if(area){
  if(race?.counties?.[area]?.some(v=>v>0)){const rows=countyCandidates(office==='governor'?{...race,candidates:race.candidates.map(c=>c.slice(0,4))}:race,area);return {rows,total:race.counties[area].reduce((a,b)=>a+b,0),source:race.countySource,contest:contestLabel(office,race),provisional:race.round==='First round'||Boolean(race.countyRound)||race.outcome==='disputed',note:[race.countyRound||'',race.special?'Special election':race.round||'',race.countyNote].filter(Boolean).join(' ')};}
  if(office!=='house'||raceId!==null)return null;
  const counties=await json(env,`congress/house-counties-${year}`),votes=counties[code]?.[area];if(!votes)return null;
  return {rows:countyCandidates({counties:{[area]:votes},candidates:[]},area),total:votes.reduce((a,b)=>a+b,0),source:'/methodology#house',note:'These archived county returns are available by party only. Statewide or district candidate totals are available through the election explorer.'};
 }
 const selected=race?[race]:races.filter(r=>!r.special);
 const rows=selected.flatMap(r=>(r.rankedChoice?.candidates||r.candidates).map(c=>({name:c[0],label:c[2],votes:c[3]}))).sort((a,b)=>b.votes-a.votes);
 return {rows,total:selected.reduce((a,r)=>a+(r.rankedChoice?.total||r.total),0),denominator:selected.some(r=>percentageTotal(r)===null)?null:selected.reduce((a,r)=>a+(r.rankedChoice?.total||r.total),0),contest:contestLabel(office,race),provisional:race?.round==='First round'||race?.outcome==='disputed',source:race?.rankedChoice?.source||race?.source,note:!race?'Combined regular House district returns.':[race.special?'Special election':race.rankedChoice?'Final ranked-choice round (local maps show first choices)':race.round||'',race.coverage,ballotNote(race),...(race.notes||[])].filter(Boolean).join(' ')};
}
export default {async fetch(request,env){
 const url=new URL(request.url),parts=url.pathname.split('/').filter(Boolean),key=parts[0]?.replace(/\.html$/,'');
 if(url.pathname==='/analytics-policy.json')return analyticsPolicy(request);
 const office=Object.hasOwn(aliases,key)?aliases[key]:undefined;
 if(!office&&url.pathname!=='/elections'&&url.pathname!=='/elections/')return env.ASSETS.fetch(request);
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
 const index=await json(env,'routes/index');
 if(url.pathname==='/elections/')return Response.redirect(new URL('/elections'+url.search,url),301);
 if(!office){
  const template=await (await asset(env,'/president')).text();
  const content='<section id="election-route-content" class="route-results"><p><a href="/results-2026">Explore the 2026 election results →</a></p><p>Browse archived election returns by office, year, state, and available county or local reporting area. County coverage varies by election.</p>'+Object.entries(index.offices).map(([o,m])=>`<h2>${titles[o]} election results</h2>${links([...m.years].reverse().map(y=>[`/${o}/${y}`,`${y} ${titles[o]} results`]))}`).join('')+'</section>';
  return page(template.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,'<main class="wrap" id="main-content" tabindex="-1"><div class="explorer-title"><h1>Election results archive</h1><p>Browse results by office, year, and place.</p></div></main>').replace(/<script[^>]*src="[^"]*federal-explorer[^"]*"[^>]*><\/script>/,''),'Election Results Archive by Year and State | The Election Standard','Browse presidential, Senate, House, and governor election results by year, state, and county.','/elections','Election results archive',content);
 }
 const meta=index.offices[office],legacy=parts.length===1;
 const requestedYear=legacy?url.searchParams.get('year'):parts[1];
 if(requestedYear!==null&&!/^\d{4}$/.test(requestedYear))return notFound();
 let year=Number(requestedYear??2024);
 let code=legacy?url.searchParams.get('state'):null,area=legacy?url.searchParams.get('area'):null;
 // Old explorer links predate the archive and select the closest supported contest.
 if(legacy&&code){
  const available=meta.years.filter(y=>meta.states[y]?.includes(code));
  if(!available.length)return notFound();
  year=available.sort((a,b)=>Math.abs(a-year)-Math.abs(b-year)||b-a)[0];
 }
 if(!meta.years.includes(year)||parts.length>4)return notFound();
 const catalog=await json(env,`routes/${office}-${year}`);
 let state=legacy?catalog.states[code]:Object.values(catalog.states).find(s=>s.slug===parts[2]);
 if(!legacy&&state)code=Object.keys(catalog.states).find(k=>catalog.states[k]===state);
 if((legacy&&code&&!state)||(!legacy&&parts[2]&&!state))return notFound();
 if(!legacy&&parts[3]){const entry=Object.entries(state.areas).find(([,a])=>a.slug===parts[3])||Object.entries(state.areas).find(([,a])=>a.aliases?.includes(parts[3]));if(!entry)return notFound();area=entry[0];}
 if(!legacy&&!parts[3]&&state&&url.searchParams.has('area'))area=url.searchParams.get('area');
 if(area&&(!state||!Object.hasOwn(state.areas,area)))return notFound();
 const requestedRace=url.searchParams.get('race');
 let distinctRace=requestedRace;
 if(requestedRace!==null){
  if(!state||office==='presidential')return notFound();
  const archive=await json(env,office==='governor'?`governor/${year}`:`congress/${office}-${year}`);
  const races=office==='governor'?[archive[code]]:archive[code];
  if(!races?.some(r=>r?.id===requestedRace))return notFound();
  const regular=races.filter(r=>!r.special);
  const defaultRace=office==='governor'?races[0]:office==='senate'?primary(races):regular.length===1?regular[0]:null;
  // Explicit selection of the route's default contest follows the same URL.
  if(defaultRace?.id===requestedRace&&(office!=='house'||area))distinctRace=null;
 }
 const path=`/${office}/${year}`+(state?'/'+state.slug:'')+(area?'/'+state.areas[area].slug:'');
 const destination=new URL(path,url);
 destination.search=url.search;
 for(const k of ['year','state','area'])destination.searchParams.delete(k);
 if(office==='house'&&area)destination.searchParams.delete('view');
 if(distinctRace===null)destination.searchParams.delete('race');
 if(destination.href!==url.href)return Response.redirect(destination.href,301);
 const canonical=path+(distinctRace===null?'':'?'+new URLSearchParams({race:distinctRace}));
 const place=area?`${state.areas[area].name}, ${state.name}`:state?.name||'United States';
 let title=`${year} ${place} ${titles[office]} Election Results | The Election Standard`;
 let description=`Explore ${year} ${titles[office].toLowerCase()} election results for ${place}: archived vote totals, vote shares, and an interactive results map.`;
 let template=await (await asset(env,'/'+(office==='presidential'?'president':office))).text();
 template=template.replace('</head>','<link rel="stylesheet" href="/mobile-seo.css"></head>');
 if(area)template=template.replace(/<div class="control"><label\b[^>]*for="election-year"[^>]*>[\s\S]*?<\/select><\/div>/,'');
 // National analysis uses static build-time fragments and preserves existing routing.
 if(!state){
  const response=await asset(env,`/data/national-analysis/${office}-${year}.json`);
  if(response.ok){
   const stored=await response.json();
   if(stored.html)template=template.replace(/<section id="national-election-analysis"[^>]*><\/section>/,`<section id="national-election-analysis" class="state-election-insights national-election-analysis" aria-labelledby="national-analysis-heading" data-analysis-key="${office}-${year}">${stored.html}</section>`);
  }
 }
 // State-specific insight fragments are computed offline, not recalculated per visit.
 if(state&&!area){
  const response=await asset(env,`/data/state-insights/${office}-${year}-${code}.json`);
  if(response.ok){
   const stored=await response.json(),selectedRace=url.searchParams.get('race');
   const markup=selectedRace&&selectedRace!==stored.defaultRaceId?(Object.hasOwn(stored.races,selectedRace)?stored.races[selectedRace]:''):stored.default;
   const raceKey=selectedRace||stored.defaultRaceId||'';
   if(markup)template=template.replace(/<section id="state-election-insights"[^>]*><\/section>/,`<section id="state-election-insights" class="state-election-insights" aria-labelledby="state-insights-heading" data-insight-key="${office}-${year}-${code}:${esc(raceKey)}">${markup}</section>`);
  }
 }
 const info=await results(env,office,year,code,area,url.searchParams.get('race'));
 if(area&&!info)return notFound();
 const contest=info?.contest?' · '+info.contest:'';
 if(contest)title=title.replace(' | The Election Standard',contest+' | The Election Standard');
 let history=[],record,insight;
 if(area){
  const available=await countyHistory(env,office,code,area);
  const selectedRace=url.searchParams.get('race')||'';
  const markup=renderCountyInsights(countyInsight(available,year,selectedRace));
  if(markup)template=template.replace(/<section id="state-election-insights"[^>]*><\/section>/,`<section id="state-election-insights" class="state-election-insights" aria-labelledby="state-insights-heading" data-insight-key="${office}-${year}-${code}:${esc(selectedRace)}:${esc(area)}">${markup}</section>`);
  record=available.find(r=>r.year===year);
  const race=url.searchParams.get('race');
  if(record&&race&&race!==record.raceId)record=null;
  history=record?[...available].sort((a,b)=>b.year-a.year):[];
  const previous=history.find(r=>r.year<year&&comparableHistory(record,r));
  insight=describeResult(info,state.areas[area].name,index.states[code].abbreviation,year,titles[office].toLowerCase(),record,previous,state.name);
  if(insight)description=insight.description;
 }
 if(!area&&info){
  const count=state?Object.keys(state.areas).length:Object.keys(catalog.states).length;
  if(office==='house'&&!info.contest&&info.note.startsWith('Combined')){
   description=`${place} recorded ${number(info.total)} votes across the regular U.S. House contests in this archive. Local returns are available for ${number(count)} reporting areas.`;
  }else{
   insight=describeResult(info,place,state?index.states[code].abbreviation:'U.S.',year,titles[office].toLowerCase(),null,null,place);
   if(insight)description=insight.description;
  }
 }else if(!area){
  const places=Object.values(catalog.states);
  description=`Browse archived ${year} ${titles[office]} results for ${number(places.length)} states or jurisdictions${places.length?`, including ${places.slice(0,3).map(s=>s.name).join(', ')}`:''}. Each state page identifies the contests covered.`;
 }
 const crumbs=[['/elections','Election archive'],[`/${office}/${year}`,`${year} ${titles[office]}`]];
 if(state)crumbs.push([`/${office}/${year}/${state.slug}`,state.name]);
 if(area)crumbs.push([path,state.areas[area].name]);
 if(distinctRace!==null)crumbs.push([canonical,info?.contest||'Selected contest']);
 const crumbsMarkup=crumbs.map(([u,n])=>u===canonical&&area
  ? `<span aria-current="page">${esc(n)}</span>`
  : `<a href="${esc(u)}"${u===canonical?' aria-current="page"':''}>${esc(n)}</a>`);
 let content=`<section id="election-route-content" class="route-results" aria-labelledby="route-results-heading"><nav class="route-breadcrumbs" aria-label="Breadcrumb">${crumbsMarkup.join(' <span aria-hidden="true">›</span> ')}</nav><h2 id="route-results-heading">${esc(year+' '+place+' '+titles[office]+' election results')}</h2><p class="county-result-summary">${esc(insight?.summary||description)}</p>`;
 if(info?.rows.length)content+=table(info.rows,info.total,info.denominator===undefined?info.total:info.denominator,office,code)+`<p class="route-total">Total votes: <strong>${info.total>0?number(info.total):'Unavailable'}</strong>.${info.source?' <a href="'+esc(info.source)+'">'+(area?'County data source':'Statewide data source')+'</a>.':''}${info.note?' <span class="route-note">'+esc(info.note)+'</span>':''}</p>`;

 if(info&&!info.rows.length)content+='<p class="route-note">The source contains no usable candidate rows for this election.</p>';
 if(state && code!=="11" && ["house","senate"].includes(office))content+=`<p><a href="/state/${state.slug}/representatives">Explore ${esc(state.name)}’s congressional delegation and candidate profiles</a></p>`;
 content+=relatedResearch(office,code,area);
 if(state&&!Object.keys(state.areas).length)content+='<p class="route-note">County-level returns are unavailable for this contest. The statewide candidate totals are shown above; no county votes are estimated.</p>';
 else if(state)content+='<details'+(!area?' open':'')+'><summary>Browse local results in '+esc(state.name)+'</summary>'+links(Object.values(state.areas).map(a=>[`/${office}/${year}/${state.slug}/${a.slug}`,a.name]))+'</details>';
 else content+='<h3>Results by state</h3>'+links(Object.values(catalog.states).map(s=>[`/${office}/${year}/${s.slug}`,s.name]));
 const years=meta.years.filter(y=>!code||meta.states[y]?.includes(code));
 if(area&&history.length){
  const county=state.areas[area].name;
  content+=`<section class="county-history" aria-labelledby="county-history-heading"><h3 id="county-history-heading">${esc(county)} ${esc(titles[office].toLowerCase())} election history</h3><p class="route-note">Available archived returns for the same reporting-area identifier. Boundaries, reporting units, candidates, and tabulation rounds can change between elections. Swing compares Democratic minus Republican vote share.</p><div class="route-table"><table><caption>${esc(county)} results by election year</caption><thead><tr><th scope="col">Election</th><th scope="col">${office==='house'?'Leading candidate / party':'Leading candidate'}</th><th scope="col">Share</th><th scope="col">Margin</th><th scope="col">Total votes</th></tr></thead><tbody>`;
  const selected=history.findIndex(r=>r.year===year),start=Math.max(0,Math.min(selected-2,history.length-6));
  const displayed=history.slice(start,start+6);
  content+=displayed.map(r=>`<tr${r.year===year?' class="current-election"':''}><th scope="row"><a href="/${office}/${r.year}/${state.slug}/${r.slug}"${r.year===year?' aria-current="page"':''}>${r.year}</a></th><td>${esc(r.tied?'Tie':r.winner)}</td><td>${(r.winnerVotes/r.total*100).toFixed(1)}%</td><td>${r.runner?r.margin.toFixed(1)+' pp':'Not itemized'}</td><td>${number(r.total)}</td></tr>`).join('');
  content+='</tbody></table></div>';
  if(history.length>displayed.length)content+=`<p class="route-note">Showing ${displayed.length} of ${history.length} available elections.</p>`;
  content+=`<details><summary>Other election years for ${esc(county)}</summary>`+links(history.filter(r=>r.year!==year).map(r=>[`/${office}/${r.year}/${state.slug}/${r.slug}`,`${r.year} ${county}`]))+'</details></section>';
 }else if(!area)content+='<details><summary>Other election years</summary>'+links(years.map(y=>[`/${office}/${y}`+(state?'/'+state.slug:''),`${y} ${state?.name||'United States'}`]))+'</details>';
 if(area&&record)content+=renderCountyAnalysis(history,record);
 if(area){
  const other=[];
  for(const [family,metadata] of Object.entries(index.offices)){
   if(family===office)continue;
   const candidates=metadata.years.filter(y=>metadata.states[y]?.includes(code)).sort((a,b)=>Math.abs(a-year)-Math.abs(b-year)||b-a);
   // Read the matching history shard once per office; never link to an unavailable county.
   try{
    const available=await countyHistory(env,family,code,area);
    const match=candidates.map(y=>available.find(r=>r.year===y)).find(Boolean);
    if(match)other.push([`/${family}/${match.year}/${state.slug}/${match.slug}`,`${match.year} ${titles[family]}`]);
   }catch{}
  }
  if(other.length)content+='<h3>Explore other election types in this reporting area</h3>'+links(other);
 }
 content+='</section>';
 const breadcrumbData={
  '@context':'https://schema.org','@type':'BreadcrumbList',
  itemListElement:crumbs.map(([u,n],i)=>({'@type':'ListItem',position:i+1,name:n,item:ORIGIN+u}))
 };
 const enrichedTemplate=template.replace('</head>','<script id="route-breadcrumb-data" type="application/ld+json">'+JSON.stringify(breadcrumbData).replace(/</g,'\\u003c')+'</script></head>');
 const response=page(enrichedTemplate,title,description,canonical,`${year} ${place} ${titles[office]} Election Results${contest}`,content,area?`${number(info.total)} votes recorded · ${state.name} · ${year}`:description);
 return request.method==='HEAD'?new Response(null,response):response;
}};

