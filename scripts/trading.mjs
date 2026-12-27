import {readFileSync as read,writeFileSync as write,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const json=p=>JSON.parse(read(p,'utf8'));
const supplemental=ch=>existsSync('content/trading/'+ch+'.json')?json('content/trading/'+ch+'.json'):{records:{}};
export function trading({records,page,escape}){
 const house=supplemental('house'),senate=supplemental('senate');
 const people=[...json('content/national-profiles.json').people,...records.map(m=>({...m,code:'53'}))];
 const states=json('public/data/states.json'), members={}, rows=[],seen=new Set(), sources=[];
 const ids=new Map(), groups=new Map();
 const directory={},waFinance=json('content/candidate-finance.json').members,waStocks=json('content/candidate-stock-disclosures.json').members;
 const extra=supplemental('senate-extra');
 const wa=json('content/candidate-disclosure-research.json').members;
 function add(m,t){
   const symbol=t.asset.match(/(?:^Ticker |\()([A-Z.-]{1,8})\)?$/)?.[1];
   if(!symbol)return;
   const valid=m.office==='house'?/^https:\/\/disclosures-clerk\.house\.gov\/public_disc\/ptr-pdfs\/\d{4}\/\d+\.pdf$/:/^https:\/\/efdsearch\.senate\.gov\/search\/view\/ptr\/[a-f0-9-]{36}\/$/;
   if(!valid.test(t.source)||!['Purchase','Sale','Exchange'].includes(t.action)||!Number.isSafeInteger(t.low)||!Number.isSafeInteger(t.high)||t.low<=0||t.high<=t.low||t.date>t.filed||![t.date,t.filed].every(d=>new Date(d).toISOString().slice(0,10)===d))throw Error('Invalid trade for '+m.slug);
   const owner=t.owner||'Unknown';
   const key=[m.slug,t.source,symbol,t.action,t.date,t.low,t.high].join('|');
   if(seen.has(key))return;
   seen.add(key);
   const state=states[m.code][0];
   members[m.slug]={name:m.name,party:m.party,state,chamber:m.office==='house'?'House':'Senate'};
   if(!ids.has(t.source))ids.set(t.source,sources.push(t.source)-1);
   rows.push([t.filed,t.date,m.slug,symbol,t.action,t.low,t.high,owner,ids.get(t.source),t.asset.replace(/^(?:Ticker )?[A-Z.-]+$|\s*\([A-Z.-]+\)$/g,'').trim()]);
 }
 for(const m of people){
   if(!groups.has(m.code))groups.set(m.code,m.code==='53'?wa:JSON.parse(gunzipSync(read('content/national-research/'+m.code+'.json.gz'))));
   const item=groups.get(m.code)[m.slug];
   const finance=m.code==='53'?waFinance[m.slug]:item?.finance;
   const stock=m.code==='53'?waStocks[m.slug]:item?.personal?.stock;
   const donors=finance?.donors;
   const bio={name:m.name,party:m.party,state:states[m.code][0],chamber:m.office==='house'?'House':'Senate',committees:(m.committees||[]).map(c=>c.split(' · ')[0]),photo:existsSync('dist/images/candidates/'+m.id+'.webp')?m.id:null};
   if(donors?.cycle===2026 && donors.coverage==='full-processed-pas2' && Array.isArray(donors.entries) && donors.fileDate && finance.source?.startsWith('https://www.fec.gov/')){
     const direct=donors.entries.filter(d=>['Q','N','V','W'].includes(d.committeeType));
     if(direct.every(d=>Number.isFinite(d.amount)&&Number.isFinite(d.refund))){
       bio.pac={corporate:direct.filter(d=>d.organizationType==='C').reduce((n,d)=>n+Math.max(0,Math.round(100*d.amount)-Math.round(100*d.refund)),0)/100,net:direct.reduce((n,d)=>n+Math.max(0,Math.round(100*d.amount)-Math.round(100*d.refund)),0)/100,gross:direct.reduce((n,d)=>n+Math.round(d.amount*100),0)/100,asOf:donors.fileDate,url:finance.source};
     }
   }
   if(stock?.review==='primary' && stock.year===2025 && stock.source?.startsWith('https://disclosures-clerk.house.gov/') && Array.isArray(stock.holdings)&&stock.holdings.every(h=>Number.isFinite(h.low)&&Number.isFinite(h.high))){
     bio.stock={low:stock.holdings.reduce((s,h)=>s+h.low,0),high:stock.holdings.reduce((s,h)=>s+h.high,0),count:stock.holdings.length,url:stock.source};
   }
   directory[m.slug]=bio;
   if(m.office==='senate'){
     for(const t of [...Object.values(senate.records),...Object.values(extra.records)])if(t.slug===m.slug)add(m,t);
     continue;
   }
   for(const ts of Object.values(house.records))if(ts[0]?.slug===m.slug)for(const t of ts)add(m,t);
   for(const t of (m.code==='53'?item:item?.personal)?.transactions||[])add(m,t);
 }
 rows.sort((a,b)=>b[0].localeCompare(a[0])||b[1].localeCompare(a[1])||a[2].localeCompare(b[2]));
 if(!rows.length)throw Error('Empty trade archive');
 write('dist/trades.json',JSON.stringify({members,sources,rows,directory}));
 const path='/congressional-trading';
 const fmt=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
 const money=n=>'$'+n.toLocaleString('en-US');
 const latest=ch=>fmt(rows.find(r=>members[r[2]].chamber===ch)[0]);
 const check=house.checked||read('content/national-research/last-check.txt','utf8').trim();
 const strip=rows.slice(0,18).map(([filed,date,slug,symbol,action,low,high,owner])=>{
   const m=members[slug];
   return `<div class="cw-item"><span class="cw-${action}">${action==='Purchase'?'BUY':action==='Sale'?'SELL':'SWAP'}</span> <b>${escape(symbol)}</b><a href="/candidates/${slug}">${escape(m.name)} <i class="cw-${m.party}">${m.party}–${m.state}</i></a><span>${money(low)}–${money(high)}</span><small>Filed ${fmt(filed)} · Owner ${escape(owner.toLowerCase())}</small></div>`;
 }).join('');
 const css='<link rel="stylesheet" href="/trading.css?v=3">';
 const bar=`<aside class="cw" aria-label="Recently disclosed congressional trades"><div class="wrap cw-inner"><button type="button" aria-label="Pause disclosures" hidden>Ⅱ</button><div class="cw-track" tabindex="0" aria-label="Trade disclosures">${strip}</div><a href="${path}">View all<span> trades</span> →</a></div></aside><script defer src="/ticker.js"></script>`;
 const home=read('dist/index.html','utf8').replace('</head>',css+'</head>').replace(/<main\b/,()=>bar+'<main');
 if(!home.includes('cw-track'))throw Error('Missing homepage');
 write('dist/index.html',home);
 page(path,'Congressional trading','Search disclosed House and Senate stock purchases, sales and exchanges by filer, ticker and date. Compare reported ranges and inspect the original filings.',`
 <div class="ct"><header><div class="ct-kicker">The Election Standard &nbsp; / &nbsp; Financial disclosures</div>
 <h1>Congressional trading</h1><p>Follow the stocks members and their households buy and sell. Reports can trail trades by up to 45 days.</p>
 <div class="ct-status">Latest filings in this archive &nbsp; <b>House · ${latest('House')}</b> &nbsp; <b>Senate · ${latest('Senate')} (limited sample)</b></div></header>
 <details><summary>Coverage & sources</summary>
 <p>Daily checks cover members matched to our 119th Congress profiles. Party and state reflect that roster. This is a partial archive. New members, changed seats, amendments, scans and unmatched entries may be absent. Missing records do not imply no activity.</p>
 <p>House records come from <a href="https://disclosures-clerk.house.gov/FinancialDisclosure/ViewSearch">Clerk filings</a> and the site’s earlier profile archive. House snapshot · ${fmt(check)}. <a href="https://github.com/unitedstates/images">Public-domain congressional portraits</a>. Selected brand marks via <a href="https://github.com/simple-icons/simple-icons">Simple Icons (CC0)</a>. Senate filings via <a href="https://github.com/TomasGSarubbi/congress-trades-data">Congress Trades Data</a> (snapshot ${fmt(extra.checked)}) and <a href="https://github.com/LuxAlgo/market-trackers-data">LuxAlgo’s public dataset</a> · snapshot ${fmt(senate.checked)}. Senate coverage is sparse. Avoid comparing chambers as if coverage were equal.</p>
 <p>Figures count distinct disclosures, not dollars, shares or profits. Identical ticker, date, action and amount bands within a filing are counted once and can include multiple lots. Owner unknown means the archive could not verify ownership. Follow each filing for details. Industry labels cover selected symbols only.</p></details>
 <div id="pacs-stocks"></div><div id="ct-app"><p>Loading disclosures…</p></div><noscript>Enable JavaScript to filter the archive.</noscript>
 </div><script type="module" src="/trading.js?v=3"></script>`);
 const file='dist'+path+'.html';
 write(file,read(file,'utf8').replace('</head>',css+'<link rel="stylesheet" href="/trade-studio.css?v=1">'+'</head>'));
 for(const slug of Object.keys(members)){
   const f='dist/candidates/'+slug+'.html';
   if(existsSync(f))write(f,read(f,'utf8').replace('</h1>',`</h1><a href="${path}?member=${slug}">View trade disclosures →</a>`));
 }
 console.log(rows.length,'disclosures across',Object.keys(members).length,'profiles');
}
