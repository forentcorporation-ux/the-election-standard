import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import worker from '../worker/index.js';
import {env} from './preview.mjs';

const read=path=>readFile('dist/'+path,'utf8');
function checkNav(html,path){
 const nav=html.match(/<nav class="group-nav[^>]*>([\s\S]*?)<\/nav>/)?.[1]||'';
 assert.match(nav,/<a href="\/insights\/"[^>]*>Election Insights<\/a>/,path);
 assert.doesNotMatch(nav,/href="\/judiciary"/,path);
 if(/^(states|governor|legislature|judiciary)\.html$|^state\/judiciary\//.test(path)){
  const tabs=html.match(/<nav class="view-nav wrap state-tabs"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||'';
  assert.match(tabs,/<a href="\/judiciary"[^>]*>Judiciary<\/a>/,path);
 }
}
test('Shared navigation is present in all generated HTML except the legacy profile redirect',async()=>{
 for(const file of await readdir('dist',{recursive:true})){
  if(file.endsWith('.html')&&file!=='profiles.html')checkNav(await read(file),file);
 }
 const home=await read('index.html');
 assert.equal(home.split('id="research-home-heading"').length,2);
 assert.match(home,/<section class="home-section research-home"[^]*?href="\/insights\/[^/]+\/"/);
});
test('Study links, canonical URLs, sitemap entries and evidence survive without scripts',async()=>{
 const hub=await read('insights/index.html'),map=await read('sitemaps/pages.xml');
 assert.ok((await read('sitemap.xml')).includes('/sitemaps/pages.xml'));
 const dirs=(await readdir('dist/insights',{withFileTypes:true})).filter(d=>d.isDirectory());
 assert.ok(dirs.length>=8);
 for(const dir of ['',...dirs.map(d=>d.name+'/')]){
  const path='/insights/'+dir,html=await read(path.slice(1)+'index.html');
  const url=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  assert.equal(new URL(url).pathname,path);
  assert.equal(map.split('<loc>'+url+'</loc>').length,2,path);
  if(!dir)continue;
  assert.ok(hub.includes('href="'+path+'"'));
  assert.match(html,/<p id="research-finding">[^<]+qualifying records/);
  assert.match(html,/<tbody id="research-rows"><tr><th scope="row"><a href="\//);
 }
});
test('National, state and local result HTML links directly to existing studies',async()=>{
 for(const path of ['/presidential/2024','/presidential/2024/wyoming','/presidential/2024/wyoming/washakie-county','/senate/2020/maine/penobscot-county','/governor/2020','/house/2022']){
  const response=await worker.fetch(new Request('https://theelectionstandard.com'+path),env);
  assert.equal(response.status,200,path);
  const html=await response.text();
  checkNav(html,path);
  const section=html.split('<h3>Related election research</h3>')[1]?.split('</ul>')[0]||'';
  const links=[...section.matchAll(/href="(\/insights\/[^/]+\/)"/g)];
  assert.equal(links.length,2,path);
  for(const [,href] of links)await read(href.slice(1)+'index.html');
 }
});

test('Eight study cards render distinct archive-backed graphics in HTML',async()=>{
 const hub=await read('insights/index.html');
 assert.match(hub,/Beyond the <em>ballot\.<\/em>/);
 const grid=hub.split('id="research-studies"')[1];
 const types=[...grid.matchAll(/class="insight-graphic insight-([a-z]+)"/g)].map(match=>match[1]);
 assert.deepEqual(types,['competition','shift','swing','streak','timeline','contests','comparison','realignment']);
 assert.match(grid,/average margins in the same elections/);
 assert.match(grid,/finished within five points in 5 of 6 presidential elections/);
 assert.match(grid,/312 votes/);
 assert.match(grid,/under 0\.01 points/);
 const home=await read('index.html');
 assert.equal((home.match(/data-insight-graphic/g)||[]).length,3);
 assert.match(hub,/\/research-motion\.js/);
 assert.match(home,/\/research-motion\.js/);
});
