import {createStudio} from '/trade-studio.js?v=1';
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
catalog.Technology+='|CSCO:Cisco|MU:Micron|ADI:Analog Devices|QCOM:Qualcomm|INTC:Intel|ADBE:Adobe|TXN:Texas Instruments|PANW:Palo Alto Networks|AMAT:Applied Materials|DELL:Dell';
catalog.Finance+='|BAC:Bank of America|MA:Mastercard|MS:Morgan Stanley|WFC:Wells Fargo|BLK:BlackRock|C:Citigroup|COF:Capital One|SCHW:Charles Schwab|AXP:American Express';
catalog.Healthcare+='|CVS:CVS Health|PFE:Pfizer|ABBV:AbbVie|ZTS:Zoetis|ALNY:Alnylam|BMY:Bristol Myers Squibb|GILD:Gilead';
catalog.Energy+='|DVN:Devon Energy|CEG:Constellation Energy|FSLR:First Solar|COP:ConocoPhillips|OXY:Occidental';
catalog.Defense='LMT:Lockheed Martin|RTX:RTX|NOC:Northrop Grumman|GD:General Dynamics|LHX:L3Harris|HII:Huntington Ingalls';
catalog.Consumer+='|COST:Costco|MCD:McDonald’s|NKE:Nike|KO:Coca-Cola|SBUX:Starbucks|TGT:Target|LOW:Lowe’s';
catalog.Communications+='|VZ:Verizon|T:AT&T|TMUS:T-Mobile|CMCSA:Comcast|DIS:Disney';
const companies=new Map();
for(const [sector,list] of Object.entries(catalog))for(const pair of list.split('|')){
 const [symbol,name]=pair.split(':');companies.set(symbol,{name,sector});
}
function start({rows,members,sources,directory}){
 const data=rows.map(([filed,date,slug,symbol,action,low,high,owner,ref,asset])=>{
   const m=members[slug],company=companies.get(symbol);
   const label=company?.name||asset||'See filing';
   return {...m,filed,date,slug,symbol,action,low,high,owner,url:sources[ref],label,sector:company?.sector||'Unclassified',search:[m.name,asset,label,symbol].join(' ').toLowerCase()};
 });
 const options=(name,label,items)=>`<label>${label}<select name="${name}"><option value="">All</option>${items.map(i=>`<option>${esc(i)}</option>`).join('')}</select></label>`;
 const unique=k=>[...new Set([...data,...(["party","chamber","state"].includes(k)?Object.values(directory):[])].map(r=>r[k]).filter(Boolean))].sort();
 app.innerHTML=`<form class="ct-form">
 <div class="ct-tools">
 <label class="ct-query"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input name="q" type="search" aria-label="Member, ticker or company" placeholder="Search members, tickers or companies"></label>
 <button type="button" class="ct-toggle" aria-expanded="false" aria-controls="ct-options"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h4m4 0h12M2 17h12m4 0h4"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></svg>Filters<span></span></button>
 </div>
 <div id="ct-options" hidden>
 ${options('chamber','Chamber',unique('chamber'))}${options('party','Party',unique('party'))}${options('state','State',unique('state'))}${options('action','Transaction',unique('action'))}
 ${options('sector','Industry',unique('sector'))}${options('owner','Owner',unique('owner'))}
 ${options('amount','Reported range',[...new Set([...data].sort((a,b)=>a.low-b.low).map(r=>money(r.low)+'–'+money(r.high)))])}
 <label>Traded from<input type="date" name="from"></label><label>Through<input type="date" name="to"></label>
 <button type="button" class="ct-done">Show results</button></div>
 <div class="ct-active"><div></div><button type="reset" hidden>Clear all</button></div></form>
 <div id="ct-summary"></div><section class="ct-ledger"><div class="ct-heading"><h2 aria-live="polite" id="ct-count"></h2><select aria-label="Sort disclosures"><option>Newest filing</option><option>Newest trade</option><option>Largest range</option></select></div>
 <div id="ct-results"></div><div class="ct-pages"><button type="button">← Previous</button><span></span><button type="button">Next →</button></div></section>`;
 const find=s=>app.querySelector(s),form=find('form'),sort=find('.ct-heading select');
 const panel=find('#ct-options'),toggle=find('.ct-toggle');
 function expand(open){
   panel.hidden=!open;
   toggle.setAttribute('aria-expanded',String(open));
   if(!open)toggle.focus({preventScroll:true});
 }
 toggle.onclick=()=>expand(panel.hidden);
 find('.ct-done').onclick=()=>{expand(false);form.scrollIntoView({block:'nearest'})};
 form.onkeydown=e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();expand(false)}};
 const selected=new URLSearchParams(location.search).get('member');
 if(Object.hasOwn(members,selected))form.elements.q.value=members[selected].name;
 let filtered=[],page=0,board='Most bought',exact=null;
 function chips(f){
   const active=Object.entries(f).filter(([key,value])=>key!=='q'&&value);
   find('.ct-toggle span').textContent=active.length?' ('+active.length+')':'';
   find('button[type=reset]').hidden=!active.length&&!f.q;
   const holder=find('.ct-active div');
   holder.replaceChildren();
   for(const [key,value] of active){
     const label=form.elements[key].labels[0].firstChild.textContent;
     const b=document.createElement('button');
     b.type='button'; b.textContent=label+' · '+value+' ×';
     b.setAttribute('aria-label','Remove '+label+' '+value);
     b.onclick=()=>{form.elements[key].value='';refresh();toggle.focus()};
     holder.append(b);
   }
 }
 function leaders(){
   const [list,key]={
     'Most bought':[filtered.filter(t=>t.action==='Purchase'),'symbol'],
     'Most sold':[filtered.filter(t=>t.action==='Sale'),'symbol'],
     'Members':[filtered,'name'],'Parties':[filtered,'party'],
     'Industries':[filtered.filter(t=>t.sector!=='Unclassified'),'sector']
   }[board];
   const counts=new Map();
   for(const row of list)counts.set(row[key],(counts.get(row[key])||0)+1);
   const top=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,5);
   find('.ct-leaders').innerHTML=top.map(([label,n],i)=>`<button type="button" data-index="${i}"><span>0${i+1}</span><strong>${esc(label)}</strong><b>${number(n)}</b><i style="width:${100*n/top[0][1]}%"></i></button>`).join('')||'<p>No matching disclosures</p>';
   find('.ct-caption').textContent=board==='Industries'?number(list.length)+' of '+number(filtered.length)+' disclosures classified':'Select a row to narrow the results.';
   for(const b of app.querySelectorAll('.ct-leaders button'))b.onclick=()=>{
     const value=top[b.dataset.index][0];
     if(key==='symbol'||key==='name'){
       form.elements.q.value=value;exact={key,value};
       if(key==='symbol')form.elements.action.value=board==='Most bought'?'Purchase':'Sale';
     }else form.elements[key].value=value;
     refresh();find('.ct-ledger').scrollIntoView();
   };
 }
 function summary(){
   if(!filtered.length){find('#ct-summary').replaceChildren();return}
   const months=new Map(),totals=[0,0,0];
   for(const t of filtered){
     const k=t.date.slice(0,7),i=['Purchase','Sale','Exchange'].indexOf(t.action);
     if(!months.has(k))months.set(k,[0,0,0]);
     months.get(k)[i]++;totals[i]++;
   }
   const series=[...months].sort(([a],[b])=>a.localeCompare(b)).slice(-12);
   const sum=xs=>xs.reduce((a,b)=>a+b,0);
   const max=Math.max(1,...series.map(([,v])=>sum(v)));
   const month=k=>new Date(k+'-01').toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
   const describe=([k,[b,s,e]])=>month(k)+' · '+number(b)+' buys · '+number(s)+' sales · '+number(e)+' exchanges';
   find('#ct-summary').innerHTML=`<div class="ct-chart">
     <div class="ct-heading"><h2>Trading activity</h2><span>${number(new Set(filtered.map(t=>t.slug)).size)} filers</span></div>
     <div class="ct-totals">${['Purchases','Sales','Exchanges'].map((label,i)=>`<div><strong>${number(totals[i])}</strong>${label}</div>`).join('')}</div>
     <p>Latest active months by trade date</p>
     <div class="ct-bars">${series.map((entry,i)=>`<button type="button" aria-label="${describe(entry)}" aria-pressed="${i===series.length-1}"><span>${entry[1].map(n=>`<i style="height:${100*n/max}%"></i>`).reverse().join('')}</span><small>${month(entry[0]).split(' ')[0]}</small></button>`).join('')}</div>
     <output>${describe(series.at(-1))}</output></div>
     <section class="ct-board"><div class="ct-heading"><h2>Rankings</h2><select aria-label="Rank disclosures by">${['Most bought','Most sold','Members','Parties','Industries'].map(k=>`<option ${k===board?'selected':''}>${k}</option>`).join('')}</select></div>
     <div class="ct-leaders"></div><p class="ct-caption"></p></section>`;
   find('.ct-board select').onchange=e=>{board=e.target.value;leaders()};
   leaders();
   const bars=app.querySelectorAll('.ct-bars button');
   for(const b of bars)b.onclick=b.onfocus=b.onmouseenter=()=>{
     bars.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
     find('output').textContent=b.getAttribute('aria-label');
   };
 }
 function render(){
   const pages=Math.max(1,Math.ceil(filtered.length/20));
   find('#ct-count').textContent=number(filtered.length)+' disclosures';
   find('#ct-results').innerHTML=filtered.slice(page*20,page*20+20).map(r=>`<article class="ct-row">
   <div><a href="/candidates/${esc(r.slug)}">${esc(r.name)}</a><small>${r.chamber} · <b class="cw-${r.party}">${r.party}–${r.state}</b></small></div>
   <div><a href="?stock=${encodeURIComponent(r.symbol)}" class="ts-symbol">${esc(r.symbol)} ↗</a><small>${esc(r.label)}</small></div>
   <div><b class="cw-${r.action}">${r.action}</b><small>${money(r.low)}–${money(r.high)}</small></div>
   <div>Traded ${day(r.date)}<small>Owner · ${esc(r.owner)}</small></div>
   <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Filing ↗<small>${day(r.filed)}</small></a></article>`).join('')||'<p>No disclosures match. Try another search or clear your filters.</p>';
   find('.ct-pages span').textContent=`Page ${page+1} of ${pages}`;
   find('.ct-pages button').disabled=page===0;
   find('.ct-pages button:last-child').disabled=page+1>=pages;
 }
 function refresh(){
   const funding=studio.isFunding();
   for(const key of ['action','sector','owner','amount','from','to']){
     const input=form.elements[key];
     input.disabled=funding;
     input.closest('label').hidden=funding;
   }
   const q=form.elements.q;
   q.placeholder=funding?'Search members':'Search members, tickers or companies';
   q.setAttribute('aria-label',q.placeholder);
   const f=Object.fromEntries(new FormData(form));
   chips(f);
   filtered=data.filter(r=>(exact?r[exact.key]===exact.value:r.search.includes(f.q.trim().toLowerCase()))&&['chamber','state','party','action','owner','sector'].every(k=>!f[k]||r[k]===f[k])&&(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to)&&(!f.amount||money(r.low)+'–'+money(r.high)===f.amount));
   if(sort.selectedIndex===1)filtered.sort((a,b)=>b.date.localeCompare(a.date));
   if(sort.selectedIndex===2)filtered.sort((a,b)=>b.high-a.high);
   page=0;summary();render();studio.update(filtered);
 }
 form.oninput=e=>{if(e.target.name==='q')exact=null;refresh()};
 sort.onchange=refresh;
 form.onsubmit=e=>{e.preventDefault();if(!panel.hidden)expand(false)};
 form.onreset=()=>{exact=null;board="Most bought";expand(false);sort.selectedIndex=0;if(location.search.includes('member='))history.replaceState(null,'',location.pathname+location.hash);setTimeout(refresh)};
 app.querySelectorAll('.ct-pages button').forEach((b,i)=>b.onclick=()=>{page+=i?1:-1;render();find('.ct-ledger').scrollIntoView()});
 const studio=createStudio({app,data,directory,esc,number,day,money,companies,find,form,refresh,
   refine(rows,title){
    filtered=rows;page=0;render();find('#ct-count').textContent=title+' · '+number(rows.length);
   }});
 refresh();
}
fetch('/trades.json?v=studio1').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(start).catch(()=>{app.innerHTML='<p>The archive could not load. <a href="/congressional-trading">Try again</a> or <a href="/candidates">browse profiles</a>.</p>'});
