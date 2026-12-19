// Public financial disclosure snapshot; calculations run at build time.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:Number.isInteger(n)?0:2,minimumFractionDigits:0});
const money=n=>Number.isFinite(n)&&n>=0;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const pacTypes=new Set(['Q','N','V','W']);
const groupLabels={corporate:'Corporate PACs',labor:'Labor union PACs',trade:'Trade association PACs',membership:'Membership organization PACs',cooperative:'Cooperative PACs',nonstock:'Non-stock corporation PACs',otherPac:'PACs without a reported sponsor category',party:'Party committees',candidate:'Candidate committees',other:'Other or unclassified committees'};
const orgGroup={C:'corporate',L:'labor',T:'trade',M:'membership',V:'cooperative',W:'nonstock'};
export function donorGroup(r) {
 if(pacTypes.has(r.committeeType))return orgGroup[r.organizationType]||'otherPac';
 if(['X','Y','Z'].includes(r.committeeType))return 'party';
 if(['H','S','P'].includes(r.committeeType))return 'candidate';
 return 'other';
}
export function pacSummary(donors) {
 if(donors?.coverage!=='full-processed-pas2'||!date(donors.fileDate)||!date(donors.classificationDate)||!date(donors.refundDate)||!Number.isInteger(donors.cycle)||!Array.isArray(donors.entries))return null;
 if(donors.entries.some(r=>!money(r.amount)||r.amount===0||!money(r.refund)||!/^C\d{8}$/.test(r.id)||typeof r.name!=='string')||new Set(donors.entries.map(r=>r.id)).size!==donors.entries.length)return null;
 const groups=Object.keys(groupLabels).map(key=>({key,label:groupLabels[key],entries:[],gross:0,refund:0,net:0}));
 for(const r of donors.entries){
  const g=groups.find(g=>g.key===donorGroup(r));
  // Cap applied refunds per donor. A refund to one PAC cannot offset another PAC.
  const gross=Math.round(r.amount*100),refund=Math.min(gross,Math.round(r.refund*100));
  g.entries.push({...r,appliedRefund:refund/100,net:(gross-refund)/100});
  g.gross+=gross;g.refund+=refund;g.net+=gross-refund;
 }
 for(const g of groups){g.gross/=100;g.refund/=100;g.net/=100;g.entries.sort((a,b)=>b.net-a.net||b.amount-a.amount||a.id.localeCompare(b.id));}
 const corporate=groups[0];
 const unclassified=groups.find(g=>g.key==='other');
 return {corporate,groups,net:groups.reduce((s,g)=>s+Math.round(g.net*100),0)/100,gross:groups.reduce((s,g)=>s+Math.round(g.gross*100),0)/100,classified:unclassified.entries.every(r=>r.committeeType!==null&&r.committeeType!==undefined&&r.committeeType!=='')};
}
export function stockSummary(stock) {
 if(stock?.review!=='primary'||!Number.isInteger(stock.year)||!date(stock.filed)||!Array.isArray(stock.holdings)||!/^https:\/\/(disclosures-clerk\.house\.gov|efdsearch\.senate\.gov)\//.test(stock.source||''))return null;
 if(stock.holdings.some(r=>!Number.isInteger(r.low)||!Number.isInteger(r.high)||r.low<0||r.high<=0||r.low>r.high||typeof r.name!=='string'||!['Member','Spouse','Joint','Dependent child'].includes(r.owner)))return null;
 return {count:stock.holdings.length,low:stock.holdings.reduce((s,r)=>s+r.low,0),high:stock.holdings.reduce((s,r)=>s+r.high,0)};
}
export function disclosureIndicator(finance,stock,profilePath) {
 if(typeof profilePath!=='string'||!/^\/candidates\/[a-z0-9-]+$/.test(profilePath))return '';
 const pac=pacSummary(finance?.donors),stocks=stockSummary(stock);
 if(!pac||!pac.classified||pac.corporate.net!==0||!stocks||stocks.count!==0||stock.hasUndisclosedStockExposure)return '';
 return '<div class="candidate-disclosure-indicator"><a href="'+esc(profilePath)+'#financial-disclosures"><span class="disclosure-check" aria-hidden="true">✓</span><span><strong>$0 net corporate PAC money · No individual stocks disclosed</strong><small>FEC-processed '+(finance.donors.cycle-1)+'–'+finance.donors.cycle+' cycle, net of matched refunds · '+stock.year+' year-end financial disclosure</small></span></a></div>';
}
const stockRange=(low,high)=>low===high?usd(low):usd(low)+' – '+usd(high);
function committeeRows(entries){
 return '<ul class="disclosure-donor-list">'+entries.map(r=>'<li><div><a href="https://www.fec.gov/data/committee/'+esc(r.id)+'/">'+esc(r.name)+'</a><small>'+esc(r.id)+'</small></div><div class="disclosure-donor-amount"><strong>'+usd(r.net)+'</strong>'+(r.appliedRefund>0?'<small>'+usd(r.amount)+' reported · '+usd(r.appliedRefund)+' refunded</small>':'')+'</div></li>').join('')+'</ul>';
}
function stockRows(stock){
 const rows=[...stock.holdings].sort((a,b)=>b.high-a.high||b.low-a.low||a.name.localeCompare(b.name));
 return '<ul class="disclosure-donor-list disclosure-stock-list">'+rows.map(r=>'<li><div><strong>'+esc(r.name)+'</strong><small>'+esc(r.owner)+'</small></div><strong class="disclosure-donor-amount">'+stockRange(r.low,r.high)+'</strong></li>').join('')+'</ul>';
}
export function disclosuresPanel(finance,stock) {
 const donors=finance?.donors,pac=pacSummary(donors),stocks=stockSummary(stock);
 const c=pac?.corporate;
 const corpValue=c?usd(c.net):'Not available';
 const stockValue=stocks?stockRange(stocks.low,stocks.high):'Not available';
 const corpSub=c?(usd(c.gross)+' reported · '+usd(c.refund)+' matched refunds'):'A complete classified committee snapshot is not available.';
 const stocksSub=stocks?(stocks.count===0?'No individual stocks disclosed in the annual report':stocks.count+' reported individual-stock holding'+(stocks.count===1?'':'s')):'A verified annual disclosure is not available.';
 const categories=pac?pac.groups.filter(g=>g.entries.length>0||g.key==='corporate'):[];
 const top=pac?categories.filter(g=>g.net>0).sort((a,b)=>b.net-a.net):[];
 const bar=top.length?'<div class="disclosure-pac-bar" aria-hidden="true">'+top.map(g=>'<span class="pac-color-'+g.key+'" style="width:'+(g.net/pac.net*100).toFixed(5)+'%" title="'+esc(g.label)+': '+usd(g.net)+'"></span>').join('')+'</div>':'';
 const breakdown=pac?'<div class="finance-card disclosure-panel"><h3>Committee contributions by type</h3><p class="candidate-note">'+usd(pac.net)+' in matched net direct committee contributions across '+donors.entries.length+' reporting committees. Open any category to see each committee, the retained amount and any matched refund.</p>'+bar+'<div class="disclosure-categories">'+categories.map(g=>'<details class="disclosure-category"><summary><span class="pac-dot pac-color-'+g.key+'" aria-hidden="true"></span><span>'+esc(g.label)+'<small>'+g.entries.length+' committee'+(g.entries.length===1?'':'s')+'</small></span><strong>'+usd(g.net)+'</strong></summary>'+(g.entries.length?committeeRows(g.entries):'<p class="candidate-note">No FEC-classified corporate PAC contributions were identified in this processed snapshot.</p>')+'</details>').join('')+'</div><p class="candidate-note">Corporate means FEC interest-group code C for qualified, nonqualified or hybrid PACs. Non-stock corporations, trade associations and unclassified PACs are shown separately; the FEC does not identify all sponsors. A donation reported on the donor side does not by itself establish receipt. Refunds (22Z) reported by the campaign to the same committee are applied up to that donor’s reported gross amount in the same cycle. Independent spending, in-kind transfers and other reporting codes are not included.</p><p class="candidate-note">Source files: <a href="https://www.fec.gov/campaign-finance-data/contributions-committees-candidates-file-description/">FEC contribution transactions</a> ('+esc(donors.fileDate)+'), <a href="https://www.fec.gov/campaign-finance-data/committee-master-file-description/">committee classification</a> ('+esc(donors.classificationDate)+'), <a href="https://www.fec.gov/campaign-finance-data/any-transaction-one-committee-another-file-description/">refund transactions</a> ('+esc(donors.refundDate)+'). The snapshot covers the principal campaign committee only. Processed records may lag campaign filings; totals are not lifetime amounts and do not establish whether other financial support exists.</p></div>':'<div class="finance-card disclosure-panel"><h3>Committee contributions by type</h3><p>Classified committee data is unavailable for this profile.</p></div>';
 const stockDetail=stocks?'<div class="finance-card disclosure-panel"><h3>Disclosed stock holdings</h3><p class="candidate-note">'+stock.year+' annual financial disclosure · filed '+esc(stock.filed)+'. '+(stocks.count?'Reported value bands are summed across individual-stock holdings, not estimated using live prices.':'No individual-stock positions with a nonzero reported year-end value were found.')+'</p>'+(stocks.count?'<details class="disclosure-category"><summary><span>View '+stocks.count+' individual-stock holding'+(stocks.count===1?'':'s')+'</span><strong>'+stockRange(stocks.low,stocks.high)+'</strong></summary>'+stockRows(stock)+'</details>':'')+(stock.note?'<p class="candidate-note">'+esc(stock.note)+(stock.relatedSource?' <a href="'+esc(stock.relatedSource)+'">Related disclosure</a>':'')+'</p>':'')+'<p class="candidate-note">Includes individually disclosed stocks held by the member, spouse, jointly, or dependent children, including in retirement accounts. Excludes diversified funds, ETFs, pensions, private business interests and underlying holdings that are not disclosed. Reported values are historical, not a current portfolio estimate or net worth.</p><p><a href="'+esc(stock.source)+'">View the official annual financial disclosure</a></p></div>':'<div class="finance-card disclosure-panel"><h3>Disclosed stock holdings</h3><p>Verified stock holding data is unavailable. No zero-ownership claim is made.</p></div>';
 return '<div id="financial-disclosures" class="finance-disclosures"><h3 class="disclosure-heading">PAC money &amp; stock ownership</h3><p class="candidate-note">Two distinct financial disclosures: campaign contributions and the member’s reported personal holdings.</p><div class="disclosure-metrics"><article class="disclosure-metric"><span>Corporate PAC money retained</span><strong>'+corpValue+'</strong><small>'+esc(corpSub)+'</small>'+(c?'<small>Processed '+(donors.cycle-1)+'–'+donors.cycle+' cycle · '+esc(donors.fileDate)+'</small>':'')+'</article><article class="disclosure-metric"><span>Individual stocks disclosed'+(stocks?' ('+stock.year+')':'')+'</span><strong>'+stockValue+'</strong><small>'+esc(stocksSub)+'</small>'+(stocks?'<small>Year-end disclosed value range</small>':'')+'</article></div>'+breakdown+stockDetail+'</div>';
}
