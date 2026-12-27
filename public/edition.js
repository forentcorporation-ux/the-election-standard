const args=new URLSearchParams(location.search);
if(['year','state','area'].some(k=>args.has(k)))location.replace('/president.html'+location.search+location.hash);
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const {places,dc,years}=JSON.parse($('#ed-data').textContent);
const states=[...places,dc].filter(Boolean);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const motion=$('#ed-motion'),hero=$('.ed-hero'),slides=all('.ed-slide'),buttons=all('[data-slide]');
let index=0,timer,paused=reduced.matches,over=false,inView=true;
const interval=5000;
hero.style.setProperty('--duration',interval+'ms');
let kyTimer,frame;
const tally=$('[data-tally]');
const finalVotes=Number(tally.dataset.tally);
function countVotes(){
 cancelAnimationFrame(frame);
 tally.textContent=finalVotes.toLocaleString('en-US');
 if(reduced.matches||!slides[index].contains(tally))return;
 const start=performance.now();
 function step(t){
  const elapsed=Math.min(1,Math.max(0,(t-start)/940));
  tally.textContent=Math.round(finalVotes*(1-(1-elapsed)**3)).toLocaleString('en-US');
  if(elapsed<1)frame=requestAnimationFrame(step);
 }
 step(start);
}
// Sweep the national map west to east and fan in each county and stock tile.
for(const el of all('.ed-art>svg>g>use,.ed-ky path,.ed-heat a')){
 const i=el.parentElement.children;
 const position=Array.prototype.indexOf.call(i,el);
 const delay=el.matches('use')?Math.max(0,el.getBBox().x*.52):el.matches('path')?(position%17)*23:position*48;
 el.style.setProperty('--delay',Math.round(delay)+'ms');
}
function showKY(value){
 all('.ed-ky path').forEach(path=>path.setAttribute('fill',path.dataset[value]));
 all('[data-ky]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.ky===value)));
}
for(const btn of all('[data-ky]'))btn.onclick=()=>{paused=true;play();showKY(btn.dataset.ky)};
const seats=$('.ed-power');
all('.ed-power circle').forEach((dot,i)=>dot.style.setProperty('--delay',(i%40)*12+'ms'));
const enter=new IntersectionObserver(([entry])=>{
 if(entry.isIntersecting){seats.classList.add('ed-enter');enter.disconnect()}
});
enter.observe(seats);
function play(){
 clearTimeout(timer);
 const stop=paused||over||document.hidden||!inView||hero.contains(document.activeElement)&&document.activeElement!==motion;
 motion.textContent=paused?'▶':'Ⅱ';
 motion.setAttribute('aria-label',(paused?'Play':'Pause')+' featured coverage');
 hero.classList.toggle('ed-playing',!stop);
 if(!stop){
  // Keep the visible progress meter aligned with a restarted interval.
  for(const effect of buttons[index].getAnimations({subtree:true})){
   if(effect.animationName==='ed-clock')effect.currentTime=0;
  }
 }
 clearInterval(kyTimer);
 if(!stop&&slides[index].querySelector(".ed-ky")&&!reduced.matches){
  kyTimer=setInterval(()=>showKY($('[data-ky="early"]').getAttribute('aria-pressed')==='true'?'late':'early'),2350);
 }
 if(!stop)timer=setTimeout(()=>show((index+1)%slides.length),interval);
}
function show(i){
 index=i;
 countVotes();
 if(slides[i].querySelector(".ed-ky")&&!paused&&!reduced.matches)showKY('early');
 slides.forEach((slide,j)=>{slide.hidden=j!==i;buttons[j].setAttribute('aria-pressed',String(i===j))});
 play();
}
buttons.forEach((btn,i)=>btn.onclick=()=>{paused=true;show(i)});
motion.onclick=()=>{paused=!paused;over=false;play()};
// A stationary pointer over blank hero space should not stop autoplay.
for(const link of all('.ed-slide a,.ed-slide button')){
 link.onpointerenter=e=>{if(e.pointerType==='mouse'){over=true;play()}};
 link.onpointerleave=()=>{over=false;play()};
}
hero.onfocusin=play;hero.onfocusout=()=>queueMicrotask(play);
document.addEventListener('visibilitychange',play);
reduced.onchange=()=>{paused=reduced.matches;countVotes();play()};
new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;play()}).observe(hero);
play();
const dateFmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
function day(zone){
 const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,dateStyle:'short'}).format(new Date());
 return Date.parse(parts);
}
function clock(){
 for(const el of all('.ed-date')){
  if(el.dataset.pending==='true')continue;
  const card=el.closest('article'),today=day(card.dataset.state==='KY'?'America/New_York':'America/Chicago');
  const next=[...card.querySelectorAll('time')].find(t=>Date.parse(t.dateTime)>=today);
  if(!next){el.textContent='View past dates';continue}
  const when=Date.parse(next.dateTime),n=(when-today)/86400000;
  el.textContent=(n?n+' day'+(n===1?'':'s'):'Today')+' · '+dateFmt.format(when);
  const line=document.createElement('small');
  line.textContent=next.nextSibling.textContent.trim().replace('*',' (if required)');
  el.append(line);
 }
}
clock();setInterval(clock,60000);
for(const path of all('.ed-flag path')){
 const {x,y,width,height}=path.getBBox();
 path.ownerSVGElement.setAttribute('viewBox',[x,y,width,height].join(' '));
}
function reveal(hash=location.hash){
 for(const card of all('.ed-race')){
  if('#'+card.id===hash||hash==='#race-MN'&&card.id==='race-MN03')card.querySelector('details').open=true;
 }
}
window.addEventListener('hashchange',()=>reveal());reveal();
document.addEventListener('click',ev=>{
 const a=ev.target.closest('a[href^="#race-"]');
 if(!a||ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey)return;
 const hash=a.getAttribute('href');
 const card=document.getElementById(hash.slice(1));
 if(!card)return;
 ev.preventDefault();
 reveal(hash);
 if(location.hash!==hash)location.hash=hash;
 card.scrollIntoView({block:'start'});
});
const period=$('#ed-period');
const week=Math.floor((day('America/New_York')-Date.UTC(2026,11,21))/604800000);
period.selectedIndex=((week%5)+5)%5;
const delta=m=>m.margins.at(-1)-m.margins[period.selectedIndex];
function caption(m){
 const x=delta(m);
 $('#ed-caption').textContent=m.name;
 $('#ed-change').textContent=Math.abs(x).toFixed(1)+' points toward '+(x>0?'Democrats':'Republicans')+' from '+period.value+' to 2024.';
 $('#ed-state-link').href='/presidential/2024/'+m.slug;
}
function colorMap(){
 const max=Math.max(...states.map(m=>Math.abs(delta(m))));
 for(const a of all('[data-code]')){
  const m=states.find(m=>m.id===a.dataset.code),v=delta(m);
  const u=a.querySelector('use');
  u.setAttribute('fill',v>0?'#4ea0ff':'#ff636e');
  u.setAttribute('fill-opacity',.22+.78*Math.sqrt(Math.abs(v)/max));
  a.onmouseenter=a.onfocus=()=>caption(m);
 }
 caption(states.find(m=>Math.abs(delta(m))===max));
}
period.onchange=colorMap;colorMap();
const state=$('#ed-state'),local=$('#ed-local');
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function showState(){
 const m=places.find(x=>x.id===state.value);
 const person=([slug,name,,party,photo,count])=>`<div class="ed-person"><a href="/candidates/${encodeURIComponent(slug)}">${photo?`<img src="/images/candidates/${encodeURIComponent(photo)}.webp" alt="" loading="lazy">`:''}${escape(name)} (${escape(party)})</a>${count?`<a href="/congressional-trading?member=${encodeURIComponent(slug)}">${count} trades ↗</a>`:''}</div>`;
 const members=m.delegation.filter(p=>p[2]==='House');
 const race=all('.ed-race').find(a=>a.dataset.state===m.abbr);
 local.innerHTML=`<div><h3>${m.name}</h3><p>Governor · ${escape(m.gov)}</p><a href="/state/overview/${m.slug}">State government ↗</a>${race?`<a href="#race-${race.id}">2027 races ↑</a>`:''}
 <div class="ed-history">${years.map((y,i)=>`<a href="/presidential/${y}/${m.slug}">${y}<b style="color:${m.margins[i]>0?'#7bb9ff':'#ff939d'}">${m.margins[i]>0?'D':'R'} +${Math.abs(m.margins[i]).toFixed(1)}</b></a>`).join('')}</div><small>Presidential margins · percentage points</small></div>
 <div><h3>U.S. senators</h3>${m.delegation.filter(p=>p[2]==='Senate').map(person).join('')}
 <details><summary>House delegation (${members.length})</summary>${members.map(person).join('')}</details>
 <a href="/state/${m.slug}/representatives">Profiles &amp; campaign finance ↗</a></div>`;
 try{localStorage.setItem('ed.place',m.id)}catch{}
}
try{state.value=places.find(p=>p.id===localStorage.getItem('ed.place'))?.id||'27'}catch{state.value='27'}
state.onchange=showState;showState();
