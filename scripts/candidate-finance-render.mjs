// Static, accessible presentation of campaign-reported totals and distinct
// donor-side/geographic snapshots. No network or client data fetching.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dollar=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const cents=n=>Math.round(n*100);
export function receiptSources(f) {
 const rows=[
  ['Itemized individuals',f.itemized,'individual'],
  ['Unitemized individuals',f.unitemized,'unitemized'],
  ['Other political committees',f.otherCommittee,'committee'],
  ['Party committees',f.party,'party'],
  ['Candidate contributions',f.candidate,'candidate'],
  ['Transfers from authorized committees',f.transfers,'transfer']
 ];
 if(!Number.isFinite(f.receipts)||f.receipts<0||rows.some(([,v])=>!Number.isFinite(v)||v<0))throw Error('Invalid finance snapshot');
 const remainder=cents(f.receipts)-rows.reduce((a,[,v])=>a+cents(v),0);
 if(remainder<0)throw Error('Finance categories exceed total receipts');
 rows.push(['Other receipts, offsets and loans',remainder/100,'other']);
 return rows;
}
function rankedRows(entries,max,link) {
 return entries.map((r,i)=>'<li class="finance-rank"><div class="finance-rank-label"><span class="finance-rank-index">'+(i+1)+'</span>'+link(r)+'<strong>'+dollar(r.amount)+'</strong></div><span class="finance-rank-track" aria-hidden="true"><i style="width:'+Math.min(100,(r.amount/max)*100).toFixed(2)+'%"></i></span></li>').join('');
}
export function financePanel(f,disclosureContent="") {
 const partial=f.partial;
 const sources=partial?[]:receiptSources(f);
 const individuals=f.individual??(f.itemized+f.unitemized);
 const share=n=>f.receipts>0?(n/f.receipts*100).toFixed(1)+'%':'—';
 const bars=sources.filter(([,n])=>n>0).map(([label,n,cls])=>'<span class="finance-band '+cls+'" style="width:'+(n/f.receipts*100).toFixed(5)+'%" title="'+esc(label)+': '+dollar(n)+'"></span>').join('');
 const legend=sources.map(([label,n,cls])=>'<li><span class="finance-key '+cls+'" aria-hidden="true"></span><span>'+esc(label)+'</span><strong>'+dollar(n)+'</strong><small>'+share(n)+'</small></li>').join('');
 const donors=(f.donors?.entries||[]).slice(0,15);
 const rankLink=r=>'<a href="https://www.fec.gov/data/committee/'+esc(r.id)+'/">'+esc(r.name)+'</a>';
 const geo=f.geography?.entries||[];
 const geographic=geo.length?'<p class="candidate-note">Itemized individual contributions by reported state, 2025–2026 reporting cycle; retrieved '+esc(f.geography.retrieved)+'. Not the full election-cycle total; unitemized gifts have no disclosed location.</p><ol class="finance-ranks">'+rankedRows(geo.slice(0,10),geo[0].amount,r=>'<span>'+esc(r.state)+'</span>')+'</ol>'+(geo.length>10?'<details><summary>View all '+geo.length+' reported locations</summary><ol class="finance-ranks">'+rankedRows(geo,geo[0].amount,r=>'<span>'+esc(r.state)+'</span>')+'</ol></details>':''):'<p>Geographic aggregates are not available in this snapshot. The official FEC receipt viewer offers state filters.</p>';
 const link='https://www.fec.gov/data/receipts/?committee_id='+esc(f.committee)+'&two_year_transaction_period=2026';
 const donorLink=link+'&amp;line_number=F3-11C';
 return (!f.to?'<p class="candidate-note">No verified current-cycle summary. Committee filings and historical totals are listed separately.</p>':'<p class="finance-period"><strong>Campaign-reported totals</strong> · '+(f.from?esc(f.from)+' to ':'2025–2026 through ')+esc(f.to)+'</p><div class="candidate-metrics finance-metrics"><div>Total receipts<strong>'+dollar(f.receipts)+'</strong><small>All money received, including transfers</small></div><div>Total spent<strong>'+dollar(f.spending)+'</strong><small>Reported disbursements</small></div><div>Cash on hand<strong>'+dollar(f.cash)+'</strong><small>At end of reporting period</small></div></div>')
 +disclosureContent
 +(partial?(f.to?'<div class="finance-card"><h3>Where the money comes from</h3><p><strong class="finance-emphasis">'+share(individuals)+'</strong> of receipts came from individuals.</p><ul class="finance-legend"><li>Individual contributions <strong>'+dollar(individuals)+'</strong></li><li>Other committee contributions <strong>'+dollar(f.otherCommittee)+'</strong></li></ul><p>Selected categories from the FEC all-candidates file. An itemized split is unavailable.</p></div>':''):'<div class="finance-card"><h3>Where the money comes from</h3><p><strong class="finance-emphasis">'+share(individuals)+'</strong> of reported receipts came from individual contributions.</p><div class="finance-stacked" aria-hidden="true">'+bars+'</div><ul class="finance-legend">'+legend+'</ul><p class="candidate-note">Unitemized individual gifts are those not separately reported. Transfers and other receipts are not treated as donations. Dollar amounts are rounded for display.</p></div>')
 +'<div class="finance-columns"><div class="finance-card"><h3>Largest reported committee contributors</h3><p class="candidate-note">2025–2026 transaction cycle · FEC donor-side file dated '+esc(f.donors?.fileDate||'unavailable')+'. Ranked direct contributions reported by PACs and other committees, not individual donors or independent expenditures. These reports may differ from campaign-reported amounts above; a reported payment does not prove receipt or influence.</p>'+ (donors.length?'<ol class="finance-ranks">'+rankedRows(donors.slice(0,5),donors[0].amount,rankLink)+'</ol>'+(donors.length>5?'<details><summary>View top '+donors.length+' committees</summary><ol class="finance-ranks">'+rankedRows(donors,donors[0].amount,rankLink)+'</ol></details>':''):'<p>No qualifying donor-side committee entries were found in this snapshot. This does not establish that there were no donors.</p>')+'<p><a href="'+donorLink+'">See campaign-reported committee receipts at FEC ↗</a></p></div><div class="finance-card"><h3>Where individual contributions originate</h3>'+geographic+'<p><a href="'+link+'">Explore official receipts and geography ↗</a></p></div></div>'
 +'<details class="finance-method"><summary>How these numbers are calculated</summary><p>Campaign totals come from the candidate financial summary. Committee rankings use the FEC public donor-side PAS2 file, code 24K, matched both to the candidate and principal campaign committee. Memo entries, earmarked pass-through items, independent spending, and other transaction types are excluded. Latest observed records for each filing committee and transaction ID are retained, and amounts are summed by committee ID. Records may be amended or incomplete. The two-year transaction cycle is not necessarily the same reporting window as the summary.</p><p>Individual geography uses aggregate FEC state totals, not lists of private donor names or addresses. It represents disclosed contributions, not unique people or residence verification.</p><p>Sources: <a href="'+esc(f.source)+'">FEC candidate filings</a> · <a href="https://www.fec.gov/campaign-finance-data/contributions-committees-candidates-file-description/">Committee transaction file methodology</a> · <a href="https://api.open.fec.gov/developers">FEC aggregate data API</a>. <a href="'+esc(f.source)+'">Review outside spending separately</a>.</p></details>';
}
export function votingPanel(votes,archive) {
 const sorted=[...votes].sort((a,b)=>b.date.localeCompare(a.date));
 const topics=[...new Set(sorted.map(v=>v.topic))].sort();
 return '<p>Explore selected verified floor votes. This sample is not a comprehensive voting record or ideological score. Procedural votes do not necessarily mean support for or opposition to the underlying bill.</p><div class="candidate-vote-filter" hidden><label>Filter by topic <select data-vote-topic><option value="">All topics</option>'+topics.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label><label>Search votes <input data-vote-search placeholder="Bill or issue" type="search"></label><span data-vote-status aria-live="polite"></span></div><div class="candidate-votes">'+sorted.map(v=>'<article class="candidate-vote" data-topic="'+esc(v.topic)+'"><div class="candidate-vote-top"><span>'+esc(v.date)+' · '+esc(v.topic)+'</span><strong class="vote-status '+(v.vote==='Yea'?'yea':v.vote==='Nay'?'nay':'neutral')+'">'+esc(v.vote)+'</strong></div><h3><a href="'+esc(v.url)+'">'+esc(v.title||v.measure)+'</a></h3><p>'+esc(v.measure)+' · '+esc(v.question)+'</p><p class="candidate-note">Chamber outcome: '+esc(v.outcome)+'</p></article>').join('')+'</div><p><a href="'+archive+'">Official full roll-call archive ↗</a></p>';
}

