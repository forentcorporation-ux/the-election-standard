import {watchInsights} from './insight-ui.js';
// The initial national analysis is server-rendered; filters reuse static build output.
export function mountNationalAnalysis(root,{signal,onSelect}={}){
 const section=root.querySelector('#national-election-analysis');
 if(!section)return {update(){}};
 watchInsights(section,signal);
 let revision=0,active=section.dataset.analysisKey||'';
 const cache=new Map();
 section.addEventListener('click',event=>{
  const link=event.target.closest('a[data-national-state]');
  if(!link||!onSelect||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();onSelect(link.dataset.nationalState,link.dataset.nationalRace||'');
  root.querySelector('#map-frame')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
 },{signal});
 signal?.addEventListener('abort',()=>{revision++;},{once:true});
 return {async update(office,year,state){
  if(signal?.aborted)return;
  if(state){revision++;active='';section.innerHTML='';section.hidden=true;return;}
  const key=`${office}-${year}`;
  if(active===key)return;
  active=key;const token=++revision;section.hidden=true;
  try{
   if(!cache.has(key))cache.set(key,fetch(`/data/national-analysis/${key}.json`,{signal}).then(r=>{if(!r.ok)throw Error('Analysis unavailable');return r.json();}).catch(e=>{cache.delete(key);throw e;}));
   const payload=await cache.get(key);
   if(token!==revision||signal?.aborted)return;
   section.innerHTML=payload.html||'';section.hidden=!payload.html;section.dataset.analysisKey=key;
  }catch{
   if(token!==revision)return;
   section.innerHTML='';section.hidden=true;active='';
  }
 }};
}
