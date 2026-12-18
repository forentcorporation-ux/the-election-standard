// Progressive enhancement: all votes are visible without JavaScript.
for(const filters of document.querySelectorAll('.candidate-vote-filter')){
 const panel=filters.closest('section');
 const topic=filters.querySelector('[data-vote-topic]'),search=filters.querySelector('[data-vote-search]'),status=filters.querySelector('[data-vote-status]');
 const cards=[...panel.querySelectorAll('.candidate-vote')];
 if(!topic||!search||!status)continue;
 const update=()=>{let count=0;for(const card of cards){const show=(!topic.value||card.dataset.topic===topic.value)&&card.textContent.toLowerCase().includes(search.value.trim().toLowerCase());card.hidden=!show;if(show)count++}status.textContent=count+' of '+cards.length+' selected votes';};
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
