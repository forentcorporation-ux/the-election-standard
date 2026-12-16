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
