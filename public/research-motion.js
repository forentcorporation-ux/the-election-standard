const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const graphics=document.querySelectorAll('[data-insight-graphic], [data-insight-motion]');
if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting,intersectionRatio} of entries){
      if(!isIntersecting)target.classList.remove('insight-in-view');
      else if(intersectionRatio>=.35)target.classList.add('insight-in-view');
    }
  },{threshold:[0,.35]});
  function syncMotion(){
    observer.disconnect();
    for(const graphic of graphics){
      graphic.classList.remove('insight-in-view');
      if(!reducedMotion.matches)observer.observe(graphic);
    }
  }
  syncMotion();
  reducedMotion.addEventListener('change',syncMotion);
}
