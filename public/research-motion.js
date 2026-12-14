const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
if(!reducedMotion.matches && 'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      entry.target.classList.add('insight-in-view');
      observer.unobserve(entry.target);
    }
  },{threshold:.35});
  document.querySelectorAll('[data-insight-graphic]').forEach(graphic=>observer.observe(graphic));
}
