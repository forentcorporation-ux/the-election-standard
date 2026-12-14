import {historyShard} from '../worker/election-insights.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const request=path=>worker.fetch(new Request('https://theelectionstandard.com'+path),env);
test('User example presidential county opens with real totals and canonical metadata',async()=>{
 const response=await request('/presidential/2024/wyoming/washakie-county');assert.equal(response.status,200);const html=await response.text();
 assert.match(html,/2024 Washakie County, Wyoming Presidential Election Results/);assert.match(html,/3,125/);assert.match(html,/656/);assert.match(html,/Donald Trump/);assert.match(html,/Kamala Harris/);
 assert.match(html,/<link rel="canonical" href="https:\/\/theelectionstandard.com\/presidential\/2024\/wyoming\/washakie-county">/);assert.match(html,/<base href="\/">/);
});
test('User example Senate county includes candidate names and real county votes',async()=>{
 const response=await request('/senate/2020/maine/penobscot-county');assert.equal(response.status,200);const html=await response.text();assert.match(html,/Susan Margaret Collins/);assert.match(html,/Sara I. Gideon/);assert.match(html,/51,088/);assert.match(html,/28,958/);
});
test('Existing shared URLs permanently redirect without losing map mode',async()=>{
 const response=await request('/president?state=56&area=56043&mode=volume');assert.equal(response.status,301);assert.equal(response.headers.get('location'),'https://theelectionstandard.com/presidential/2024/wyoming/washakie-county?mode=volume');
 const senate=await request('/senate.html?state=18&year=2020');assert.equal(senate.status,301);assert.match(senate.headers.get('location'),/\/senate\/2022\/indiana$/);
});
test('Nonexistent explicit election and county routes return 404',async()=>{
 for(const path of ['/senate/2020/indiana','/presidential/2024/wyoming/not-a-county','/presidential/2025/wyoming','/house/2024/wyoming/not-a-county'])assert.equal((await request(path)).status,404,path);
});
test('Governor, House, state and national routes render crawlable links',async()=>{
 for(const path of ['/governor/2022/minnesota','/house/2024/wyoming','/presidential/1928','/elections']){const response=await request(path);assert.equal(response.status,200,path);assert.match(await response.text(),/id="election-route-content"/);}
});
test('Same-party Senate candidate names remain distinct',async()=>{
 const html=await (await request('/senate/2018/california')).text();assert.match(html,/Dianne Feinstein/);assert.match(html,/Kevin/);
});
test('Every sitemap shard has unique, valid catalog routes and the production origin',async()=>{
 const summary=JSON.parse(await readFile('dist/route-build-summary.json'));assert.ok(summary.routeCount>100000);
 const index=await readFile('dist/sitemap.xml','utf8');assert.match(index,/<sitemapindex/);assert.doesNotMatch(index,/ballot-atlas/);
 const routes=JSON.parse(await readFile('dist/data/routes/presidential-2024.json'));
 const slugs=Object.values(routes.states).flatMap(s=>Object.values(s.areas).map(a=>s.slug+'/'+a.slug));assert.equal(slugs.length,new Set(slugs).size);
});
test('County H1, metadata, summary, and history are specific and not duplicated',async()=>{
 const html=await (await request('/presidential/2024/wyoming/washakie-county')).text();
 assert.match(html,/<h1>2024 Washakie County, Wyoming Presidential Election Results<\/h1>/);
 const description=html.match(/<meta name="description" content="([^"]+)"/)[1];
 assert.match(description,/Trump.*81\.4%.*Harris.*17\.1%.*3,841/);
 const summary=html.match(/<p class="county-result-summary">([^<]+)<\/p>/)[1];
 assert.match(summary,/Donald Trump won Washakie County with 81\.4%/);
 assert.match(summary,/64\.3 percentage points over Kamala Harris/);
 assert.match(summary,/Compared with 2020.*0\.4 percentage points toward Democrats/);
 const raw=JSON.parse(await readFile('dist/data/2024-56.json'));
 const margins=raw.rows.map(r=>Math.abs(r[2]-r[3])/r[4]*100).sort((a,b)=>b-a);
 const rank=margins.findIndex(m=>Math.abs(m-(3125-656)/3841*100)<1e-9)+1;
 assert.match(summary,new RegExp(`ranked ${rank} of 23 counties in Wyoming`));
 assert.equal(html.split(summary).length-1,1);
 for(const year of [2020,2016,2004,1928]){
  const catalog=JSON.parse(await readFile(`dist/data/routes/presidential-${year}.json`));
  const slug=catalog.states['56'].areas['56043'].slug;
  assert.ok(html.includes(`href="/presidential/${year}/wyoming/${slug}"`));
 }
 assert.match(html,/Washakie County presidential election history/);
 assert.doesNotMatch(html,/archived vote totals, vote shares, and an interactive results map/);
});
test('County histories only link to years with actual local coverage',async()=>{
 const history=JSON.parse(await readFile(`dist/data/routes/history/senate-23-${historyShard('23019')}.json`))['23019'];
 const html=await (await request('/senate/2020/maine/penobscot-county')).text();
 assert.match(html,/<h1>2020 Penobscot County, Maine U.S. Senate Election Results<\/h1>/);
 for(const record of history){
  const catalog=JSON.parse(await readFile(`dist/data/routes/senate-${record.year}.json`));
  assert.equal(catalog.states['23'].areas['23019'].slug,record.slug);
 }
 assert.match(html,/href="\/senate\/2018\/maine\/penobscot-county"/);
 assert.doesNotMatch(html,/href="\/senate\/2016\/maine\/penobscot-county"/);
});
test('Grouped House totals are described as party totals, not a candidate winning a seat',async()=>{
 const catalog=JSON.parse(await readFile('dist/data/routes/house-2024.json'));
 const area=Object.entries(catalog.states['06'].areas)[0];
 const html=await (await request('/house/2024/california/'+area[1].slug)).text();
 assert.match(html,/These are grouped returns, not an individual candidate contest/);
 assert.doesNotMatch(html,/total \(not itemized\) won/);
});
test('Tied and unopposed returns do not invent a winning margin or opponent',async()=>{
 const {describeResult}=await import('../worker/election-insights.js');
 const tie=describeResult({rows:[{name:'Candidate A',votes:10},{name:'Candidate B',votes:10}],total:20},'Example County','WA',2024,'senate');
 assert.match(tie.summary,/tied/);assert.doesNotMatch(tie.summary,/won/);
 const unopposed=describeResult({rows:[{name:'Candidate A',votes:20}],total:20},'Example County','WA',2024,'senate');
 assert.match(unopposed.summary,/No opposing candidate votes are itemized/);assert.doesNotMatch(unopposed.summary,/margin of|undefined|NaN/);
});
test('County suffixes are canonical across years and short paths permanently redirect',async()=>{
 for(const year of [2024,2020,2016,2004]){
  const canonical=`/presidential/${year}/kansas/greeley-county`;
  assert.equal((await request(canonical)).status,200);
  const old=await request(`/presidential/${year}/kansas/greeley?mode=volume`);
  assert.equal(old.status,301);assert.equal(old.headers.get('location'),`https://theelectionstandard.com${canonical}?mode=volume`);
 }
 const historical=await (await request('/presidential/2016/wyoming/washakie-county')).text();
 assert.match(historical,/href="\/presidential\/1928\/wyoming\/washakie-county"/);
});
test('County pages omit year controls and long methodology while state pages retain filters',async()=>{
 for(const path of ['/presidential/2024/wyoming/washakie-county','/senate/2020/maine/penobscot-county']){
  const html=await (await request(path)).text();assert.doesNotMatch(html,/id="election-year"/);assert.doesNotMatch(html,/About the results/);
  assert.match(html,/class="compact-source-note"/);assert.match(html,/href="\/methodology#/);
 }
 const state=await (await request('/presidential/2024/wyoming')).text();assert.match(state,/id="election-year"/);
 const methodology=await readFile('dist/methodology.html','utf8');assert.match(methodology,/Presidential data sources and methodology/);assert.match(methodology,/U.S. Senate data sources and methodology/);
});
test('Built navigation and search use clean URLs',async()=>{
 for(const file of ['index.html','president.html','midterms.html','news.html','methodology.html']){
  const html=await readFile('dist/'+file,'utf8');
  assert.doesNotMatch(html,/theelectionstandard\.com\/\//);
  assert.doesNotMatch(html,/href="(?:\.\/|\/)(?:president|senate|house|governor|midterms|news|states|builder|methodology)\.html/);
 }
 const links=JSON.parse(await readFile('dist/data/site-search.json'));
 assert.ok(links.some(row=>row[2]==='/presidential/2024'));
 assert.ok(links.some(row=>row[2]==='/midterms'));
});

test('Previously missing House county pages use actual county party totals',async()=>{
 const audit=JSON.parse(await readFile('dist/data/audit/content-quality.json','utf8'));
 const recovered=audit.findings.recovered_grouped_house_county;
 assert.equal(recovered.length,387);
 assert.equal(audit.finding_counts.missing_local_data??0,0);
 for(const [path,rep,dem] of [
  ['/house/2004/north-dakota/adams-county',583,697],
  ['/house/2014/south-dakota/aurora-county',794,346],
  ['/house/2018/delaware/kent-county',24556,33162]
 ]){
  const res=await request(path);
  assert.equal(res.status,200,path);
  const html=await res.text();
  for(const votes of [rep,dem])assert.match(html,new RegExp('<td>'+votes.toLocaleString('en-US')+'</td>'));
  assert.match(html,/county returns are available by party only/);
 }
});

test('Aliases resolve in one hop and the alternate Senate round has its own canonical',async()=>{
 const archive=await request('/elections/');
 assert.equal(archive.status,301);
 assert.equal(new URL(archive.headers.get('location')).pathname,'/elections');
 const duplicate=await request('/senate.html?year=2022&state=13&race=0r&mode=volume');
 assert.equal(duplicate.status,301);
 assert.equal(duplicate.headers.get('location'),'https://theelectionstandard.com/senate/2022/georgia?mode=volume');
 const firstRound=await request('/senate/2022/georgia?race=0&mode=volume');
 const html=await firstRound.text();
 assert.equal(firstRound.status,200);
 assert.match(html,/<link rel="canonical" href="https:\/\/theelectionstandard.com\/senate\/2022\/georgia\?race=0">/);
 assert.match(html,/reported tally for this round/);
 assert.match(html,/<h1>[^<]+First round<\/h1>/);
 const crumbs=JSON.parse(html.match(/<script id="route-breadcrumb-data" type="application\/ld\+json">([^<]+)<\/script>/)[1]);
 assert.equal(crumbs.itemListElement.at(-1).item,'https://theelectionstandard.com/senate/2022/georgia?race=0');
 const city=await request('/presidential/2004/virginia/fairfax');
 assert.equal(city.status,200);
 assert.match(await city.text(),/<link rel="canonical" href="https:\/\/theelectionstandard.com\/presidential\/2004\/virginia\/fairfax">/);
 const county=await request('/president.html?year=2004&state=51&area=51059');
 assert.equal(county.headers.get('location'),'https://theelectionstandard.com/presidential/2004/virginia/fairfax-county');
 const unavailable=await (await request('/senate/1966/arkansas')).text();
 assert.match(unavailable,/McClellan[^<]+Usable vote totals and vote shares are unavailable/);
});

test('Result summaries preserve data and distinguish popular votes from winning office',async()=>{
 const html=await (await request('/presidential/2000')).text();
 assert.match(html,/Al Gore led the national popular vote/);
 assert.doesNotMatch(html,/Al Gore won United States/);
 const county=await (await request('/presidential/2024/wyoming/washakie-county')).text();
 assert.match(county,/points more (?:Democratic|Republican) than Wyoming statewide/);
});

test('Reported Georgia URLs serve canonical results without JavaScript',async()=>{
 const canonical='/presidential/2008/georgia/effingham-county';
 const alias=await request('/presidential/2008/georgia/effingham');
 assert.equal(alias.status,301);
 assert.equal(alias.headers.get('location'),'https://theelectionstandard.com'+canonical);
 for(const path of [canonical,'/house/2016/georgia/jackson-county']){
  const response=await request(path);
  assert.equal(response.status,200,path);
  assert.match(response.headers.get('content-type'),/^text\/html\b/);
  const html=await response.text();
  assert.ok(html.includes('<link rel="canonical" href="https://theelectionstandard.com'+path+'">'));
  assert.match(html,/<caption>Archived vote totals<\/caption>[\s\S]*?<tbody><tr>/);
  assert.match(html,/<h3>Related election research<\/h3>/);
  const json=html.match(/<script id="route-breadcrumb-data" type="application\/ld\+json">([^<]+)<\/script>/)[1];
  const data=JSON.parse(json);
  assert.equal(data['@context'],'https://schema.org');
  assert.equal(data['@type'],'BreadcrumbList');
  assert.equal(data.itemListElement.at(-1).item,'https://theelectionstandard.com'+path);
  data.itemListElement.forEach((item,index)=>{
   assert.equal(item['@type'],'ListItem');
   assert.equal(item.position,index+1);
   assert.ok(item.name&&item.item.startsWith('https://theelectionstandard.com/'));
  });
 }
});

test('Unsupported explicit elections and unrecognized local identifiers return 404 directly',async()=>{
 for(const path of [
  '/presidential/2023','/presidential/2024/absent-state',
  '/house/2016/georgia/absent-county','/senate/2018/georgia',
  '/senate.html?state=13&year=unavailable',
  '/presidential/2008/georgia?area=toString',
  '/house/2016/georgia/jackson-county?race=not-a-contest'
 ]){
  const response=await request(path);
  assert.equal(response.status,404,path);
  assert.equal(response.headers.get('location'),null,path);
 }
});

test('A missing optional county history shard still serves current results',async()=>{
 const localEnv={ASSETS:{fetch:r=>new URL(r.url).pathname.startsWith('/data/routes/history/')
  ? Promise.resolve(new Response('Not found',{status:404})) : env.ASSETS.fetch(r)}};
 const response=await worker.fetch(new Request('https://theelectionstandard.com/presidential/2008/georgia/effingham-county'),localEnv);
 assert.equal(response.status,200);
 assert.match(await response.text(),/<caption>Archived vote totals<\/caption>/);
});

test('Archive landing page skip link points to main content',async()=>{
 const html=await (await request('/elections')).text();
 assert.match(html,/href="\/elections#main-content"/);
 assert.match(html,/<main[^>]*id="main-content"/);
});
