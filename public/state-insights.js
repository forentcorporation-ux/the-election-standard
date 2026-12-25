import {watchInsights} from './insight-ui.js';
import {historyShard,countyInsight,renderCountyInsights} from './local-insight-math.js';
// Reuse build-time HTML when map filters change; the initial route is server-rendered.
export function mountStateInsights(root,{signal,onCounty}={}){
 const section=root.querySelector('#state-election-insights');
 if(!section)return {update(){}};
 watchInsights(section,signal);
 let revision=0,lastKey=section.dataset.insightKey||'',activeKey=lastKey;
 const cache=new Map();
 section.addEventListener('click',event=>{
  const anchor=event.target.closest('a[data-insight-county]');
  if(!anchor||!onCounty||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();onCounty(anchor.dataset.insightCounty);
  root.querySelector('#map-frame')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
 },{signal});
 signal?.addEventListener('abort',()=>{revision++;},{once:true});
 return {async update(office,year,state,raceId='',area=''){
  const key=`${office}-${year}-${state}:${raceId||''}${area?':'+area:''}`;
  if(!state){revision++;activeKey='';lastKey='';section.hidden=true;section.innerHTML='';return;}
  if(activeKey===key||signal?.aborted)return;
  activeKey=key;
  if(lastKey===key){section.hidden=!section.innerHTML;return;}
  const token=++revision;
  section.hidden=true;section.innerHTML='';lastKey=''; // Never show stale metrics under a new state/year.
  try{
   const file=area?`/data/routes/history/${office}-${state}-${historyShard(area)}.json`:`/data/state-insights/${office}-${year}-${state}.json`;
   if(!cache.has(file))cache.set(file,fetch(file,{signal}).then(r=>{if(!r.ok)throw Error('Insights unavailable');return r.json();}).catch(error=>{cache.delete(file);throw error;}));
   const payload=await cache.get(file);
   if(token!==revision||signal?.aborted)return;
   const html=area?renderCountyInsights(countyInsight(payload[area],year,raceId)):raceId&&raceId!==payload.defaultRaceId?(Object.hasOwn(payload.races,raceId)?payload.races[raceId]:''):payload.default;
   section.innerHTML=html||'';section.hidden=!html;section.dataset.insightKey=key;lastKey=key;
  }catch{
   if(token!==revision)return;
   section.innerHTML='';section.hidden=true;activeKey='';
  }
 }};
}
