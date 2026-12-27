// Assemble the front page only after articles, research and financial disclosures are ready.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
const json=name=>JSON.parse(read('dist/'+name+'.json','utf8'));
const data=k=>json('data/'+k);
const states=data('states'), profiles=data('overview/profiles'), governors=data('current-governors');
const {directory,rows}=json('trades'),members=Object.entries(directory);
const {races,retrievedAt}=data('ap-midterms-2026');
const source=read('dist/index.html','utf8');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const slug=s=>s.toLowerCase().replaceAll(' ','-');
const section=(start,end)=>{let a=source.indexOf(start),b=source.indexOf(end,a+1);if(a<0||b<0)throw Error('Missing home section '+start);return source.slice(a,b)};
const latest='<section class="home-section" aria-labelledby="latest-heading">';
const guide='<section class="home-section home-guide"';
const tools='<section class="home-section" aria-labelledby="explore-heading">';
const news=section(latest,guide);
const card=/<article class="editorial-card news-card [\s\S]*?<\/article>/g;
const stories=[...news.matchAll(card)].map(([s])=>s.replace(/<span>([^<]+)<\/span><span>\1<\/span>/,'<span>$1</span>'));
const lead=stories[0],headline=lead.match(/<h3><a href="([^"]+)">([^<]+)</);
const year=2027;
const {flags}=JSON.parse(read('content/home-flags.json','utf8'));
const urls={
 KY:'https://mercercountyclerk.ky.gov/elections/',
 MS:'https://www.sos.ms.gov/content/documents/elections/2027%20Elections%20Calendar%20revised%20and%20final.pdf',
 MN:'https://www.sos.mn.gov/election-administration-campaigns/elections-calendar/',
 LA:'https://www.sos.la.gov/elections-voting/election-dates',
 MN03:'https://www.startribune.com/kelly-morrison-house-seat-special-election/601950668'
};
const gov=data('governor/2023'),mn=data('congress/senate-2024')['27'].find(r=>!r.special);
const house=races.filter(r=>r.office==='U.S. House');
const mn3=house.find(r=>r.district==='MN-03').returns;
const calendar=[
 ['21','Governor','KY',gov['21'],'Andy Beshear','D',['05-18 Primary','11-02 General']],
 ['28','Governor','MS',gov['28'],'Tate Reeves','R',['08-03 Primary','08-31 Primary runoff*','11-02 General','11-30 General runoff*']],
 ['27','U.S. Senate','MN',mn,'Amy Klobuchar','D',['08-10 Special primary','11-02 Special election']],
 ['22','Governor','LA',gov['22'],'Jeff Landry','R',['10-09 Open primary','11-20 Runoff*']],
 ['27','U.S. House · 03','MN03',mn3,'Kelly Morrison','D',[]]
];
const ids=calendar.map(r=>r[0]);
const label=s=>`<span class="ed-label">${s}</span>`;
const heading=(k,h,url,link)=>`<div class="ed-heading"><div>${label(k)}<h2>${h}</h2></div>${url?`<a href="${url}">${link} ↗</a>`:''}</div>`;
const art=(v,body)=>`<svg viewBox="${v}" aria-hidden="true" focusable="false">${body}</svg>`;
const mapBox='-72 0 1050 630';
const definitions=art('0 0 1 1','<defs>'+Object.entries(states).map(([k,v])=>`<path id="ed-state-${k}" d="${v[2]}"/>`).join('')+'</defs>');
const use=(k,fill)=>`<use href="#ed-state-${k}" fill="${fill}"/>`;
const outlines=Object.keys(states).map(k=>use(k,ids.includes(k)?'url(#ed-gold)':'url(#ed-sea)')).join('');
const pins=[['MN',531,141,419,97,'Minnesota','Senate + House'],['KY',686,326,783,274,'Kentucky','Governor'],['MS',611,433,749,458,'Mississippi','Governor'],['LA',568,484,422,551,'Louisiana','Governor']];
const national=art(mapBox,`<defs><linearGradient id="ed-gold" x2="0.6" y2="1"><stop stop-color="#ffe6a2"/><stop offset="1" stop-color="#ec994d"/></linearGradient><linearGradient id="ed-sea" x2="0.25" y2="1"><stop stop-color="#385684"/><stop offset="1" stop-color="#1e3358"/></linearGradient></defs>
<g stroke="#7a98c2" stroke-width="1.45">${outlines}</g>`+pins.map(([key,x,y,X,Y,name,office],i)=>{
 const left=X<x;
 return `<a href="#race-${key}" style="--delay:${240+i*135}ms" aria-label="${name} elections"><path pathLength="1" d="M${x} ${y} L${X} ${Y}h${left?-24:24}" fill="none" stroke="#f6d898" stroke-width="2"/><circle cx="${x}" cy="${y}" r="15" fill="#f9dd80" opacity=".45"/><circle cx="${x}" cy="${y}" r="7" stroke="white" stroke-width="3" fill="#172749"/><g transform="translate(${left?X-187:X},${Y-39})"><rect width="187" height="78" rx="10" fill="#0d182d" stroke="#8e96a6"/><text x="93" y="33" text-anchor="middle" font-size="26" fill="white" font-weight="650">${name}</text><text x="93" y="61" fill="#ffdc95" text-anchor="middle" font-size="21">${office}</text></g></a>`
}).join('')).replace('aria-hidden="true"','aria-label="States with featured elections"');
const counts={};
for(const [,,,symbol,action] of rows){
 if(!Object.hasOwn(counts,symbol)) counts[symbol]={symbol,b:0,s:0,n:0};
 const c=counts[symbol];c.n++;if(action==='Sale')c.s++;if(action==='Purchase')c.b++;
}
const top=Object.values(counts).sort((a,b)=>b.n-a.n).slice(0,12);
const heat=`<div class="ed-heat">${top.map(({symbol,n,b,s})=>`<a href="/congressional-trading?stock=${encodeURIComponent(symbol)}" style="--t:${b>s?'28,157,137':s>b?'202,55,84':'80,107,145'};--a:${.32+Math.abs(b-s)/n}">${esc(symbol)}<small>${n} trades</small></a>`).join('')}</div><small>Most reported symbols · Teal for more buys, rose for more sales</small>`;
const margin=([r,d,t])=>100*(d-r)/t;
const prev=data('2004-21').rows, now=data('2024-21');
const original=new Map(prev.map(([id,,...v])=>[id,margin(v)]));
const shade=v=>v>0?'#62acff':'#ff7882';
const county=art('0 10 760 414',now.rows.map(([id,,...v])=>`<path d="${now.paths[id]}" stroke="#0e1a2c" stroke-width=".9" fill="${shade(margin(v))}" data-early="${shade(original.get(id))}" data-late="${shade(margin(v))}"/>`).join(''));
const returns=house.filter(r=>r.returns?.total&&r.returns.candidates.length>1).map(({returns:t,district})=>{
 const v=t.candidates.map(c=>c[1]).sort((a,b)=>b-a);return [district,100*(v[0]-v[1])/t.total];
}).sort((a,b)=>a[1]-b[1]);
const [close,gap]=returns[0];
// Feature a close finish from the same snapshot as the results dashboard.
const finish=house.find(r=>r.district===close);
const leaders=[...finish.returns.candidates].sort((a,b)=>b[1]-a[1]).slice(0,2);
const marginVotes=leaders[0][1]-leaders[1][1];
const resultURL='/midterms?office=U.S.+House&amp;state='+finish.state+'&amp;district='+close;
const score=`<a class="ed-score" href="${resultURL}">
 <span class="ed-score-head"><span>U.S. House · ${esc(close)}</span><span>2026 ↗</span></span>
 ${leaders.map(([name,n])=>{
  const party=finish.returns.parties?.[name];
  const color=({dem:'#74b9ff',rep:'#ff8494'})[party]||'#d7e2ee';
  return `<span class="ed-runner" style="--c:${color}"><span>${esc(name)}${party==='dem'?' (D)':party==='rep'?' (R)':''}</span><b>${n.toLocaleString('en-US')}</b></span>`
 }).join('')}
 <span class="ed-split" aria-hidden="true">${leaders.map(([name,n])=>`<i style="width:${100*n/finish.returns.total}%;background:${({dem:'#74b9ff',rep:'#ff8494'})[finish.returns.parties?.[name]]||'#d7e2ee'}"></i>`).join('')}</span>
 <span class="ed-gap">${gap.toFixed(2)} percentage points apart</span>
 <small>Reported totals · ${esc(finish.returns.date||retrievedAt.slice(0,10))}</small>
</a>`;
const slides=[
 ['2027 election outlook','Four states.<br><em>Five races.</em>','Three governor’s offices and two seats in Congress. Track the 2027 elections in Kentucky, Mississippi, Louisiana and Minnesota.','#races','See the races',national],
 ['2026 election results',`Just <em><span data-tally="${marginVotes}">${marginVotes.toLocaleString('en-US')}</span><br>votes.</em>`,`That’s all that separated the top two candidates in ${esc(close)}. How close was the race in your district?`,'/midterms?office=U.S.+House','Explore results',score],
 ['Congressional trading','Inside the<br><em>trade ledger.</em>',`Explore ${rows.length.toLocaleString('en-US')} disclosures. See which stocks members of Congress and their households reported buying and selling.`,'/congressional-trading','Explore trades',heat],
 ['County shifts · Kentucky','From blue<br><em>to red.</em>','Elliott County went from a 40-point Democratic lead in 2004 to a 62-point Republican lead in 2024. See how other counties moved.','/insights/political-shifts/','Explore the shifts',`<div class="ed-ky">${county}<small>Presidential winners · Blue Democratic / Red Republican</small><button type="button" data-ky="early" aria-pressed="false">2004</button><button type="button" data-ky="late" aria-pressed="true">2024</button></div>`],
 ['From the newsroom',headline[2],lead.match(/<p[^>]*>(.*?)<\/p>/)?.[1]||'',headline[1],'Read the story',lead.match(/<img [^>]+>/)[0].replace('loading="lazy"','loading="lazy" class="ed-cover"')]
];
const hero=`<section class="ed-hero" aria-label="Featured coverage" aria-roledescription="carousel">
<h1 class="ed-sr">U.S. election results, upcoming races and political analysis</h1>
${slides.map(([k,t,d,url,button,visual],i)=>`<div class="ed-slide" ${i?'hidden':''}><div class="ed-copy">${label(k)}<h2>${t}</h2><p>${d}</p><div><a class="ed-primary" href="${url}">${button} <span>→</span></a> ${visual===score?'<a class="ed-results" href="/presidential/2024">Presidential maps ↗</a>':'<a class="ed-results" href="/midterms">2026 results ↗</a>'}</div></div><div class="ed-art">${visual}</div></div>`).join('')}
<div class="ed-rail"><button type="button" id="ed-motion" aria-label="Pause featured coverage">Ⅱ</button>${['Election watch','Results','Stock trades','County shifts','Newsroom'].map((s,i)=>`<button type="button" data-slide="${i}" aria-label="${s}" aria-pressed="${!i}"><small>0${i+1}</small><span class="ed-wide">${s}</span><span class="ed-short">${['Races','Results','Trades','Shifts','News'][i]}</span></button>`).join('')}</div></section>`;
const blue='#69acff',red='#ff808c',other='#bdc7dc';
function seats(chamber,size){
 const people=members.map(([,m])=>m).filter(m=>m.chamber===chamber);
 const d=people.filter(m=>m.party==='D').length,r=people.filter(m=>m.party==='R').length;
 const points=[];
 const senate=size===100;
 if(senate){
  for(const [i,n] of [14,17,20,23,26].entries())for(let j=0;j<n;j++){
   const a=Math.PI*j/(n-1);points.push([a,100-(42+i*13)*Math.cos(a),98-(42+i*13)*Math.sin(a)]);
  }
  points.sort((a,b)=>a[0]-b[0]);
 }else for(let i=0;i<size;i++)points.push([i,8+(i/15|0)*6.55,i%15*6.4+6]);
 return [art('0 0 200 105',points.map(([,x,y],i)=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${senate?4.4:2.4}" fill="${i<d?blue:i>=size-r?red:i<people.length-r?other:'#404e67'}"/>`).join('')),d,r,people.length-size?size-people.length+' unlisted':''];
}
const parties=arr=>['D','R'].map(k=>arr.filter(p=>p===k).length);
const governorMap=art(mapBox,Object.entries(states).map(([id,[abbr]])=>use(id,({D:blue,R:red})[governors[abbr]?.party]||other)).join(''));
const chamberParties=Object.values(profiles).flatMap(p=>Object.values(p.government?.chambers||{}).map(([d,r,i,o])=>d>r+i+o?'D':r>d+i+o?'R':'O'));
const [ld,lr]=parties(chamberParties);
const bars=art('0 0 200 105',[[ld,blue],[lr,red],[chamberParties.length-ld-lr,other]].map(([n,c],i)=>`<rect x="0" y="${i*32+12}" width="200" height="16" rx="4" fill="#273852"/><rect x="0" y="${i*32+12}" width="${n*2}" height="16" rx="4" fill="${c}"/>`).join(''));
const court=art('0 0 200 105','<path d="M6 34L100 4 194 34Z M10 40H190 M14 90H186 M4 99H196" fill="#354665" stroke="#bfcfe7" stroke-width="4"/>'+Array.from({length:9},(_,i)=>`<path d="M${20+20*i} 47v37" stroke="#d6e1f5" stroke-width="10"/>`).join('')+'<circle cx="100" cy="22" r="6" fill="#ffdb98"/>');
const nDate=JSON.parse(read('content/national-profiles.json','utf8')).asOf;
const gDate=Object.values(governors).map(g=>g.verifiedDate).sort().at(-1);
const power=`<section class="ed-block">${heading('Government at a glance','Balance of power','/midterms','2026 results')}
<div class="ed-power">${[
 ['U.S. Senate','/candidates',nDate,...seats('Senate',100)],
 ['U.S. House','/candidates',nDate,...seats('House',435)],
 ['Governors','/states',gDate,governorMap,...parties(Object.values(governors).map(m=>m.party))],
 ['State chambers','/legislature','2025 archive',bars,ld,lr],
 ['Supreme Court','https://www.supremecourt.gov/about/biographies.aspx','Official biographies',court]
].map(([title,url,date,graphic,d,r,note])=>`<a href="${url}"><strong>${title} ↗</strong>${graphic}<div>${d==null?'9 justices':`<b>${d} D</b> · <b>${r} R</b>`}</div><small>${note?note+' · ':''}${date}</small></a>`).join('')}</div>
<p class="ed-note">Party counts from the dates shown. Gray marks independents, unlisted seats or chambers without a party majority. <a href="/candidates/data-status">Roster coverage ↗</a></p></section>`;
function raceCard([code,office,key,race,winner,party,dates]){
 const [abbr,name,d]=states[code],prior=key==='MN03'?2026:key==='MN'?2024:2023;
 const votes=race.candidates.map(c=>c.length===2?c[1]:c[3]).sort((a,b)=>b-a);
 if(!votes.every(Number.isFinite)||!(race.total>0))throw Error('Invalid prior returns for '+key);
 const gap=(100*(votes[0]-votes[1])/race.total).toFixed(1);
 const profile=members.find(([,m])=>m.name===winner)?.[1];
 const photo=office==='Governor'?governors[abbr].image.replace('./','/'):profile?.photo?'/images/candidates/'+profile.photo+'.webp':'';
 const path=key==='MN03'?'/midterms?office=U.S.+House&amp;state=MN':key==='MN'?'/senate/2024/minnesota':'/governor/2023/'+slug(name);
 return `<article class="ed-race" id="race-${key}" data-state="${abbr}" style="--party:${party==='D'?blue:red}">
 <div class="ed-flag">${art('0 0 120 74',`<path d="${d}" fill="currentColor"/>`)}<small><img width="24" src="data:image/png;base64,${flags[abbr]}" alt="">${office}</small><h3>${name}</h3></div>
 <div class="ed-date" data-pending="${dates.length===0}">${dates.length?'2027 calendar':'Date pending'}</div>
 <div class="ed-winner">${photo?`<img src="${esc(photo)}" width="36" height="36" loading="lazy" alt="">`:''}<div><small>${prior} winner · ${party} +${gap} pts</small>${winner}</div></div>
 <details><summary>Race details</summary><div>${dates.map(s=>`<p><time datetime="${year}-${s.slice(0,5)}">${s.slice(0,5).replace('-','/')}</time> ${s.slice(6)}</p>`).join('')||'<p>Special election expected in 2027. The date has yet to be confirmed.</p>'}${office==='Governor'?'<a href="https://www.cookpolitical.com/analysis/governors/three-2027-governors-races-start-lean-republican">Cook Political Report · Lean Republican (Dec 2026) ↗</a>':''}<a href="${path}">Prior results ↗</a><a href="${urls[key]}">${dates.length?'Election calendar':'Vacancy coverage'} ↗</a></div></details></article>`
}
const racesBlock=`<section id="races" class="ed-block">${heading('2027 calendar · Federal and governor','Upcoming elections','/presidential/2024','Election archive')}
<div class="ed-races">${calendar.map(raceCard).join('')}</div><p class="ed-note">* Runoff only if required. Photos show previous winners. Select race details for dates and sources. Calendar checked Dec 26, 2026.</p></section>`;
const report=`<section class="ed-block ed-news">${heading('The newsroom','Original reporting &amp; analysis','/news','All stories')}<div class="ed-stories">${stories.join('')}</div></section>`;
const finance=data('candidate-research/compare').filter(m=>(/^(2026|2025-.* to 2026-)/.test(m.period))&&/^\$[\d,.]+$/.test(m.receipts));
const amount=m=>Number(m.receipts.replace(/[$,]/g,''));
const leader=finance.sort((a,b)=>amount(b)-amount(a))[0];
const orderedPAC=members.filter(([,m])=>m.pac?.net!=null).sort((a,b)=>a[1].pac.net-b[1].pac.net);
const low=orderedPAC[0][1];
const years=[2004,2008,2012,2016,2020,2024];
const votes=years.map(y=>data(y+'-state'));
const metrics=Object.entries(states).filter(([id])=>votes.every(v=>v[id]?.[2])).map(([id,[abbr,name]])=>{
 const margins=votes.map(v=>margin(v[id]));
 return {id,name,abbr,margins,slug:slug(name)};
}).sort((a,b)=>a.name.localeCompare(b.name));
const shiftList=metrics.map(m=>[m.name,Math.abs(m.margins[5]-m.margins[0])]).sort((a,b)=>b[1]-a[1]);
let flips=0,matched=0,toD=0,toR=0;
for(const {id} of metrics){
 const old=new Map(data('2020-'+id).rows.filter(r=>r[4]).map(([k,,r,d])=>[k,Math.sign(d-r)]));
 for(const [k,,r,d,t] of data('2024-'+id).rows)if(t&&old.get(k)&&r!==d){matched++;if(old.get(k)!==Math.sign(d-r)){flips++;if(d>r)toD++;else toR++}}
}
const charts=[
 ['Largest shifts',shiftList.slice(0,4).map(r=>r[1])],
 ['Closest reported margins',returns.slice(0,4).map(r=>r[1])],
 ['Disclosure counts',top.slice(0,4).map(c=>c.n)],
 ['Campaign receipts',finance.slice(0,4).map(amount)],
 ['Areas flipping by direction',[toD,toR]],
 ['Net PAC receipts',orderedPAC.slice(0,4).map(([,m])=>m.pac.net)]
];
function spark(i){
 const [title,values]=charts[i],max=Math.max(...values,1e-3);
 const w=76/values.length;
 return art('0 0 76 48',values.map((v,j)=>{
   const h=(42*v/max).toFixed(2);
   return `<rect x="${w*j}" y="${46-h}" width="${w-4}" height="${h}" rx="2" fill="${i===4?(j===0?blue:red):'currentColor'}" opacity="${i===4?1:1-j*.16}"/>`;
 }).join('')).replace('focusable="false">','focusable="false"><title>'+title+'</title>');
}
const pulse=`<section class="ed-block">${heading('Six findings from the archive','America’s political pulse','/insights/','Election Insights')}<div class="ed-pulse">${[
 ['Biggest state shift',shiftList[0][0],shiftList[0][1].toFixed(1)+' points · presidential margin, 2004–24','/insights/state-realignments/'],
 ['Closest House margin',close,gap.toFixed(2)+' points · '+returns.length+' races with returns, '+retrievedAt.slice(0,10),'/midterms?office=U.S.+House'],
 ['Most disclosed ticker',top[0].symbol,top[0].n+' entries through '+rows.map(r=>r[0]).sort().at(-1),'/congressional-trading?stock='+encodeURIComponent(top[0].symbol)],
 leader?['Top reported receipts',leader.name,'$'+(amount(leader)/1e6).toFixed(1)+'M · '+leader.period,'/candidates/'+leader.slug]:['Campaign finance','Compare receipts','View reporting periods and totals','/candidates/compare'],
 ['Counties & areas changing sides',flips.toLocaleString('en-US'),matched.toLocaleString('en-US')+' matched areas · President, 2020–24','/compare'],
 ['Lowest net PAC receipts',low.name,'$'+low.pac.net.toLocaleString('en-US')+' · 2026 cycle to '+low.pac.asOf,'/congressional-trading#pacs-stocks']
].map(([k,v,d,url],i)=>`<a href="${url}"><small>${k} ↗</small>${spark(i)}<strong>${esc(v)}</strong><span>${esc(d)}</span></a>`).join('')}</div><p class="ed-note">Bars compare the first four ranked records. The county chart counts shifts to Democrats (blue) and Republicans (red) among matched areas, excluding ties. Reporting windows vary. <a href="/methodology">Methods ↗</a></p></section>`;
const places=metrics.filter(m=>m.id!=='11').map(m=>{
 const list=members.filter(([,v])=>v.state===m.abbr);
 return {...m,gov:governors[m.abbr].name,delegation:list.map(([slug,v])=>[slug,v.name,v.chamber,v.party,v.photo,rows.filter(r=>r[2]===slug).length])};
});
const week=`<section class="ed-block ed-week">${heading('Map of the week','Where the vote moved','/compare','Compare elections')}
<div class="ed-atlas"><div><label for="ed-period">Presidential elections</label><select id="ed-period">${years.slice(0,-1).map(y=>`<option value="${y}">${y} to 2024</option>`).join('')}</select>
<h3 id="ed-caption"></h3><p id="ed-change" aria-live="polite"></p><a id="ed-state-link" href="/presidential/2024">State results ↗</a>
<p class="ed-note">Change in the Democratic–Republican vote margin, in percentage points. The featured comparison changes every Monday.</p></div>
<div><div id="ed-map">${art(mapBox,metrics.map(m=>`<a href="/presidential/2024/${m.slug}" aria-label="${m.name}" data-code="${m.id}">${use(m.id,'#526995')}</a>`).join('')).replace('aria-hidden="true"','aria-label="Presidential margin changes"')}</div>
<div class="ed-key">More Republican <i></i> More Democratic</div></div></div></section>`;
const explore=`<section class="ed-block ed-places">${heading('Your delegation','Explore your state','/states','All states')}
<label for="ed-state">Choose a state</label><select id="ed-state">${places.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}</select><div id="ed-local"></div><p class="ed-note">Governor snapshot ${gDate} · Congressional roster ${nDate}. Open a profile for campaign receipts and disclosures.</p></section>`;
const archives=section(tools,latest);
const insight=section('<section class="home-section research-home"',tools);
const payload=JSON.stringify({places,dc:metrics.find(m=>m.id==='11'),years}).replaceAll('<','\\u003c');
const assembled=`<div class="ed-page"><div class="ed-defs">${definitions}</div>${hero+power+racesBlock+report+pulse+week+explore}</div>
<script id="ed-data" type="application/json">${payload}</script>${insight+archives}`;
const html=source.replace(section('<section class="home-hero">',guide),()=>assembled)
 .replace(/<script type="module" src="\/upcoming-elections.js[^"]*"><\/script>/,'')
 .replace('./home.js','/edition.js')
 .replace('</head>','<link rel="stylesheet" href="/edition.css"></head>');
if(!html.includes('ed-hero')||!html.includes('/edition.js')||html.includes('home-hero'))throw Error('Homepage template changed');
write('dist/index.html',html);