export function legislationPanel(rows,retrieved,example,fullRecord) {
 const types={HR:'house-bill',S:'senate-bill',HRES:'house-resolution',SRES:'senate-resolution',HJRES:'house-joint-resolution',SJRES:'senate-joint-resolution',HCONRES:'house-concurrent-resolution',SCONRES:'senate-concurrent-resolution'};
 const bills=rows.filter(r=>types[r.type]&&/^\d+$/.test(r.number)&&Number.isInteger(r.congress));
 return '<p>Selected sponsored bills and resolutions from Congress.gov, retrieved '+esc(retrieved)+'. Latest action is the official recorded action as of that snapshot, not a prediction.</p>'+
 (bills.length?'<div class="candidate-votes">'+bills.map(r=>'<article class="candidate-vote"><div class="candidate-vote-top"><span>'+esc(r.type)+' '+esc(r.number)+' · Introduced '+esc(r.introduced)+'</span></div><h3><a href="https://www.congress.gov/bill/'+r.congress+'th-congress/'+types[r.type]+'/'+r.number+'">'+esc(r.title)+'</a></h3><p class="candidate-note">'+(r.latestAction?esc(r.latestAction.actionDate)+': '+esc(r.latestAction.text):'Latest action unavailable')+'</p></article>').join('')+'</div>':'<p>The expanded bill list could not be retrieved for this member in this snapshot. Use the official record below.</p>')+
 '<h3>Selected legislation reported by the member’s office</h3><p><strong>'+esc(example[0])+'</strong> — '+esc(example[1])+'</p><a href="'+esc(example[2])+'">Official member office announcement</a><p class="candidate-note">This is a selection, not an exhaustive record; formal sponsorship and status should be checked on Congress.gov.</p><a href="'+fullRecord+'">Full sponsored and cosponsored legislation on Congress.gov ↗</a>';
}

