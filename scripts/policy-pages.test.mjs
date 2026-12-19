import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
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
test('Contact describes an email draft and privacy discloses Google choices and separates analytics from advertising consent',async()=>{
 const contact=await read('contact.html'),privacy=await read('privacy.html');
 assert.match(contact,/mailto:forentcorporation@gmail\.com/);
 assert.match(contact,/Opening a draft does not send it/);
 assert.match(privacy,/web beacons \(tracking pixels\)/);
 assert.match(privacy,/https:\/\/adssettings\.google\.com\//);
 assert.match(privacy,/may use Google AdSense for advertising/);
 assert.match(privacy,/do not replace any advertising consent or opt-out controls/);
});
test('About identifies the founder and both community pages expose the Contact Us sub-tab',async()=>{
 const about=await read('about.html');
 assert.match(about,/Austin Arthur/);
 assert.match(about,/started The Election Standard in 2026/);
 assert.match(about,/class="founder-portrait" src="\/images\/austin-arthur.webp"/);
 for(const page of ['about.html','contact.html']){
  const html=await read(page);
  assert.match(html,/class="community-tabs"/);
  assert.match(html,/<a href="\/contact"(?: aria-current="page")?>Contact Us<\/a>/);
 }
});
test('Suggestions prepare safely encoded email to the existing inbox and correction links preserve context',async()=>{
 async function contact(search=''){
  const handlers={},nodes={};
  const fields=Object.fromEntries(['type','name','office','year','area','page','message','source'].map(name=>[name,{value:name==='type'?'suggestion':'',maxLength:5000,addEventListener(){}}]));
  const form={elements:{...fields,namedItem:name=>fields[name]},reportValidity:()=>true,addEventListener:(name,fn)=>handlers[name]=fn};
  const location={search,href:''};
  vm.runInNewContext(await read('contact.js'),{
   document:{querySelector:selector=>selector==='#contact-form'?form:(nodes[selector]??={textContent:'',open:false,addEventListener(){}})},
   location,URLSearchParams,
  });
  return {fields,location,handlers,nodes};
 }
 const suggestion=await contact();
 suggestion.fields.name.value='Pat & Lee';
 suggestion.fields.message.value='Could we compare 2008 & 2012? #Maps\nThank you!';
 suggestion.handlers.submit({preventDefault(){}});
 const draft=new URL(suggestion.location.href);
 assert.equal(draft.protocol,'mailto:');
 assert.equal(draft.pathname,'forentcorporation@gmail.com');
 assert.equal(draft.searchParams.get('subject'),'The Election Standard: Suggestion or feature idea');
 assert.ok(draft.searchParams.get('body').includes('Pat & Lee'));
 assert.ok(draft.searchParams.get('body').includes('2008 & 2012? #Maps\nThank you!'));
 assert.match(suggestion.nodes['#report-status'].textContent,/has not sent your message/);
 const correction=await contact('?type=data&office=Senate&year=2022&area=Illinois&page=https%3A%2F%2Ftheelectionstandard.com%2Fsenate%2F2022%2Fillinois');
 correction.fields.message.value='Please check this result.';
 correction.handlers.submit({preventDefault(){}});
 assert.equal(correction.nodes['#report-details'].open,true);
 const body=new URL(correction.location.href).searchParams.get('body');
 assert.ok(body.includes('Election year: 2022'));
 assert.ok(body.includes('https://theelectionstandard.com/senate/2022/illinois'));
});
