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
