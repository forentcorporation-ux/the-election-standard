// Keep report links crawlable at one canonical destination.
document.addEventListener('click',event=>{
 const link=event.target.closest?.('[data-report-issue]');
 if(!link||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 const now=new URL(location.href),parts=now.pathname.split('/').filter(Boolean);
 if(parts[0]==='contact')return;
 const context={type:'data',page:now.href,office:document.title.split('·')[0].trim(),created:Date.now()};
 const year=now.searchParams.get('year')||parts.find(p=>/^\d{4}$/.test(p));
 if(year)context.year=year;
 const crumb=document.querySelector('#crumb')?.textContent.replace(/\s+/g,' ').trim();
 const place=crumb||parts.slice(2).map(p=>p.replace(/-/g,' ')).join(' · ')||now.searchParams.get('state');
 if(place)context.area=place;
 try{sessionStorage.setItem('tes-report-context',JSON.stringify(context));}catch{}
});
for(const link of document.querySelectorAll('[data-report-issue]'))link.href='/contact';
