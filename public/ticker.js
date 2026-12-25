(() => {
 const root=document.querySelector('.cw');
 if(!root)return;
 const track=root.querySelector('.cw-track'), button=root.querySelector('button');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=reduced.matches, frame, last=0, position=0, visible=true, hover=false;
 const stop=()=>{cancelAnimationFrame(frame);last=0};
 function tick(now){
   position+=Math.min(60,now-(last||now))*.041;
   last=now;
   track.scrollLeft=position;
   if(track.scrollLeft+track.clientWidth>=track.scrollWidth-1)position=0;
   frame=requestAnimationFrame(tick);
 }
 function update(){
   stop();
   button.hidden=false;
   button.textContent=paused?'▶':'Ⅱ';
   button.setAttribute('aria-label',paused?'Play disclosures':'Pause disclosures');
   position=track.scrollLeft;
   if(!paused&&!hover&&visible&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 function pause(){paused=true;update()}
 button.onclick=()=>{paused=!paused;update()};
 track.onmouseenter=()=>{hover=true;update()};
 track.onmouseleave=()=>{hover=false;update()};
 track.onfocusin=track.ontouchstart=track.onpointerdown=pause;
 reduced.onchange=()=>{if(reduced.matches)pause()};
 document.addEventListener('visibilitychange',update);
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;update()}).observe(root);
 update();
})();
