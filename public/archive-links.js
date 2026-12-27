(async()=>{
  const params=new URLSearchParams(location.search);
  const district=params.get('district')||location.hash.match(/^#race-([A-Z]{2}-\d\d)$/)?.[1];
  if(!district&&!params.has('office')&&!params.has('state'))return;
  const {states,offices,available,districts}=await (await fetch('/data/archive-links.json')).json();
  const state=states[params.get('state')];
  const office=Object.hasOwn(offices,params.get('office'))?offices[params.get('office')]:'house';
  const path=Object.hasOwn(districts,district)?districts[district]:'/'+office+'/2026'+(available[office].includes(state)?'/'+state:'');
  const url=new URL(path,location.origin);
  if(params.get('layout')==='equal'&&path.startsWith('/house/'))url.searchParams.set('layout','equal');
  location.replace(url);
})().catch(()=>{}); // Keep the state directory usable if the optional lookup fails.
