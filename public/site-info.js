function contextPlace(url){
  const code=url.searchParams.get('state');
  if(!code)return '';
  const crumb=document.querySelector('#crumb')?.textContent.replace(/\s+/g,' ').trim();
  if(crumb&&!crumb.includes('United States'))return crumb;
  const picker=document.querySelector('#state,#midterm-state,#state-picker');
  const label=picker?.selectedOptions?.[0]?.textContent.trim();
  return [label&&picker.value?label:code,url.searchParams.get('area')].filter(Boolean).join(' · ');
}
for(const link of document.querySelectorAll('[data-report-issue]')){
  function update(){
    const now=new URL(location.href),url=new URL('/contact',location.href);
    if(['/contact','/contact.html'].includes(now.pathname))now.search='';
    url.searchParams.set('type','data');url.searchParams.set('page',now.href);
    url.searchParams.set('office',document.title.replace(/\s*[·|].*$/,''));
    if(now.searchParams.has('year'))url.searchParams.set('year',now.searchParams.get('year'));
    const place=contextPlace(now);if(place)url.searchParams.set('area',place);
    link.href=url;
  }
  update();link.addEventListener('click',update);
}


/* Adsterra pilot: keep disabled until vendor approves sandboxed delivery and browser tests pass. */
const ADSTERRA_ENABLED = false;
const adsterraUnits = [
 {width:728,height:90,key:'7283b28ec1768782308aa2b2cccf8349'},
 {width:320,height:50,key:'45c76aa61b6ac184a030a3ead08e7baa'},
 {width:300,height:250,key:'7ad9942e8ac03a51ed03c6757dbe65b3'}
];
if(ADSTERRA_ENABLED && document.body.classList.contains('editorial-page') && !navigator.globalPrivacyControl){
 const main=document.querySelector('main');
 const footer=document.querySelector('.site-footer');
 if(main && footer){
  const controls=document.createElement('div');
  controls.style.cssText='padding:12px;text-align:center;display:flex;flex-wrap:wrap;gap:12px;justify-content:center;align-items:center';
  const label=document.createElement('span');label.textContent='Optional Adsterra advertising';
  const accept=document.createElement('button');accept.type='button';accept.textContent='Allow ads';
  const reject=document.createElement('button');reject.type='button';reject.textContent='Decline ads';
  const privacy=document.createElement('a');privacy.href='/privacy.html#advertising';privacy.textContent='Privacy';
  controls.append(label,accept,reject,privacy);footer.prepend(controls);
  const slots=[];
  function clear(){for(const slot of slots.splice(0))slot.remove();}
  function show(){
   clear();
   const width=main.clientWidth;
   const unit=adsterraUnits.find(u=>u.width<=width);
   if(!unit)return;
   function place(u,anchor){
    const slot=document.createElement('aside');slot.setAttribute('aria-label','Advertisement');
    slot.style.cssText='display:grid;justify-items:center;gap:4px;margin:20px auto;max-width:100%;overflow:hidden';
    const title=document.createElement('small');title.textContent='Advertisement';
    const frame=document.createElement('iframe');frame.title='Advertisement';frame.width=u.width;frame.height=u.height;frame.loading='lazy';frame.style.cssText='border:0;display:block';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.srcdoc='<!doctype html><html><body style="margin:0;overflow:hidden"><script>atOptions='+JSON.stringify({key:u.key,format:'iframe',height:u.height,width:u.width,params:{}})+';</'+'script><script data-cfasync="false" src="https://bauval.org/22/'+u.key+'"></'+'script></body></html>';
    slot.append(title,frame);anchor.after(slot);slots.push(slot);
   }
   const first=main.firstElementChild;if(first)place(unit,first);
   const sections=main.querySelectorAll('.home-section');
   if(unit.width!==300 && sections.length && width>=300)place(adsterraUnits[2],sections[0]);
  }
  function choice(value){try{localStorage.setItem('tes-adsterra-consent',value);}catch{} if(value==='yes')show();else clear();}
  accept.addEventListener('click',()=>choice('yes'));reject.addEventListener('click',()=>choice('no'));
  try{if(localStorage.getItem('tes-adsterra-consent')==='yes')show();}catch{}
 }
}
