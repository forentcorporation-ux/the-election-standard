const launch = document.querySelector('.site-search-open');
if (launch) {
  const dialog = document.createElement('dialog');
  dialog.className = 'site-search-dialog';
  dialog.setAttribute('aria-labelledby','site-search-title');
  dialog.innerHTML = `
    <div class="site-search-head"><h2 id="site-search-title">Search The Election Standard</h2><button type="button" aria-label="Close search">×</button></div>
    <form role="search"><label for="atlas-search">State, county, district, or race</label>
    <input id="atlas-search" type="search" autocomplete="off" placeholder="King County, WA-08, Mississippi Senate"></form>
    <p class="site-search-status" role="status"></p><div class="site-search-results"></div>`;
  document.body.append(dialog);
  const input = dialog.querySelector('input');
  const status = dialog.querySelector('.site-search-status');
  const results = dialog.querySelector('.site-search-results');
  const normalize = text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  let index;
  let loading;
  function render() {
    const query = normalize(input.value);
    results.replaceChildren();
    if (!index) return;
    if (!query) {
      status.textContent = 'Try a county, state, or district.';
      return;
    }
    const terms = query.split(' ');
    const matches = index.flatMap(entry=>{
      const searchable = entry.searchable;
      if (!terms.every(term=>searchable.includes(term))) return [];
      const score = (entry.titleKey===query ? 100 : entry.titleKey.startsWith(query) ? 55 : entry.titleKey.includes(query) ? 35 : 0)
        + terms.filter(term=>entry.titleKey.includes(term)).length*4;
      return [[entry,score]];
    }).sort((a,b)=>b[1]-a[1] || a[0].title.localeCompare(b[0].title));
    status.textContent = matches.length ? (matches.length>10 ? 'Top 10 of '+matches.length+' matches' : matches.length+' '+(matches.length===1 ? 'match' : 'matches')) : 'No matches.';
    for (const [{title,detail,href}] of matches.slice(0,10)) {
      const link = document.createElement('a');
      link.href = href;
      const strong = document.createElement('strong');
      strong.textContent = title;
      const info = document.createElement('span');
      info.textContent = detail;
      link.append(strong,info);
      results.append(link);
    }
  }
  function openSearch() {
    if (dialog.open) return;
    dialog.showModal();
    input.focus();
    if (!loading) {
      status.textContent = 'Loading search…';
      loading = fetch('./data/site-search.json').then(response=>{
        if (!response.ok) throw new Error('Search unavailable');
        return response.json();
      }).then(rows=>{
        index = rows.map(([title,detail,href,aliases])=>({title,detail,href,titleKey:normalize(title),searchable:normalize([title,detail,aliases].join(' '))}));
        render();
      }).catch(()=>{
        loading = undefined;
        status.textContent = 'Search could not load. Reopen search to try again.';
      });
    } else render();
  }
  launch.addEventListener('click',openSearch);
  dialog.querySelector('button').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>launch.focus({preventScroll:true}));
  input.addEventListener('input',render);
  dialog.querySelector('form').addEventListener('submit',event=>{
    event.preventDefault();
    results.querySelector('a')?.click();
  });
  document.addEventListener('keydown',event=>{
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==='k') {
      event.preventDefault();
      openSearch();
    }
  });
}
