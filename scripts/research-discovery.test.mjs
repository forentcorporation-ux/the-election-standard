import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import worker from '../worker/index.js';
import {env} from './preview.mjs';

const read=path=>readFile('dist/'+path,'utf8');
function checkNav(html,path){
 const nav=html.match(/<nav class="group-nav[^>]*>([\s\S]*?)<details/)?.[1]||'';
 for(const [href,label] of [['/judiciary','Judiciary'],['/insights/','Election Insights']]){
  assert.equal(nav.split('href="'+href+'"').length,2,path+' '+label);
  assert.ok(nav.includes('>'+label+'</a>'),path);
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
