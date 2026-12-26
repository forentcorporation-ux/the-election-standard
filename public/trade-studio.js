import marks from '/trade-marks.js';
// Views use the same disclosure archive as the ledger. No tracking or remote user storage.
const iso=d=>new Date(d).toISOString().slice(0,10);
const shift=(d,n)=>iso(Date.parse(d)+n*86400000);
const delta=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
const total=(rows,k)=>rows.reduce((a,b)=>a+b[k],0);
const by=(rows,key)=>{
 const groups=new Map();
 for(const r of rows){const k=typeof key==='string'?r[key]:key(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 return [...groups].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
};
const unique=(a,k)=>new Set(a.map(r=>r[k])).size;
const buys=a=>a.filter(r=>r.action==='Purchase');
const sales=a=>a.filter(r=>r.action==='Sale');
const formatPct=x=>(x>0?'+':'')+(100*x).toFixed(1)+'%';
const paths={
 Overview:'M3 4h7v6H3zM14 4h7v11h-7zM3 14h7v6H3zM14 19h7',
 Heatmap:'M3 4h18v16H3zM13 4v16M13 12h8M3 15h10',
 Companies:'M3 21h18M5 21V4h9v17M14 10h5v11M8 8h3M8 12h3M8 16h3',
 Rankings:'M3 20V10h6v10M9 20V4h6v16M15 20v-7h6v7',
 'PACs & stocks':'M12 3v17M5 7l14-2M5 7l-3 8h6L5 7M19 5l-3 8h6L19 5M7 21h10',
 Committees:'M2 9l10-6 10 6H2M5 12v6M12 12v6M19 12v6M2 21h20',
 Parties:'M12 2a10 10 0 1 0 .01 0M12 2v20M12 12h10',
 Calendar:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 14h1M14 14h1M8 17h1',
 Patterns:'M2 13h5l3-9 4 16 3-9 2 2h3',
 Insights:'M9 21h6M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9z',
 Replay:'M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5M10 8l6 4-6 4z',
 Watchlist:'M12 3l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'
};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const colors=['#6ee7c0','#91baff','#ffbe80','#ef93b6','#b7a0ff'];
function graph(values,markers=[]){
 const lo=Math.min(...values),hi=Math.max(...values),x=i=>8+i*584/Math.max(1,values.length-1),y=n=>145-132*(n-lo)/(hi-lo||1);
 const line=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('');
 return `<svg class="ts-plot" viewBox="0 0 600 160" aria-hidden="true"><defs><linearGradient id="ts-fill" x2="0" y2="1"><stop stop-color="#78ddec" stop-opacity=".32"/><stop offset="1" stop-color="#78ddec" stop-opacity="0"/></linearGradient></defs>${[14,58,102,146].map(h=>`<path d="M8 ${h}h584" stroke="#35425b" stroke-dasharray="4 5"/>`).join('')}<path d="${line}L592 158H8Z" fill="url(#ts-fill)"/><path d="${line}" fill="none" stroke="#86d9ff" stroke-width="2.5"/>${markers.map(([i,c])=>`<circle cx="${x(i)}" cy="${y(values[i])}" r="4" stroke="#101828" fill="${c}"/>`).join('')}</svg>`;
}
export function replay(rows,market,amount){
 const {dates,series}=market;
 const pool=buys(rows).filter(t=>t.filed>=dates[0]&&t.filed<dates.at(-1));
 const eligible=pool.filter(t=>Object.hasOwn(series,t.symbol));
 const holdings=new Map(),events=new Map();
 for(const t of eligible){
   const i=dates.findIndex(d=>d>t.filed);
   if(!events.has(i))events.set(i,[]);
   events.get(i).push(t.symbol);
 }
 const path=[],base=[];
 if(!eligible.length)return {path,covered:0,possible:pool.length};
 const unit=amount/eligible.length;
 let cash=amount,spy=0;
 for(let i=0;i<dates.length;i++){
   for(const symbol of events.get(i)||[]){
     cash-=unit;holdings.set(symbol,(holdings.get(symbol)||0)+unit/series[symbol][i]);spy+=unit/series.SPY[i];
   }
   path.push([...holdings].reduce((sum,[s,q])=>sum+series[s][i]*q,cash));
   base.push(cash+series.SPY[i]*spy);
 }
 return {path,base,covered:eligible.length,possible:pool.length};
}
export function createStudio({app,data,directory,esc:e,number:num,day,money,companies,find,form,refresh,refine}){
 const tabs=Object.keys(paths),url=new URL(location.href),ledger=find('.ct-ledger'),overview=find('#ct-summary');
 const latest=data.reduce((a,r)=>r.filed>a?r.filed:a,'');
 const slug=k=>k.toLowerCase().replaceAll(' & ','-').replaceAll(' ','-');
 const options=(list,v)=>list.map(k=>`<option ${k===v?'selected':''}>${e(k)}</option>`).join('');
 const directoryList=Object.entries(directory).map(([slug,d])=>({...d,slug}));
 const stockNames=new Map();
 for(const r of data)if(r.label!=='See filing'&&r.label.length>3&&(!stockNames.has(r.symbol)||r.label.length>stockNames.get(r.symbol).length))stockNames.set(r.symbol,r.label);
 const stock=s=>companies.get(s)?.name||stockNames.get(s)||s;
 const profile=m=>`<a href="/candidates/${e(m.slug)}">${e(m.name)}</a>`;
 const portrait=m=>m.photo?`<img loading="lazy" class="ts-face" src="/images/candidates/${e(m.photo)}.webp" alt="">`:`<span class="ts-face">${e(m.name.split(' ').map(x=>x[0]).slice(0,2).join(''))}</span>`;
 const tag=m=>`<small><b class="cw-${e(m.party)}">${e(m.party)} · ${e(m.state)}</b> &nbsp; ${m.chamber}</small>`;
 const nameplate=m=>`<div class="ts-person">${portrait(m)}<div>${profile(m)}${tag(m)}</div></div>`;
 const blank=(s='No matching disclosures. Try clearing a filter.')=>`<p class="ts-empty">${e(s)}</p>`;
 const select=(id,label,list,v)=>`<label class="ts-control">${e(label)}<select data-setting="${id}">${options(list,v)}</select></label>`;
 const settings={period:'All dates',rank:'Most active',fund:'Lowest net PAC receipts',clock:'Trade date',month:'',view:'All filers',member:'',budget:10000,sort:'Most active',group:'All members'};
 let saved={},memory=false;
 try{saved=JSON.parse(localStorage.getItem('tes.follow.v1')||'{}')||{}}catch{memory=true}
 const star=id=>`<button type="button" class="ts-star" data-star="${e(id)}" aria-pressed="${!!saved[id]}" aria-label="${saved[id]?'Unfollow':'Follow'} ${e(id)}">${saved[id]?'★':'☆'}</button>`;
 const mark=s=>{
   const path=marks[s==='GOOGL'?'GOOG':s];
   const color=colors[s.charCodeAt(0)%colors.length];
   return `<span aria-hidden="true" class="ts-mark" style="color:${color}">${path?`<svg viewBox="0 0 24 24"><path fill="currentColor" d="${path}"/></svg>`:e(s.slice(0,2))}</span>`;
 };
 const link=s=>`<a class="ts-link" data-company="${e(s)}" href="?stock=${encodeURIComponent(s)}">${e(s)} ↗</a>`;
 let tab='Overview',ticker='',rows=[],market=null,pending=null,err=false,art=[],groups=[],limit=24;
 const body=document.createElement('section'),nav=document.createElement('nav');
 nav.className='ts-nav';nav.setAttribute('aria-label','Trading dashboard');
 nav.innerHTML=tabs.map(k=>`<a href="#${slug(k)}" data-page="${e(k)}">${icon(k)}${e(k)}</a>`).join('');
 body.className='ts';form.before(nav);overview.after(body);
 function route(){
   const u=new URL(location.href);
   ticker=u.searchParams.get('stock')?.toUpperCase()||'';
   tab=ticker?'Companies':tabs.find(k=>'#'+slug(k)===u.hash)||'Overview';
   limit=24;
 }
 route();
 function go(page,s=''){
   const u=new URL(location.href);u.searchParams.delete('stock');u.hash=slug(page);
   if(s)u.searchParams.set('stock',s);
   history.pushState(null,'',u);route();refresh();nav.scrollIntoView({block:'start'});
 }
 window.addEventListener('popstate',()=>{route();refresh()});
 const hero=(kicker,title,copy='',right='')=>`<div class="ts-intro"><div><div class="ts-eyebrow">${icon(tab)} ${e(kicker)}</div><h2>${e(title)}</h2><p>${e(copy)}</p></div>${right}</div>`;
 const rowButton=(r,label,title=label)=>`<button type="button" class="ts-text" data-group="${groups.push([r,title])-1}">${e(label)} ↘</button>`;
 const meter=(p,c=colors[1])=>`<span class="ts-track"><i style="width:${Math.min(100,p)}%;background:${c}"></i></span>`;
 function dates(){
   const n=parseInt(settings.period);
   const from=Number.isFinite(n)?shift(latest,1-n):null;
   return rows.filter(r=>!from||r.date>=from);
 }
 function heat(){
   const a=dates(),b=by(a,'symbol').slice(0,40);
   let html=hero('Market map','Where trades cluster','Top 40 symbols by disclosure count. Larger tiles mean more activity. Periods end '+day(latest)+'.',select('period','Trade window',['30 days','90 days','365 days','All dates'],settings.period));
   if(!b.length)return html+blank();
   const tiles=[];
   function split(items,x,y,w,h){
     if(items.length===1){tiles.push([...items[0],x,y,w,h]);return}
     const n=items.reduce((v,t)=>v+t[1].length,0);
     let j=0,v=0;
     while(j<items.length-1&&v<n/2)v+=items[j++][1].length;
     const f=v/n,wide=w*1.7>=h;
     split(items.slice(0,j),x,y,wide?w*f:w,wide?h:h*f);
     split(items.slice(j),wide?x+w*f:x,wide?y:y+h*f,wide?w*(1-f):w,wide?h:h*(1-f));
   }
   split(b,0,0,100,100);
   html+='<div class="ts-legend"><span class="cw-Purchase">● More purchases</span><span>● Even</span><span class="cw-Sale">● More sales</span></div><div class="ts-map">';
   return html+tiles.map(([s,list,x,y,w,h])=>{
     const p=buys(list).length,q=sales(list).length,d=p-q;
     return `<button data-company="${e(s)}" title="${e(stock(s))} · ${p} buys · ${q} sales" style="--x:${x}%;--y:${y}%;--w:${w}%;--h:${h}%;--hue:${d>0?164:d<0?347:219};--sat:${d?54:22}%;--lit:${21+Math.abs(d)/list.length*14}%"><strong>${e(s)}</strong><span>${list.length} trades</span><small>${p} buy · ${q} sell</small></button>`;
   }).join('')+'</div>';
 }
 const paged=(all,fn)=>all.slice(0,limit).map(fn).join('')+(all.length>limit?`<button class="ts-more" data-more>Show more · ${num(all.length-limit)} left</button>`:'');
 const compact=n=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(n);
 function companiesView(){
   if(ticker){
     const a=rows.filter(t=>t.symbol===ticker);
     const back='<a href="#companies" data-page="Companies">← All companies</a>';
     if(!a.length)return back+blank('No disclosures for that symbol with these filters.');
     const lo=total(a,'low'),hi=total(a,'high');
     const overlap=overlaps(a);
     showLedger(a,ticker);
     return back+'<div class="ts-emblem">'+mark(ticker)+'</div>'+hero(a[0].sector,ticker+'  ·  '+stock(ticker),unique(a,'slug')+' filers · '+buys(a).length+' purchases · '+sales(a).length+' sales · '+(a.length-buys(a).length-sales(a).length)+' exchanges',star(ticker))+
     `<div class="ts-pair"><article><h3>Reported transaction range</h3><strong class="ts-value">${money(lo)} – ${money(hi)}</strong><p>Sum of all reported bands, including sales. This is transaction volume, not profit.</p></article><article><h3>By filing member’s party</h3>${by(a,'party').map(([p,v])=>`<b class="cw-${p}">${e(p)} · ${v.length}</b>${meter(v.length/a.length*100,p==='R'?colors[3]:colors[1])}`).join('')}</article></div>`+
     priceChart(a)+`<h3>Members reporting ${e(ticker)}</h3>${by(a,'slug').map(([k,v])=>`<div class="ts-line">${nameplate({...directory[k],slug:k})}${rowButton(v,v.length+' trades',directory[k].name)}${star(k)}</div>`).join('')}<h3>Related committee assignments</h3><p>${e([...new Set(overlap.map(z=>z.committee))].join(' · ')||'No matches in our selected industry map.')}</p>`;
   }
   const a=by(rows,'symbol');
   return hero('Company directory',num(a.length)+' symbols','Choose a symbol for its activity, historical performance and original filings.')+`<div class="ts-cards">${paged(a,([s,l])=>`<article><div class="ts-flex"><div>${mark(s)}${link(s)}</div>${star(s)}</div><h3>${e(stock(s))}</h3><small>${l.length} trades · ${unique(l,'slug')} filers</small>${meter(100*l.length/a[0][1].length)}<div class="ts-flex"><span class="cw-Purchase">${buys(l).length} buys</span><span class="cw-Sale">${sales(l).length} sales</span></div></article>`)||blank()}</div>`;
 }
 const rankTypes=['Most active','Purchase volume','Sale volume','Most companies','Shortest filing delay','Longest filing delay','Household trades','Fewest recorded trades'];
 function ranking(){
   const k=settings.rank,asc=k.startsWith('Shortest')||k.startsWith('Fewest');
   const list=by(rows,'slug').map(([slug,a])=>{
     const l=k==='Purchase volume'?buys(a):k==='Sale volume'?sales(a):k==='Household trades'?a.filter(r=>['Spouse','Joint','Dependent child'].includes(r.owner)):a;
     const n=k.includes('delay')?l.reduce((v,r)=>v+delta(r.filed,r.date),0)/l.length:k.includes('volume')?total(l,'low'):k==='Most companies'?unique(l,'symbol'):l.length;
     return {slug,l,n,label:k.includes('delay')?n.toFixed(1)+' days':k.includes('volume')?'$'+compact(n)+' – $'+compact(total(l,'high')):num(n)};
   }).filter(x=>x.l.length).sort((a,b)=>(asc?1:-1)*(a.n-b.n));
   const max=Math.max(...list.map(t=>t.n),1);
   return hero('Member rankings',k,'Among matched records only. Volume ranks by lower bound. Delay is the mean number of calendar days per trade. Household counts include only explicit spouse, dependent or joint entries.',select('rank','Rank by',rankTypes,k))+
   (paged(list,({slug,l,n,label},i)=>`<div class="ts-line"><span class="ts-no">${list.findIndex(x=>x.n===n)+1}</span>${nameplate({...directory[slug],slug})}<div class="ts-score">${rowButton(l,label,directory[slug].name)}${meter(100*n/max,colors[0])}</div>${star(slug)}</div>`)||blank());
 }
 function funding(){
   const k=settings.fund,corp=k==='Lowest corporate PAC receipts',shares=k==='Lowest reported stock holdings',combined=k==='Both records available';
   const search=form.elements.q.value.trim().toLowerCase(),f=form.elements;
   const pool=directoryList.filter(m=>m.name.toLowerCase().includes(search)&&['state','party','chamber'].every(key=>!f[key].value||m[key]===f[key].value));
   const metric=m=>shares?m.stock?.high:corp?m.pac?.corporate:m.pac?.net;
   const metricPAC=m=>corp?m.pac.corporate:m.pac.net;
   const list=pool.filter(m=>metric(m)!=null&&(!combined||m.stock)).sort((a,b)=>metric(a)-metric(b)||(combined?a.stock.high-b.stock.high:0)||a.name.localeCompare(b.name));
   const zero=list.filter(m=>metric(m)===0).length;
   return hero('Financial transparency','PACs & stock holdings','Which campaigns reported the least PAC money? Which households reported the smallest stock positions?',select('fund','Compare',['Lowest net PAC receipts','Lowest corporate PAC receipts','Lowest reported stock holdings','Both records available'],k))+
   `<div class="ts-pair"><article><strong class="ts-value">${num(list.length)} <small>of ${pool.length}</small></strong><p>Profiles with comparable data. Search by member name or filter by party, state or chamber.</p></article><article><strong class="ts-value">${zero}</strong><p>${shares?'Reports with no matched individual stock holdings':corp?'Campaigns with $0 net from classified corporate PACs':'Campaigns with $0 net receipts from the selected PAC types'} in this group.</p></article></div>
   <p class="ts-note">These figures cannot measure corruption. PAC receipts go to campaigns. Household holdings are assets. Neither establishes misconduct or integrity.</p><details><summary>Sources and calculation methods</summary><p>2026 election cycle · FEC PACs and hybrid PACs (Q, N, V and W). Corporate totals include only committees explicitly classified as corporate by the FEC (C). Unclassified sources are excluded from corporate totals. Direct receipts less matched refunds capped per donor. Outside spending is excluded. A zero net amount can follow refunds. Each link shows the source and coverage date.</p><p>Stocks use 2025 annual House reports with reviewed or automatically matched individual holdings, including household positions. Ranges are sorted by upper bound. Other investments are excluded. “Both” sorts by net PAC receipts, then upper bound. Missing data never counts as zero.</p></details>`+
   (paged(list,m=>`<div class="ts-line ts-funds">${nameplate(m)}<div><small>${corp?'Corporate PACs':'Net PAC receipts'}</small>${m.pac?`<a href="${e(m.pac.url)}">${money(metricPAC(m))} ↗</a><small>${money(m.pac.gross)} gross, all PACs · ${day(m.pac.asOf)}</small>`:'Unavailable'}</div><div><small>2025 stocks</small>${m.stock?`<a href="${e(m.stock.url)}">${m.stock.count?money(m.stock.low)+' – '+money(m.stock.high):'None identified'} ↗</a>`:'Unavailable'}</div>${star(m.slug)}</div>`)||blank('No comparable financial records match.'));
 }
 const topics={Defense:/Armed Services/,Finance:/Financial Services|Banking, Housing/,Healthcare:/Health, Education|Energy and Commerce/,Communications:/Energy and Commerce|Commerce, Science/,Energy:/Energy and (Commerce|Natural Resources)/};
 function overlaps(a){
   const out=[];
   for(const r of a)for(const c of directory[r.slug].committees)if(topics[r.sector]?.test(c))out.push({...r,committee:c});
   return out;
 }
 function committees(){
   const a=overlaps(rows);
   return hero('Committee overlap','When trading and policy intersect','Selected industry matches against 119th Congress committee assignments. They may involve family holdings. This screen does not establish an assignment on the trade date, a conflict or misconduct.')+
   `<details><summary>Which industries are matched?</summary><p>Armed Services → defense. House Financial Services and Senate Banking → finance. House Energy and Commerce → health, communications and energy. Senate Health, Commerce and Energy committees → their corresponding topics. Only selected, classified symbols qualify.</p></details>`+
   (paged(by(a,r=>r.slug+'|'+r.committee+'|'+r.sector),([,l])=>`<article class="ts-policy">${nameplate(l[0])}<div><small>${e(l[0].committee)}</small><h3>${e(l[0].sector)} · ${unique(l,'symbol')} symbols</h3>${by(l,'symbol').slice(0,5).map(([s])=>link(s)).join(' &nbsp; ')}</div>${rowButton(l,l.length+' trades',l[0].name)}</article>`)||blank());
 }
 function parties(){
   const sides=['D','R'].map(p=>rows.filter(r=>r.party===p));
   const common=by(rows.filter(r=>r.party==='D'||r.party==='R'),'symbol').filter(([,l])=>unique(l,'party')===2);
   return hero('Across the aisle','Two parties, one market','Totals reflect matched records only. The number of filers differs by party. Independents are excluded here.')+
   '<div class="ts-pair">'+sides.map((a,i)=>`<article class="ts-side ${i?'ts-red':''}"><h3 class="cw-${i?'R':'D'}">${i?'Republicans':'Democrats'}</h3><strong class="ts-value">${num(a.length)}</strong><p>${unique(a,'slug')} filers · ${(a.length/(unique(a,'slug')||1)).toFixed(1)} per filer</p><p>${money(total(a,'low'))} – ${money(total(a,'high'))} reported volume</p>
   ${[['Most bought',buys(a)],['Most sold',sales(a)],['Top industries',a.filter(t=>t.sector!=='Unclassified')]].map(([k,l],j)=>`<h3>${k}</h3>${by(l,j===2?'sector':'symbol').slice(0,3).map(([s,r])=>`<div class="ts-flex">${j===2?e(s):link(s)}<b>${num(r.length)}</b></div>${meter(100*r.length/l.length,i?colors[3]:colors[1])}`).join('')||'—'}`).join('')}</article>`).join('')+'</div><h3>Stocks reported by both parties</h3>'+
   (common.slice(0,10).map(([s,l])=>`<div class="ts-line">${link(s)}<div class="ts-split">${['D','R'].map(p=>{const n=l.filter(t=>t.party===p).length;return `<i style="flex:${n}"></i>`}).join('')}</div>${rowButton(l,'D '+l.filter(t=>t.party==='D').length+' · R '+l.filter(t=>t.party==='R').length,s)}</div>`).join('')||blank());
 }
 function calendar(){
   const k=settings.clock==='Trade date'?'date':'filed';
   const months=[...new Set(rows.map(t=>t[k].slice(0,7)))].sort().reverse();
   if(!months.length)return blank();
   if(!months.includes(settings.month))settings.month=months[0];
   const m=settings.month,first=new Date(m+'-01T00:00:00Z');
   const start=first.getUTCDay(),count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
   const a=rows.filter(t=>t[k].startsWith(m)),map=new Map(by(a,k)),max=Math.max(...[...map.values()].map(l=>l.length));
   const name=first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
   return hero('Activity calendar',name,num(a.length)+' disclosures · Brighter cells mark busier days. Select a day to read its filings.',`<div class="ts-flex">${select('clock','Show',['Trade date','Filing date'],settings.clock)}${select('month','Active month',months,m)}</div>`)+
   '<div class="ts-cal">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(n=>'<span>'+n+'</span>').join('')+'<i></i>'.repeat(start)+Array.from({length:count},(_,i)=>{
     const d=m+'-'+String(i+1).padStart(2,'0'),l=map.get(d)||[];
     return `<button aria-label="${day(d)}, ${l.length} disclosures" ${l.length?'data-group="'+(groups.push([l,day(d)])-1)+'"':'disabled'} style="--depth:${.08+.62*Math.sqrt(l.length/max)}"><span>${i+1}</span><b>${l.length||'·'}</b></button>`;
   }).join('')+'</div>';
 }
 function patterns(){
   const cards=[];
   for(const [kind,subset] of [['buy',buys(rows)],['sell',sales(rows)]]){
     const hits=[];
     for(const [s,l] of by(subset,'symbol')){
       const a=[...l].sort((a,b)=>a.date.localeCompare(b.date));let i=0,best=0,window=[];
       for(let j=0;j<a.length;j++){
         while(delta(a[j].date,a[i].date)>6)i++;
         const slice=a.slice(i,j+1),n=unique(slice,'slug');
         if(n>=Math.max(3,best)){best=n;window=slice}
       }
       if(best)hits.push({s,best,window});
     }
     for(const {s,best,window:w} of hits.sort((a,b)=>b.best-a.best).slice(0,3))cards.push([kind==='buy'?'Purchase cluster':'Sale cluster',best+' filers · '+s,day(w[0].date)+' to '+day(w.at(-1).date),w]);
   }
   const bulk=by(sales(rows),r=>r.slug+r.date).filter(([,l])=>unique(l,'symbol')>=4).sort((a,b)=>unique(b[1],'symbol')-unique(a[1],'symbol'))[0];
   if(bulk){const l=bulk[1];cards.push(['Multiple sales',unique(l,'symbol')+' symbols',l[0].name+' · '+day(l[0].date),l])}
   const joint=by(overlaps(rows),t=>t.committee+'|'+t.symbol).filter(([,l])=>unique(l,'slug')>=2).sort((a,b)=>unique(b[1],'slug')-unique(a[1],'slug'))[0];
   if(joint){const l=joint[1];cards.push(['Shared assignment',unique(l,'slug')+' filers · '+l[0].symbol,l[0].committee,l])}
   const spikes=[];
   for(const [,l] of by(buys(rows),'slug')){
     const a=[...l].sort((a,b)=>a.date.localeCompare(b.date));
     for(let j=0;j<a.length;j++){
       const prev=a.slice(0,j).filter(t=>t.date<a[j].date).map(t=>t.high).sort((a,b)=>a-b);
       if(prev.length>=5&&a[j].low>prev[Math.floor(prev.length/2)]*3)spikes.push(a[j]);
     }
   }
   if(spikes.length)cards.push(['Above prior purchase ranges',num(spikes.length)+' purchases','Minimum over 3× the median upper bound of at least five earlier purchases by that filer.',spikes]);
   for(const [sector,l] of by(rows.filter(t=>t.sector!=='Unclassified'),'sector')){
     const months=new Map(by(l,r=>r.date.slice(0,7)));
     for(const [m,v] of months){
       const prev=months.get(shift(m+'-01',-1).slice(0,7));
       if(prev?.length>=5&&v.length>=2*prev.length){cards.push(['Industry increase',sector+' · '+m,v.length+' transactions, up from '+prev.length+' in the prior month.',v]);break}
     }
   }
   return hero('Notable patterns','What stands out?','Clusters require three or more filers within seven calendar days. These are descriptive patterns in the selected records. No coordination or misconduct is implied.')+
   '<div class="ts-cards">'+(cards.map(([k,t,d,a],i)=>`<article style="--accent:${colors[i%5]}"><small>${e(k)}</small><h3>${e(t)}</h3><p>${e(d)}</p>${rowButton(a,'See records',k)}</article>`).join('')||blank('No patterns meet the published thresholds in this selection.'))+'</div>';
 }
 function insights(){
   const cards=[];
   function top(a,label,k='symbol'){const t=by(a,k)[0];if(t)cards.push([label,t[0],num(t[1].length)+' of '+num(a.length)+' matching records',t[1],t[1].length/a.length])}
   top(buys(rows),'Most purchased symbol');top(sales(rows),'Most sold symbol');top(rows,'Most active filer','name');
   top(rows.filter(t=>t.sector!=='Unclassified'),'Most frequent classified industry','sector');
   const known=rows.filter(t=>t.owner!=='Unknown'),sp=known.filter(t=>t.owner==='Spouse');
   if(known.length)cards.push(['Spouse reported as owner',(100*sp.length/known.length).toFixed(1)+'%',sp.length+' of '+known.length+' with a known owner',sp,sp.length/known.length]);
   const fast=by(rows,'name').filter(([,l])=>l.length>=5).map(([n,l])=>[n,l,l.reduce((s,t)=>s+delta(t.filed,t.date),0)/l.length]).sort((a,b)=>a[2]-b[2])[0];
   if(fast)cards.push(['Shortest average filing delay',fast[0],fast[2].toFixed(1)+' days across '+fast[1].length+' records (minimum 5)',fast[1],null]);
   art=cards;
   return hero('Data stories','Insights from the archive','Every card reflects your current filters. Download a square graphic or open the underlying records.')+'<div class="ts-cards">'+(cards.map(([label,value,caption,l,f],i)=>`<article class="ts-story" style="--accent:${colors[i%5]}"><small>${label}</small><h3>${e(value)}</h3><p>${e(caption)}</p>${f===null?'':meter(100*f,colors[i%5])}<div class="ts-flex"><button data-export="${i}">Save PNG ↓</button>${l.length?rowButton(l,'Records',label):''}</div></article>`).join('')||blank())+'</div>';
 }
 function download(i){
   const [label,value,caption,,fraction]=art[i],c=document.createElement('canvas');c.width=c.height=1080;
   const ctx=c.getContext('2d'),accent=colors[i%5];
   const g=ctx.createLinearGradient(0,0,1080,1080);g.addColorStop(0,'#1b3353');g.addColorStop(1,'#090f1e');ctx.fillStyle=g;ctx.fillRect(0,0,1080,1080);
   ctx.strokeStyle=accent+'40';ctx.lineWidth=2;
   for(let j=0;j<15;j++){ctx.beginPath();ctx.arc(1030,0,160+j*21,0,Math.PI*2);ctx.stroke()}
   const line=(text,y,size,color,font='sans-serif')=>{ctx.fillStyle=color;ctx.font='bold '+size+'px '+font;ctx.fillText(text,75,y,930)};
   line('THE ELECTION STANDARD',113,36,'white');line('CONGRESSIONAL TRADING    /    FILTERED ARCHIVE',208,24,accent);
   line(label,360,51,'white','Georgia');line(value,514,110,accent,'Georgia');line(caption,620,39,'white');
   if(fraction!==null){ctx.fillStyle='#2a405b';ctx.fillRect(75,702,930,18);ctx.fillStyle=accent;ctx.fillRect(75,702,930*fraction,18)}
   const filters=[...new FormData(form)].filter(([,v])=>v).map(([k,v])=>k+' '+v).join(' · ');
   line(filters||'All available disclosures',800,26,'#b9c9e1');
   line(num(rows.length)+' records in selection · Partial coverage · Latest archive filing '+latest,880,25,'#b9c9e1');
   line('theelectionstandard.com/congressional-trading',990,33,accent);
   const a=document.createElement('a');a.href=c.toDataURL();a.download='trading-insight-'+i+'.png';a.click();
 }
 const source='<a href="https://github.com/Johnbrick123/sp500-data">Historical adjusted prices · source & limitations ↗</a>';
 function prices(){
   if(!pending)pending=fetch('/trade-indexed.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{market=v}).catch(()=>{err=true}).finally(()=>{if(tab==='Replay'||ticker)draw()});
   return blank(err?'The historical series could not load. Refresh to retry.':'Loading historical prices…');
 }
 function priceChart(a){
   if(!market)return prices();
   if(!Object.hasOwn(market.series,ticker))return blank('No continuous adjusted series for this symbol in the historical sample.');
   const values=market.series[ticker],dates=market.dates;
   const marks=a.map(t=>[dates.indexOf(t.date),t.action==='Purchase'?colors[0]:t.action==='Sale'?colors[3]:colors[2]]).filter(([i])=>i>=0);
   return `<article class="ts-hist"><div class="ts-flex"><h3>Adjusted price index</h3><b>${formatPct(values.at(-1)/values[0]-1)}</b></div>${graph(values,marks)}<div class="ts-flex"><small>${dates[0]} · 100</small><small>${dates.at(-1)} · ${values.at(-1).toFixed(2)}</small></div><p>Trade dates · <b class="cw-Purchase">Buy</b> / <b class="cw-Sale">Sale</b> / Exchange (gold). ${marks.length} matching markers. Same-day markers can overlap. Indexed to 100, not a dollar quote.</p>${source}</article>`;
 }
 function simulator(){
   const title=hero('Historical simulation','Follow the filings','Replay a hypothetical portfolio using only the disclosure dates in this archive. This model does not measure a member’s actual returns.');
   if(!market)return title+prices();
   const d=market.dates,amount=settings.budget;
   const members=by(buys(rows),'name').map(([n])=>n).sort();
   const list=['All members','Democratic filers','Republican filers',...members];
   if(!list.includes(settings.group))settings.group=list[0];
   const calc=k=>replay(rows.filter(r=>k===list[0]|| (k===list[1]?r.party==='D':k===list[2]?r.party==='R':k===r.name)),market,amount);
   const x=calc(settings.group);
   const end=a=>money(Math.round(a.at(-1)));
   return title+`<div class="ts-flex">${select('group','Follow',list,settings.group)}${select('budget','Starting dollars',[1000,5000,10000,25000,50000],amount)}</div>`+
   (x.covered?`<article class="ts-hist"><div class="ts-flex"><div><small>Hypothetical ending value</small><strong class="ts-value">${end(x.path)}</strong></div><div><small>Matched SPY investment</small><strong class="ts-value">${end(x.base)}</strong></div></div>${graph(x.path)}<div class="ts-flex"><small>${d[0]}</small><small>${d.at(-1)}</small></div><p>${num(x.covered)} of ${num(x.possible)} purchase records in this filing window have usable prices. Portfolio change ${formatPct(x.path.at(-1)/amount-1)}.</p></article>`:
   blank('No eligible purchases for this selection. Check the date and transaction filters.'))+
   list.slice(0,3).map(k=>{const r=calc(k);return `<div class="ts-line"><b>${k}</b><span>${r.covered} matched</span><strong>${r.covered?end(r.path):'—'}</strong></div>`}).join('')+
   `<p>Fixed historical window ${d[0]} through ${d.at(-1)}. The model divides cash equally across all matched purchase disclosures in hindsight and buys fractional shares at the next trading day’s adjusted close. Each position is held to the end. SPY tracks the S&P 500 and uses the same entry dates. Sales, taxes, fees and interest are excluded. Missing and incomplete series are omitted, which can bias results. This is an illustration, not a real-time strategy.</p>${source}`;
 }
 function watch(){
   const ids=Object.keys(saved);
   const selected=rows.filter(t=>saved[t.slug]||saved[t.symbol]);
   const news=selected.filter(t=>[t.slug,t.symbol].some(k=>saved[k]&&Date.parse(t.filed)>Date.parse(saved[k])));
   if(selected.length)showLedger(selected,'Following');
   return hero('On this device','Your watchlist','Stars follow members and stocks in this browser. New counts use filing dates after you followed or marked the list read.')+
     (memory?blank('Browser storage is unavailable. Changes are temporary.'):'')+
     `<div class="ts-line"><b>${ids.length} followed</b>${news.length?rowButton(news,num(news.length)+' new','New filings'):'No new filings'}<button data-read>Mark read</button></div>`+
     (ids.length?ids.map(id=>`<div class="ts-line">${Object.hasOwn(directory,id)?nameplate({...directory[id],slug:id}):link(id)}<span>${selected.filter(t=>t.slug===id||t.symbol===id).length} trades</span>${star(id)}</div>`).join(''):blank('Start with a star below, or follow a filer in Rankings.'))+
     '<h3>Frequently traded symbols</h3><div class="ts-picks">'+by(rows,'symbol').slice(0,8).map(([s])=>`<div>${link(s)}${star(s)}</div>`).join('')+'</div>';
 }
 function persist(){try{localStorage.setItem('tes.follow.v1',JSON.stringify(saved))}catch{memory=true}}
 function showLedger(a,title){
   ledger.hidden=false;refine(a,title);
   if(!ledger.querySelector('[data-back]'))ledger.insertAdjacentHTML('afterbegin','<button data-back class="ts-text">↑ Back to view</button>');
 }
 function draw(){
   groups=[];const home=tab==='Overview';
   overview.hidden=!home;ledger.hidden=!home;body.hidden=home;
   ledger.querySelector('[data-back]')?.remove();
   ledger.querySelector('select').hidden=!home;
   nav.querySelectorAll('a').forEach(a=>{if(a.dataset.page===tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
   const render={Heatmap:heat,Companies:companiesView,Rankings:ranking,'PACs & stocks':funding,Committees:committees,Parties:parties,Calendar:calendar,Patterns:patterns,Insights:insights,Replay:simulator,Watchlist:watch};
   body.innerHTML=home?'':render[tab]();
   if(!home)body.insertAdjacentHTML('beforeend','<p class="ts-note">Partial archive · Counts are distinct reported entries, including household trades. <a href="/candidates/data-status">Profile coverage ↗</a></p>');
 }
 app.addEventListener('click',ev=>{
   const el=ev.target.closest('button,a');if(!el)return;
   const d=el.dataset;
   if(d.page||d.company){if(ev.metaKey||ev.ctrlKey||ev.shiftKey)return;ev.preventDefault();go(d.page||'Companies',d.company||'')}
   else if(d.group!=null){showLedger(...groups[+d.group]);ledger.scrollIntoView({block:'start'})}
   else if(d.back!=null){body.scrollIntoView({block:'start'})}
   else if(d.more!=null){limit+=40;draw()}
   else if(d.export!=null)download(+d.export);
   else if(d.star){
     if(saved[d.star])delete saved[d.star];else saved[d.star]=latest;
     persist();draw();
   }else if(d.read!=null){for(const id in saved)saved[id]=latest;persist();draw()}
 });
 body.addEventListener('change',ev=>{
   const k=ev.target.dataset.setting;if(!k)return;
   settings[k]=k==='budget'?Number(ev.target.value):ev.target.value;limit=24;draw();
   body.querySelector('[data-setting="'+k+'"]')?.focus({preventScroll:true});
 });
 return {isFunding:()=>tab==="PACs & stocks",update(a){rows=a;draw()}};
}
