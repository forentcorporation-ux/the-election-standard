// Progressive enhancement: all votes are visible without JavaScript.
for(const filters of document.querySelectorAll('.candidate-vote-filter')){
 const panel=filters.closest('section');
 const topic=filters.querySelector('[data-vote-topic]'),search=filters.querySelector('[data-vote-search]'),status=filters.querySelector('[data-vote-status]');
 const cards=[...panel.querySelectorAll('.candidate-vote')];
 if(!topic||!search||!status)continue;
 const update=()=>{let count=0;for(const card of cards){const show=(!topic.value||card.dataset.topic===topic.value)&&card.textContent.toLowerCase().includes(search.value.trim().toLowerCase());card.hidden=!show;if(show)count++}for(const group of document.querySelectorAll('[data-directory-group]'))group.hidden=!group.querySelector('[data-directory-member]:not([hidden])');status.textContent=count+' of '+cards.length+' selected votes';};
 topic.addEventListener('change',update);search.addEventListener('input',update);filters.hidden=false;update();
}


// Reveal each section once as it enters the viewport. Content stays visible
// without JavaScript, and deep links / keyboard focus never wait on animation.
if ('IntersectionObserver' in window && window.matchMedia && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
 const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
   if (!entry.isIntersecting) continue;
   const section = entry.target;
   if (!section.matches(':focus-within') && location.hash !== '#' + section.id) {
    section.classList.add('candidate-reveal');
   }
   observer.unobserve(section);
  }
 }, {rootMargin:'0px 0px -6% 0px',threshold:0});
 for (const section of document.querySelectorAll('.candidate-page .candidate-panel')) observer.observe(section);
}

