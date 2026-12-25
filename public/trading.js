const app=document.querySelector('#ct-app');
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>'$'+v.toLocaleString('en-US');
const number=v=>v.toLocaleString('en-US');
const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const day=d=>fmt.format(new Date(d));
const catalog={
 Technology:'MSFT:Microsoft|NVDA:NVIDIA|AVGO:Broadcom|AAPL:Apple|CRM:Salesforce|ORCL:Oracle|IBM:IBM|AMD:AMD|ACN:Accenture|PLTR:Palantir|NOW:ServiceNow|TSM:TSMC|LRCX:Lam Research',
 Healthcare:'LLY:Eli Lilly|UNH:UnitedHealth|JNJ:Johnson & Johnson|ABT:Abbott|AMGN:Amgen|MRK:Merck|DXCM:Dexcom',
 Finance:'V:Visa|JPM:JPMorgan Chase|GS:Goldman Sachs|BRK.B:Berkshire Hathaway|PYPL:PayPal|CBOE:Cboe|TRV:Travelers',
 Consumer:'AMZN:Amazon|HD:Home Depot|TSLA:Tesla|WMT:Walmart|PG:Procter & Gamble|PEP:PepsiCo|EL:Estée Lauder',
 Communications:'META:Meta Platforms|GOOG:Alphabet|GOOGL:Alphabet|NFLX:Netflix',
 Energy:'CVX:Chevron|XOM:Exxon Mobil',
 Transportation:'UPS:UPS|UBER:Uber'
};
const companies=new Map();
for(const [sector,list] of Object.entries(catalog))for(const pair of list.split('|')){
 const [symbol,name]=pair.split(':');companies.set(symbol,{name,sector});
}
function start({rows,members,sources}){
 const data=rows.map(([filed,date,slug,symbol,action,low,high,owner,ref,asset])=>{
   const m=members[slug],company=companies.get(symbol);
   const label=company?.name||asset||'See filing';
   return {...m,filed,date,slug,symbol,action,low,high,owner,url:sources[ref],label,sector:company?.sector||'Unclassified',search:[m.name,asset,label,symbol].join(' ').toLowerCase()};
 });
 const options=(name,label,items)=>`<label>${label}<select name="${name}"><option value="">All</option>${items.map(i=>`<option>${esc(i)}</option>`).join('')}</select></label>`;
 const unique=k=>[...new Set(data.map(r=>r[k]))].sort();
 app.innerHTML=`<form class="ct-form"><label>Member, ticker or company<input type="search" name="q" placeholder="Search by name or symbol"></label>
 ${options('chamber','Chamber',unique('chamber'))}${options('party','Party',unique('party'))}${options('state','State',unique('state'))}${options('action','Transaction',unique('action'))}
 <details class="ct-more"><summary>More filters</summary><div>${options('sector','Industry',unique('sector'))}${options('owner','Owner',unique('owner'))}
 ${options('amount','Reported range',[...new Set(data.map(r=>r.low))].sort((a,b)=>a-b).map(low=>money(low)+'–'+money(data.find(r=>r.low===low).high)))}
 <label>Traded from<input type="date" name="from"></label><label>Through<input type="date" name="to"></label></div></details>
 <button type="reset">Clear filters</button></form>
 <div id="ct-summary"></div><section class="ct-ledger"><div class="ct-heading"><h2 aria-live="polite" id="ct-count"></h2><select aria-label="Sort disclosures"><option>Newest filing</option><option>Newest trade</option><option>Largest range</option></select></div>
 <div id="ct-results"></div><div class="ct-pages"><button type="button">← Previous</button><span></span><button type="button">Next →</button></div></section>`;
 const find=s=>app.querySelector(s),form=find('form'),sort=find('.ct-heading select');
 const selected=new URLSearchParams(location.search).get('member');
 if(Object.hasOwn(members,selected))form.elements.q.value=members[selected].name;
 let filtered=[],page=0;
 function ranking(title,list,key,limit=3){
   const counts=new Map();
   for(const item of list)counts.set(item[key],(counts.get(item[key])||0)+1);
   const best=Array.from(counts).sort((a,b)=>b[1]-a[1]).slice(0,limit);
   return `<article><h3>${title}</h3>${best.map(([k,n])=>`<div class="ct-rank"><span>${esc(k)}</span><b>${number(n)}</b></div><div class="ct-meter"><i style="width:${100*n/best[0][1]}%"></i></div>`).join('')||'No matches'}</article>`;
 }
 function summary(){
   const buy=filtered.filter(t=>t.action==='Purchase'),sell=filtered.filter(t=>t.action==='Sale');
   const months=new Map();
   for(const t of filtered){
     const key=t.date.slice(0,7);
     if(!months.has(key))months.set(key,[0,0]);
     if(t.action!=='Exchange')months.get(key)[t.action==='Purchase'?0:1]++;
   }
   const series=[...months].sort(([a],[b])=>a.localeCompare(b)).slice(-12);
   const max=Math.max(1,...series.map(([,v])=>v[0]+v[1]));
   find('#ct-summary').innerHTML=filtered.length?`<div class="ct-chart"><div class="ct-heading"><h2>Trading activity</h2><span><b class="cw-Purchase">${number(buy.length)} buys</b> · <b class="cw-Sale">${number(sell.length)} sales</b> · ${filtered.length-buy.length-sell.length} exchanges</span></div>
   <p>Latest active trade months · Select a bar for monthly counts</p><div class="ct-bars">${series.map(([k,[b,s]])=>`<button aria-label="${k} · ${b} buys · ${s} sales"><span><i style="height:${s*100/max}%"></i><i style="height:${b*100/max}%"></i></span><small>${k.slice(5)}/${k.slice(2,4)}</small></button>`).join('')}</div>
   <output>Bar heights count purchases and sales only.</output></div>
   <div class="ct-grid">${ranking('Most purchased',buy,'symbol')}${ranking('Most sold',sell,'symbol')}${ranking('Most active filers',filtered,'name')}${ranking('By filer party',filtered,'party')}${ranking('Classified industries',filtered.filter(t=>t.sector!=='Unclassified'),'sector')}<article><h3>Industry coverage</h3><strong>${number(filtered.filter(t=>t.sector!=='Unclassified').length)} of ${number(filtered.length)}</strong><p>disclosures matched our industry list. Other symbols are unclassified.</p></article></div>`:'';
   for(const b of app.querySelectorAll('.ct-bars button'))b.onclick=b.onfocus=b.onmouseenter=()=>find('output').textContent=b.getAttribute('aria-label');
 }
 function render(){
   const pages=Math.max(1,Math.ceil(filtered.length/20));
   find('#ct-count').textContent=number(filtered.length)+' disclosures';
   find('#ct-results').innerHTML=filtered.slice(page*20,page*20+20).map(r=>`<article class="ct-row">
   <div><a href="/candidates/${esc(r.slug)}">${esc(r.name)}</a><small>${r.chamber} · <b class="cw-${r.party}">${r.party}–${r.state}</b></small></div>
   <div><strong>${esc(r.symbol)}</strong><small>${esc(r.label)}</small></div>
   <div><b class="cw-${r.action}">${r.action}</b><small>${money(r.low)}–${money(r.high)}</small></div>
   <div>Traded ${day(r.date)}<small>Owner · ${esc(r.owner)}</small></div>
   <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Filing ↗<small>${day(r.filed)}</small></a></article>`).join('')||'<p>No disclosures match. Try clearing your filters.</p>';
   find('.ct-pages span').textContent=`Page ${page+1} of ${pages}`;
   find('.ct-pages button').disabled=page===0;
   find('.ct-pages button:last-child').disabled=page+1>=pages;
 }
 function refresh(){
   const f=Object.fromEntries(new FormData(form));
   filtered=data.filter(r=>r.search.includes(f.q.trim().toLowerCase())&&['chamber','state','party','action','owner','sector'].every(k=>!f[k]||r[k]===f[k])&&(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to)&&(!f.amount||money(r.low)+'–'+money(r.high)===f.amount));
   if(sort.selectedIndex===1)filtered.sort((a,b)=>b.date.localeCompare(a.date));
   if(sort.selectedIndex===2)filtered.sort((a,b)=>b.high-a.high);
   page=0;summary();render();
 }
 form.oninput=sort.onchange=refresh;
 form.onsubmit=e=>e.preventDefault();
 form.onreset=()=>{sort.selectedIndex=0;history.replaceState(null,'',location.pathname);setTimeout(refresh)};
 app.querySelectorAll('.ct-pages button').forEach((b,i)=>b.onclick=()=>{page+=i?1:-1;render();find('.ct-ledger').scrollIntoView()});
 refresh();
}
fetch('/trades.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(start).catch(()=>{app.innerHTML='<p>The archive could not load. <a href="/congressional-trading">Try again</a> or <a href="/candidates">browse profiles</a>.</p>'});
