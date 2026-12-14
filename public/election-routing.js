// Shared route resolution for map clicks, direct links, and office switching.
const aliases={president:'presidential',presidential:'presidential',senate:'senate',house:'house',governor:'governor'};
const catalogs=new Map();
let revision=0;
export const electionOffice=url=>{
 const key=url.pathname.split('/').filter(Boolean)[0]?.replace(/\.html$/,'');
 const office=aliases[key];return office==='presidential'?'president':office;
};
const family=office=>aliases[office];
export function routeCatalog(office,year){
 const key=family(office)+'-'+year;
 if(!catalogs.has(key))catalogs.set(key,fetch('/data/routes/'+key+'.json').then(r=>{if(!r.ok)throw Error('Election route unavailable');return r.json();}).catch(e=>{catalogs.delete(key);throw e;}));
 return catalogs.get(key);
}
export async function decodeElectionUrl(input){
 const url=new URL(input),parts=url.pathname.split('/').filter(Boolean);
 const office=electionOffice(url);if(!office)return url;
 if(parts.length>=2&&/^\d{4}$/.test(parts[1])){
  const catalog=await routeCatalog(office,parts[1]);
  url.searchParams.set('year',parts[1]);
  url.searchParams.delete('state');url.searchParams.delete('area');
  const entry=Object.entries(catalog.states).find(([,s])=>s.slug===parts[2]);
  if(parts[2]&&!entry)throw Error('State unavailable');
  if(entry){url.searchParams.set('state',entry[0]);
   const requested=url.searchParams.get('area')||new URL(input).searchParams.get('area');
   if(parts[3]||requested){const area=parts[3]?(Object.entries(entry[1].areas).find(([,a])=>a.slug===parts[3])||Object.entries(entry[1].areas).find(([,a])=>a.aliases?.includes(parts[3]))):Object.entries(entry[1].areas).find(([id])=>id===requested);if(!area)throw Error('Reporting area unavailable');url.searchParams.set('area',area[0]);if(office==='house')url.searchParams.set('view','counties');}
  }
 }
 return url;
}
export async function readableElectionUrl(office,input){
 const url=new URL(input),year=url.searchParams.get('year')||'2024',code=url.searchParams.get('state'),area=url.searchParams.get('area');
 const catalog=await routeCatalog(office,year);let path='/'+family(office)+'/'+year;
 const state=catalog.states[code];
 if(code&&!state)return null;
 if(state){path+='/'+state.slug;if(area){if(!state.areas[area])return null;path+='/'+state.areas[area].slug;}}
 url.pathname=path;for(const k of ['year','state','area'])url.searchParams.delete(k);
 if(office==='house'&&area)url.searchParams.delete('view');
 return url;
}

export function getYearPicker(root,years=[]){
 const owner=root.matches?.('main')?root:root.querySelector('main');
 let picker=root.querySelector('#election-year'),wrapper=picker?.closest('.control');
 if(!picker){
  wrapper=document.createElement('div');wrapper.className='control';
  const label=document.createElement('label');label.className='eyebrow';label.htmlFor='election-year';label.textContent='Year';
  picker=document.createElement('select');picker.id='election-year';wrapper.append(label,picker);
 }
 if(!picker.options.length&&years.length)picker.replaceChildren(...[...years].sort((a,b)=>b-a).map(y=>new Option(y,y)));
 owner._electionYearControl={picker,wrapper,host:owner.querySelector('.explorer-controls')};
 return picker;
}

export async function syncElectionUrl(office,input){
 const token=++revision;
 try{
  const url=await readableElectionUrl(office,input);if(!url||token!==revision)return;
  history.replaceState(null,'',url);
  const active=document.querySelector('main:not(.federal-staging)');
  const control=active?._electionYearControl;
  if(control){
   if(url.pathname.split('/').filter(Boolean).length===4)control.wrapper.remove();
   else if(!active.contains(control.wrapper))control.host?.prepend(control.wrapper);
  }
  for(const anchor of document.querySelectorAll('a[href$="#sources"],a[href$="#main-content"]'))anchor.href=url.pathname+url.search+new URL(anchor.href).hash;
  const response=await fetch(url,{headers:{'X-Election-Fragment':'1'}});
  if(!response.ok||token!==revision)return;
  if(response.redirected)history.replaceState(null,'',response.url);
  const doc=new DOMParser().parseFromString(await response.text(),'text/html');
  if(token!==revision)return;
  document.title=doc.title;
  for(const selector of ['meta[name="description"]','link[rel="canonical"]','meta[property="og:title"]','meta[property="og:description"]','meta[property="og:url"]','#route-breadcrumb-data']){
   const source=doc.querySelector(selector),target=document.querySelector(selector);if(source&&target)target.replaceWith(source.cloneNode(true));
  }
  const heading=doc.querySelector('.explorer-title');const current=document.querySelector('main:not(.federal-staging) .explorer-title');
  if(heading&&current){
   const map=document.querySelector('main:not(.federal-staging) #map-frame');
   const before=map?.getBoundingClientRect();
   current.replaceWith(heading.cloneNode(true));
   if(before&&before.top<innerHeight&&before.bottom>0){
    const shift=map.getBoundingClientRect().top-before.top;
    if(shift)window.scrollBy({top:shift,behavior:'instant'});
   }
  }
  const summary=doc.querySelector('#election-route-content');const previous=document.querySelector('#election-route-content');
  if(summary){if(previous)previous.replaceWith(summary);else document.querySelector('main:not(.federal-staging)')?.append(summary);}
 }catch(error){console.warn('Readable election URL could not be updated',error);}
}