// Each enhancement is scoped to its own panel; static tables remain readable.
for(const picker of document.querySelectorAll('[data-cycle-picker]')){
 const select=picker.querySelector('select'), panel=picker.closest('section');
 const update=()=>{for(const el of panel.querySelectorAll('[data-cycle-row],[data-cycle-chart]'))el.hidden=select.value!=='all'&&select.value!==(el.dataset.cycleRow||el.dataset.cycleChart)};
 picker.hidden=false;select.addEventListener('change',update);update();
}
for(const filters of document.querySelectorAll('[data-directory-filters]')){
 const keys=['state','party','chamber','corporate','stocks'], controls=keys.map(k=>filters.querySelector('[data-directory-'+k+']'));
 const search=filters.querySelector('[data-directory-search]'),status=filters.querySelector('[data-directory-status]'), cards=[...document.querySelectorAll('[data-directory-member]')];
 const update=()=>{let count=0;for(const card of cards){const visible=search.value.trim().toLowerCase().split(/\s+/).every(word=>card.dataset.name.includes(word))&&keys.every((k,i)=>!controls[i].value||card.dataset[k]===controls[i].value);card.hidden=!visible;if(visible)count++}for(const group of document.querySelectorAll('[data-directory-group]'))group.hidden=!group.querySelector('[data-directory-member]:not([hidden])');status.textContent=count+' of '+cards.length+' covered members';};
 filters.hidden=false;search.addEventListener('input',update);controls.forEach(c=>c.addEventListener('change',update));update();
}
for(const map of document.querySelectorAll('.research-map')){
 const status=map.querySelector('[data-map-status]');
 for(const state of map.querySelectorAll('[data-donor-state]')){
  const select=()=>{for(const s of map.querySelectorAll('[data-donor-state]'))s.removeAttribute('aria-pressed');state.setAttribute('aria-pressed','true');status.textContent=state.dataset.donorLabel+': '+state.dataset.donorAmount;};
  state.addEventListener('click',select);state.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}});
 }
}
const researchElement=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
for(const panel of document.querySelectorAll('[data-full-vote-list]')){
 const search=panel.querySelector('[data-full-search]'),topic=panel.querySelector('[data-full-topic]'),choice=panel.querySelector('[data-full-choice]'),status=panel.querySelector('[data-full-status]'),out=panel.querySelector('[data-full-results]'),more=panel.querySelector('[data-full-more]');
 let rows=[],limit=25;
 const update=()=>{
  const q=search.value.trim().toLowerCase();const matching=rows.filter(r=>(!topic.value||r.topic===topic.value)&&(!choice.value||r.vote===choice.value)&&[r.title,r.measure,r.question,r.date].join(' ').toLowerCase().includes(q));
  out.replaceChildren();for(const r of matching.slice(0,limit)){
   const card=researchElement('article',null,'research-vote');const top=researchElement('div',null,'research-vote-head');top.append(researchElement('small',r.date+' · '+r.topic),researchElement('strong',r.vote,'research-vote-choice'));card.append(top,researchElement('h4',r.title||r.question),researchElement('p',r.measure+' · '+r.outcome));const a=researchElement('a','Official roll call');a.href=r.url;card.append(a);out.append(card);
  }
  status.textContent=rows.length?'Showing '+Math.min(limit,matching.length)+' of '+matching.length+' matching archived votes ('+rows.length+' available).':'No roll-call archive entries available yet. Use the official archive below.';
  more.hidden=matching.length<=limit;
 };
 const load=async()=>{try{const response=await fetch(panel.dataset.src);if(!response.ok)throw Error('Unavailable');rows=await response.json();for(const t of [...new Set(rows.map(r=>r.topic))].sort()){const o=researchElement('option',t);o.value=t;topic.append(o)}update()}catch{status.textContent='Unable to load the archived votes. Use the official roll-call archive below.'}};
 for(const control of [search,topic,choice])control.addEventListener(control===search?'input':'change',()=>{limit=25;update()});
 more.addEventListener('click',()=>{limit+=25;update()});
 if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();load()}},{rootMargin:'250px'});observer.observe(panel)}else load();
}
for(const panel of document.querySelectorAll('[data-compare]')){
 const first=panel.querySelector('[data-compare-first]'),second=panel.querySelector('[data-compare-second]'),out=panel.querySelector('[data-compare-results]'),status=panel.querySelector('[data-compare-status]');
 const run=async()=>{try{
  const response=await fetch('/data/candidate-research/compare.json');if(!response.ok)throw Error('Unavailable');const rows=await response.json();const requested=new URLSearchParams(location.search).get('first');if(rows.some(r=>r.slug===requested))first.value=requested;second.value=rows.find(r=>r.slug!==first.value)?.slug||first.value;
  const update=()=>{const members=[first.value,second.value].map(slug=>rows.find(r=>r.slug===slug));if(members.some(r=>!r))return;out.replaceChildren();const grid=researchElement('div',null,'research-compare-grid');
   const fields=[['Campaign receipts (period)','receipts','period'],['Campaign spending','spending'],['Cash on hand','cash'],['Corporate PAC money retained (2025–26)','corporate'],['Individual stocks disclosed','stocks','stockYear'],['Party majority alignment','alignment'],['Not voting','missed'],['Chamber roll-call coverage','coverage'],['Sponsored bills & resolutions (119th)','legislation']];
   for(const r of members){const card=researchElement('article',null,'research-compare-card');const img=researchElement('img');if(r.portrait)img.src=r.portrait;else img.hidden=true;img.alt='Official portrait of '+r.name;img.width=88;img.height=107;img.loading='lazy';const a=researchElement('a',r.name);a.href='/candidates/'+r.slug;const h=researchElement('h3');h.append(a);card.append(img,h,researchElement('p',r.party+' · '+r.seat));const dl=researchElement('dl');for(const [label,key,sub] of fields){dl.append(researchElement('dt',label),researchElement('dd',r[key]+(sub?' · '+r[sub]:'')))}card.append(dl);grid.append(card)}out.append(grid);status.textContent=first.value===second.value?'Choose two different members to compare.':'Comparing reported snapshots, not performance grades.';};
  first.addEventListener('change',update);second.addEventListener('change',update);update();
 }catch{status.textContent='Comparison data could not load. Browse individual profiles instead.'}};run();
}
