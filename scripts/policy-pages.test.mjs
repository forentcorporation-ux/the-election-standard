import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../worker/index.js';
import {env} from './preview.mjs';
const read=name=>readFile('dist/'+name,'utf8');
test('Policy pages are public and discoverable in the sitemap and site search',async()=>{
 const sitemap=await read('sitemaps/pages.xml');
 const search=JSON.parse(await read('data/site-search.json'));
 for(const path of ['/about','/contact','/privacy','/terms','/methodology','/corrections']){
  const response=await env.ASSETS.fetch(new Request('https://theelectionstandard.com'+path));
  assert.equal(response.status,200,path);
  assert.ok(sitemap.includes('https://theelectionstandard.com'+path+'<'),path);
  assert.ok(search.some(row=>row[2]===path),path);
 }
});
test('Deep election routes retain root-relative policy links',async()=>{
 const response=await worker.fetch(new Request('https://theelectionstandard.com/senate/2022/illinois'),env);
 const html=await response.text();assert.equal(response.status,200);
 for(const path of ['/about','/contact','/privacy','/terms','/methodology','/corrections']){
  assert.ok(html.includes(`href="${path}"`),path);
 }
 assert.doesNotMatch(html,/href="(?:\.\/)?(?:contact|terms|corrections)\.html/);
});
test('Contact describes an email draft and privacy discloses Google choices without claiming a consent banner exists',async()=>{
 const contact=await read('contact.html'),privacy=await read('privacy.html');
 assert.match(contact,/mailto:forentcorporation@gmail\.com/);
 assert.match(contact,/Opening a draft does not send it/);
 assert.match(privacy,/web beacons \(tracking pixels\)/);
 assert.match(privacy,/https:\/\/adssettings\.google\.com\//);
 assert.match(privacy,/does not currently include Google AdSense advertising scripts/);
 assert.match(privacy,/no on-site advertising preference panel/);
});
