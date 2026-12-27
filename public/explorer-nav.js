import routes from './election-route-index.js?v=archive26';
const families={president:'presidential',house:'house',senate:'senate',governor:'governor'};
const paths={judiciary:'/judiciary',legislature:'/legislature',overview:'/states',compare:'/compare'};
export function explorerUrl(target,state,year){
 if(target==='judiciary' && state!=='11' && routes.states[state])return new URL('/state/judiciary/'+routes.states[state].slug,location.origin);
 if(target==='overview'&&state!=='11'&&routes.states[state]){
  const url=new URL('/state/overview/'+routes.states[state].slug,location.origin);
  if(year&&Number(year)!==2024)url.searchParams.set('year',year);
  return url;
 }
 const family=families[target];
 if(family){
  const meta=routes.offices[family],known=routes.states[state];
  const available=meta.years.filter(y=>!known||meta.states[y]?.includes(state));
  const preferred=Number(year)||2024;
  const selected=[...available].sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred)||b-a)[0]||2024;
  return new URL('/'+family+'/'+selected+(known&&available.length?'/'+known.slug:''),location.origin);
 }
 const url=new URL(paths[target],location.origin);
 if(state)url.searchParams.set('state',state);
 if(target!=='judiciary'&&target!=='compare'&&year&&year!==2024)url.searchParams.set('year',year);
 return url;
}
export function syncExplorerLink(target,state,year){
 if(target==='overview') syncExplorerLink('judiciary',state==='11'?'':state);
 for(const link of document.querySelectorAll('[data-explorer="'+target+'"]')){
  const url=explorerUrl(target,state,year);
  if(link.dataset.compareSection==='state')url.searchParams.set('section','state');
  link.href=url;
 }
}
export function filterStateOptions(picker,codes,selected){
 const available=new Set(codes);
 for(const option of picker.options){option.hidden=Boolean(option.value&&!available.has(option.value));option.disabled=option.hidden&&option.value!==selected;}
 picker.value=selected;
}
