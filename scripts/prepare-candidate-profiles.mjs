import {trading} from './trading.mjs';
import {nationalPages} from './national-profiles.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {financePanel,votingPanel,legislationPanel} from './candidate-finance-render.mjs';
import {disclosureIndicator,disclosuresPanel} from './candidate-disclosures-render.mjs';
import {dashboard,financeHistory,influencePanel,donorMap,disclosureResearch,voteStats,votingResearch,legislativeResearch,money} from './candidate-research-render.mjs';
import {constituentPanel} from './candidate-constituent-render.mjs';
import {pacSummary,stockSummary} from './candidate-disclosures-render.mjs';
import {identities,profileUrl} from '../public/candidate-profile-links.js';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const source=read('content/candidate-profiles.json');
const finance=read('content/candidate-finance.json').members;
const stockDisclosures=read('content/candidate-stock-disclosures.json').members;
const votes=read('content/candidate-votes.json');
const recentVotes=read('content/candidate-recent-votes.json').members;
const filingIndex=read('content/candidate-filing-index.json').members;
const legislation=read('content/candidate-legislation.json');
const portraits=read('content/candidate-portraits.json');
const research=read('content/candidate-research.json').members;
const personal=read('content/candidate-disclosure-research.json').members;
const archive=read('content/candidate-roll-archive.json');
const geometry=read('public/data/states.json'), districtGeometry=read('content/candidate-congressional-geography.json');
const constituentOffices=read('content/candidate-constituent-offices.json');
const allStats={};
mkdirSync('dist/data/candidate-research',{recursive:true});
mkdirSync('dist/images/candidates',{recursive:true});
for(const [id,b64] of Object.entries(portraits)){if(!/^[A-Z]\d{6}$/.test(id))throw Error('Invalid portrait ID');const bytes=Buffer.from(b64,'base64');if(bytes.subarray(8,12).toString()!=='WEBP')throw Error('Invalid portrait image');writeFileSync('dist/images/candidates/'+id+'.webp',bytes);}
const origin=process.env.SITE_URL || read('content/site.json').origin;
const routes=read('dist/data/routes/index.json');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'Unavailable';
const records=source.members.map(([slug,id,fec,party,district,elected,committees,finance,vote])=>{
 const identity=identities.find(i=>i[0]===slug);
 if(!identity)throw Error('Unknown identity: '+slug);
 return {slug,id,fec,party,district,elected,committees,finance,vote,office:identity[1],name:identity[2]};
});
if(records.length!==identities.length || new Set(records.map(r=>r.slug)).size!==records.length)throw Error('Identity roster mismatch');
const directory='/state/washington/representatives';
const history=new Map(records.map(r=>[r.slug,[]]));
for(const office of ['house','senate']){
 for(const year of routes.offices[office].years){
  const file='dist/data/congress/'+office+'-'+year+'.json';
  if(!existsSync(file))throw Error('Cannot build profile history: '+file);
  const races=read(file)['53']||[];
  const primary=races.find(r=>!r.special&&r.round!=='First round')||races.find(r=>!r.special)||races[0];
  for(const race of races){
   const final=race.rankedChoice || race;
   const candidates=final.candidates||[];
   for(const [name,party,label,votes] of candidates){
    const path=profileUrl(name,office,'53');
    if(!path)continue;
    const slug=path.split('/').pop();
    const total=final.ballotAccounting?.ambiguous ? null : final.total;
    const sum=candidates.reduce((a,c)=>a+(Number.isFinite(c[3])?c[3]:0),0);
    const share=Number.isFinite(votes)&&Number.isFinite(total)&&total>0&&sum===total?votes/total*100:null;
    const href='/'+office+'/'+year+'/washington'+(office==='senate'&&race===primary?'':'?race='+encodeURIComponent(race.id));
    const contest=[office==='house'?'District '+race.district:'U.S. Senate',race.special?'Special election':'',race.round||''].filter(Boolean).join(' · ');
    history.get(slug).push({year,contest,votes,share,href});
   }
  }
 }
}
const template=readFileSync('dist/about.html','utf8');
const files=[];
const checkedLabel=file=>{
 if(!existsSync(file))return 'Weekly checks scheduled for Tuesdays';
 const date=readFileSync(file,'utf8').trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid refresh date');
 return 'Automated data last checked <time datetime="'+date+'">'+new Date(date).toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'})+'</time>';
};
const waCheck=checkedLabel('content/wa-profile-check.txt');
const otherCheck=checkedLabel('content/national-research/last-check.txt');
function page(path,title,desc,body){
 if(body.includes('candidate-person-hero')){
  const check=records.some(m=>path==='/candidates/'+m.slug)?waCheck:otherCheck;
  body=body.replace('</h1>', '</h1><p class="candidate-note">'+check+' · <a href="/candidates/data-status">Filing dates and coverage</a></p>');
 }
 const canonical=origin+path;
 let html=template.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>'<main id="main-content" tabindex="-1" class="wrap candidate-page">'+body+'</main>');
 html=html.replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+escape(title)+' · The Election Standard</title>');
 for(const [attr,val] of [['name="description"',desc],['property="og:title"',title+' · The Election Standard'],['property="og:description"',desc],['property="og:url"',canonical]]){
  html=html.replace(new RegExp('<meta '+attr+'[^>]*>'),()=>'<meta '+attr+' content="'+escape(val)+'">');
 }
 html=html.replace(/<link rel="canonical"[^>]*>/,()=>'<link rel="canonical" href="'+escape(canonical)+'">').replace(/href="\/about#main-content"/g,'href="'+path+'#main-content"').replace('</head>','<link rel="stylesheet" href="/candidate-profiles.css?v=national-research2"><script defer src="/candidate-profile-ui.js?v=national-research2"></script></head>');
 const file='dist'+path+'.html';mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});writeFileSync(file,html);files.push(path);
}
const partyName=p=>p==='D'?'Democratic Party':'Republican Party';
const tone=p=>p==='R'?'republican':'democratic';
const seat=r=>r.office==='house'?'U.S. House · Washington District '+r.district:'U.S. Senate · Washington';
const portrait=(r,priority=false)=>'<img class="candidate-portrait" src="/images/candidates/'+r.id+'.webp" alt="Official congressional portrait of '+escape(r.name)+'" width="225" height="275" '+(priority?'fetchpriority="high"':'loading="lazy"')+' decoding="async">';
const pendingStock=r=>{const f=filingIndex[r.slug]?.latestAnnual,st=stockDisclosures[r.slug];return Boolean(f&&st&&f.filed>=st.filed&&!st.source.endsWith('/'+f.id+'.pdf'));};
const filterMeta=r=>{const f=finance[r.slug],st=stockDisclosures[r.slug],p=pacSummary(f?.donors),ss=stockSummary(st);return {corp:p?.classified?(p.corporate.net===0?'zero':'positive'):'unknown',stocks:pendingStock(r)?'unknown':ss?.count===0&&!st?.hasUndisclosedStockExposure?'zero':ss&&ss.count>0?'positive':'unknown'}};
const card=r=>'<a data-directory-member data-state="WA" data-party="'+r.party+'" data-chamber="'+r.office+'" data-corporate="'+filterMeta(r).corp+'" data-stocks="'+filterMeta(r).stocks+'" data-name="'+escape(r.name.toLowerCase())+'" class="candidate-card candidate-person-card" href="/candidates/'+r.slug+'">'+portrait(r)+'<div><span class="candidate-party '+tone(r.party)+'">'+partyName(r.party)+'</span><h3>'+escape(r.name)+'</h3><p>'+seat(r)+'</p><p>First elected '+r.elected+' · View profile →</p></div></a>';
const committeeSites={
 'Ways and Means':'https://waysandmeans.house.gov/','Transportation and Infrastructure':'https://transportation.house.gov/','Appropriations':'https://appropriations.house.gov/','Agriculture':'https://agriculture.house.gov/','Select Committee on the Chinese Communist Party':'https://selectcommitteeontheccp.house.gov/','Education and Workforce':'https://edworkforce.house.gov/','Foreign Affairs':'https://foreignaffairs.house.gov/','Judiciary':'https://judiciary.house.gov/','Natural Resources':'https://naturalresources.house.gov/','Oversight and Government Reform':'https://oversight.house.gov/','Budget':'https://budget.house.gov/','Energy and Commerce':'https://energycommerce.house.gov/','Armed Services':'https://armedservices.house.gov/',
 'Commerce, Science and Transportation':'https://www.commerce.senate.gov/','Energy and Natural Resources':'https://www.energy.senate.gov/','Finance':'https://www.finance.senate.gov/','Indian Affairs':'https://www.indian.senate.gov/','Small Business and Entrepreneurship':'https://www.sbc.senate.gov/','Joint Committee on Taxation':'https://www.jct.gov/','Health, Education, Labor and Pensions':'https://www.help.senate.gov/','Veterans’ Affairs':'https://www.veterans.senate.gov/'
};
const committeeLink=(name,senate)=>{const base=name.replace(/ \(.+\)$/,'');const url=senate&&['Appropriations','Budget'].includes(base)?'https://www.'+base.toLowerCase()+'.senate.gov/':committeeSites[base];return '<li>'+(url?'<a href="'+url+'">'+escape(name)+'</a>':escape(name))+'</li>';};
const statusLink='<a href="/candidates/data-status">Candidate data status &amp; update history</a>';
const filters='<div class="research-controls directory-controls" data-directory-filters hidden><label>Search members<input type="search" data-directory-search placeholder="Name"></label><label>State<select data-directory-state><option value="">All covered states</option><option value="WA">Washington</option></select></label><label>Party<select data-directory-party><option value="">All parties</option><option value="D">Democratic</option><option value="R">Republican</option><option value="I">Independent</option></select></label><label>Chamber<select data-directory-chamber><option value="">Both chambers</option><option value="house">House</option><option value="senate">Senate</option></select></label><label>Corporate PAC money<select data-directory-corporate><option value="">Any</option><option value="zero">$0 net</option><option value="positive">Positive net</option><option value="unknown">Not available</option></select></label><label>Stocks disclosed<select data-directory-stocks><option value="">Any</option><option value="zero">None disclosed</option><option value="positive">Holdings disclosed</option><option value="unknown">Unverified / unknown</option></select></label><p data-directory-status aria-live="polite"></p></div>';
const cards='<p class="candidate-note">'+statusLink+' · <a href="/candidates/compare">Compare politicians</a></p>'+filters+'<h2>U.S. Senate</h2><div class="candidate-grid">'+records.filter(r=>r.office==='senate').map(card).join('')+'</div><h2>U.S. House of Representatives</h2><div class="candidate-grid">'+records .filter(r=>r.office==='house').map(card).join('')+'</div><p class="candidate-note">Portraits: <a href="https://github.com/unitedstates/images">public-domain congressional image collection</a>.</p>';
page(directory,'Washington congressional delegation','Explore Washington’s senators and U.S. representatives, election histories, committee assignments, campaign finances and selected recorded votes.','<nav class="candidate-nav"><a href="/state/overview/washington">Washington state profile</a><a href="/elections">Election archive</a></nav><header class="candidate-hero"><div><h1>Washington congressional delegation</h1><p>Meet the 12 members of Washington’s delegation in the 119th Congress. Explore individual election returns, committee assignments, campaign finance and selected roll-call votes.</p><p class="candidate-note">Membership snapshot: '+source.asOf+'. This does not predict membership of the next Congress.</p></div></header>'+cards);
const national=nationalPages({routes,geometry,records,card,page,filters,escape});
const compareOptions=[...records,...national].map(r=>'<option value="'+escape(r.slug)+'">'+escape(r.name)+'</option>').join('');
const compareData=records.map(r=>{const f=finance[r.slug],st=stockDisclosures[r.slug],p=pacSummary(f.donors),ss=stockSummary(st),v=voteStats(archive,r.slug,r.office,r.party),l=research[r.slug]?.legislative;return {slug:r.slug,name:r.name,party:partyName(r.party),seat:seat(r),portrait:'/images/candidates/'+r.id+'.webp',receipts:money(f.receipts),spending:money(f.spending),cash:money(f.cash),period:f.from+' to '+f.to,corporate:p?.classified?money(p.corporate.net):'Not available',stocks:ss?money(ss.low)+' – '+money(ss.high):'Not available',stockYear:st?.year?(st.year+(pendingStock(r)?' · newer filing pending review':'')):'Unknown',alignment:v.alignmentEligible?(v.aligned/v.alignmentEligible*100).toFixed(1)+'%':'Not available',missed:v.eligible?v.missed+' of '+v.eligible:'Not available',coverage:v.archived+' / '+v.expected,legislation:Number.isInteger(l?.sponsored)?String(l.sponsored):'Not available'};});
compareData.push(...national);
writeFileSync('dist/data/candidate-research/compare.json',JSON.stringify(compareData));
page('/candidates/compare','Compare politicians','Compare congressional profiles, campaign finance, financial disclosures and voting records side by side.', '<nav class="candidate-nav"><a href="/candidates">Congressional directory</a></nav><header class="candidate-hero"><h1>Compare politicians</h1><p>Compare members across all 50 states. Check reporting windows and archive coverage before comparing totals. Scope and dates are shown; missing data is never treated as zero.</p></header><section class="candidate-panel" data-compare><div class="research-controls"><label>First member<select data-compare-first>'+compareOptions+'</select></label><label>Second member<select data-compare-second>'+compareOptions+'</select></label></div><p data-compare-status aria-live="polite">Loading member snapshots…</p><div data-compare-results></div><noscript><p>Interactive comparisons require JavaScript. <a href="/candidates">Browse profiles instead.</a></p></noscript></section>');
const workflowUrl='https://github.com/forentcorporation-ux/the-election-standard/actions/workflows/candidate-refresh.yml';
const statusRows=records.map(r=>{
 const f=finance[r.slug],st=stockDisclosures[r.slug], recent=recentVotes[r.slug]||[], filing=filingIndex[r.slug];
 return '<tr><th scope="row"><a href="/candidates/'+r.slug+'">'+escape(r.name)+'</a></th><td>'+escape(f.to)+'</td><td>'+escape(f.donors?.fileDate||'Unavailable')+'</td><td>'+escape(recent[0]?.date||'Not yet refreshed')+'</td><td>'+escape(st?.filed||'Unavailable')+'</td><td>'+escape(filing?.filed||(r.office==='senate'?'Manual review':'No index match yet'))+'</td></tr>';
}).join('');
page('/candidates/data-status','Candidate data status','Check published campaign finance, PAC disclosure, roll-call and personal financial disclosure coverage for Washington candidate profiles.',
 '<nav class="candidate-nav"><a href="/candidates">Candidate profiles</a></nav><header class="candidate-hero"><h1>Candidate data status</h1><p>National profiles use FEC committee filings, official House and Senate votes and GovInfo bill records. House disclosures cover matched, readable reports. Senate personal disclosures require separate review. The detailed refresh tracker below covers Washington · 119th Congress · 2025–2026 campaign finance cycle</p><p>Source dates describe the information published, not the last time a check ran. Automated sources are checked weekly on Tuesdays. The check date advances after a successful refresh. Individual reporting periods and manually reviewed disclosures can be older.</p><p><a href="'+workflowUrl+'">View checks, run summaries and failures on GitHub ↗</a></p></header>'+
 '<section class="candidate-panel"><h2>Published coverage by member</h2><div class="candidate-scroll" tabindex="0" role="region" aria-label="Published data coverage"><table><thead><tr><th>Member</th><th>Finance through</th><th>PAC data file</th><th>Latest sampled vote</th><th>Annual disclosure filed</th><th>Latest indexed House filing</th></tr></thead><tbody>'+statusRows+'</tbody></table></div><p class="candidate-note">House filing index dates are metadata only, not confirmation of stock holdings. Senate financial disclosures require manual review.</p></section>'+
 '<section class="candidate-panel"><h2>Washington update details</h2><ul><li>Campaign finance: weekly check of official <a href="https://www.fec.gov/campaign-finance-data/candidate-summary-file-description/">FEC candidate summaries</a> and two-year candidate totals where needed.</li><li>Committee contributions and matched refunds: weekly check of <a href="https://www.fec.gov/data/browse-data/?tab=bulk-data">FEC bulk files</a>.</li><li>Roll calls: incremental 119th Congress archive, checked weekly. Published archive coverage is displayed on each profile; editorially selected votes remain separately identified.</li><li>Sponsored legislation: checked weekly through Congress.gov (public demo quota or a configured API key); last published retrieval '+escape(legislation.retrieved)+'.</li><li>House financial filing index: weekly check; annual stock figures and new filings require primary-source editorial review. <a href="https://disclosures-clerk.house.gov/FinancialDisclosure">House disclosure search</a> · <a href="https://efdsearch.senate.gov/search/">Senate disclosure search</a>.</li><li>Historical finance and industry classification have clearly labeled coverage; aggregate outside spending, donor geography and legislative metrics refresh weekly. Biographies and committee assignments remain dated editorial snapshots.</li></ul><p>Invalid or incomplete source records retain the previous verified snapshot. Automation is pinned to the 119th Congress and the 2025–2026 reporting cycle; the next Congress requires a reviewed roster and cycle transition.</p><p><a href="/corrections">Report a correction</a></p></section>');
for(const r of records){
 const name=escape(r.name), path='/candidates/'+r.slug, senate=r.office==='senate';
 const congress='https://www.congress.gov/member/'+r.slug+'/'+r.id;
 const clerk=senate?(r.slug==='maria-cantwell'?'https://www.cantwell.senate.gov/about/biography/committee-assignments':'https://www.murray.senate.gov/committee-assignments/'):'https://clerk.house.gov/Members/'+r.id;
 const bio='https://bioguide.congress.gov/search/bio/'+r.id;
 const rows=history.get(r.slug).sort((a,b)=>b.year-a.year);
 const chart=rows.filter(x=>x.share!==null).map(x=>'<div class="candidate-chart-row"><a href="'+escape(x.href)+'">'+x.year+'</a><span class="candidate-bar '+tone(r.party)+'"><i style="width:'+x.share.toFixed(2)+'%"></i></span><strong>'+x.share.toFixed(1)+'%</strong></div>').join('');
 const table=rows.map(x=>'<tr><th scope="row"><a href="'+escape(x.href)+'">'+x.year+'</a></th><td>'+escape(x.contest)+'</td><td>'+number(x.votes)+'</td><td>'+(x.share===null?'Unavailable':x.share.toFixed(1)+'%')+'</td></tr>').join('');
 const biography=source.biographies[r.slug];
 const career={
  'suzan-delbene':[['Before Congress','Technology career and leadership of Washington’s Department of Revenue']],
  'rick-larsen':[['Before Congress','Snohomish County Council']],
  'marie-gluesenkamp-perez':[['Before Congress','Co-owned an auto repair and machine shop']],
  'dan-newhouse':[['2003–2009','Washington House of Representatives'],['2009–2013','Director, Washington Department of Agriculture']],
  'michael-baumgartner':[['2011–2019','Washington State Senate'],['2019–2025','Spokane County treasurer']],
  'emily-randall':[['2019–2024','Washington State Senate'],['2023–2024','Deputy majority leader, Washington Senate']],
  'pramila-jayapal':[['Before Congress','Advocacy and public service']],
  'kim-schrier':[['Before Congress','Physician and practicing pediatrician']],
  'adam-smith':[['Before Congress','Washington State Senate']],
  'marilyn-strickland':[['2008–2009','Tacoma City Council'],['2010–2017','Mayor of Tacoma'],['Before Congress','Led the Seattle Metropolitan Chamber of Commerce']],
  'maria-cantwell':[['Before 1993','Washington State Legislature'],['1993–1995','United States House'],['Before Senate','Technology sector']],
  'patty-murray':[['Before Congress','Preschool teacher and Shoreline School Board member'],['1988','Elected to the Washington State Senate']]
 };
 const timeline=(career[r.slug]||[]).map(([date,detail])=>'<li><strong>'+escape(date)+'</strong> · '+escape(detail)+'</li>').join('');
 const section=(heading,content,id=heading.toLowerCase().replace(/[^a-z]+/g,'-'))=>'<section id="'+id+'" class="candidate-panel"><h2>'+heading+'</h2>'+content+'</section>';
 const latest=rows.find(x=>x.share!==null);
 const electionStats=latest?'<div class="candidate-hero-stats"><div><small>'+latest.year+' archived vote share</small><strong>'+latest.share.toFixed(1)+'%</strong></div><div><small>Reported votes</small><strong>'+number(latest.votes)+'</strong></div><div><small>First elected</small><strong>'+r.elected+'</strong></div></div>':'';
 const profileNav='<nav class="candidate-section-nav" aria-label="Profile sections">'+[['biography','Overview'],['constituent-contact','District & contact'],['campaign-finance','Finances'],['voting-record','Voting'],['legislation','Legislation'],['election-history','Elections'],['career-and-committee-assignments','Committees']].map(([id,label])=>'<a href="'+path+'#'+id+'">'+label+'</a>').join('')+'</nav>';
 const latestFiling=filingIndex[r.slug];
 const reviewedStock=stockDisclosures[r.slug];
 const latestAnnual=latestFiling?.latestAnnual;
 const pendingAnnual=Boolean(latestAnnual&&reviewedStock&&latestAnnual.filed>=reviewedStock.filed&&!reviewedStock.source.endsWith('/'+latestAnnual.id+'.pdf'));
 const indicator=disclosureIndicator(finance[r.slug],path);
 const stats=voteStats(archive,r.slug,r.office,r.party), extra=research[r.slug]||{}, personalData=personal[r.slug]||{};
 const voteRows=stats.rows.map(({date,measure,title,question,outcome,url,vote,topic})=>({date,measure,title,question,outcome,url,vote,topic}));
 writeFileSync('dist/data/candidate-research/'+r.slug+'-votes.json',JSON.stringify(voteRows));
 const selectedVotes=votes[r.slug], latestVotes=recentVotes[r.slug]||[];
 const combinedVotes=[...selectedVotes,...latestVotes.filter(v=>!selectedVotes.some(x=>x.url===v.url))];
 const filingNotice=latestFiling?'<p class="candidate-note">Latest matched House filing indexed '+escape(latestFiling.filed)+'. Filing metadata only; annual stock values above require primary-source review. '+(pendingAnnual?'A newer annual report or amendment is pending review. The earlier annual snapshot is retained. ':'')+'<a href="https://disclosures-clerk.house.gov/FinancialDisclosure">Find official filings</a>.</p>':'';
 const body='<nav class="candidate-nav"><a href="/candidates">Candidate profiles</a><a href="'+directory+'">Washington delegation</a></nav><header class="candidate-hero candidate-person-hero'+(indicator?' has-disclosure-indicator':'')+'"><figure>'+portrait(r,true)+'<figcaption><a href="https://github.com/unitedstates/images">Public-domain photo</a></figcaption></figure><div class="candidate-identity"><div class="candidate-party '+tone(r.party)+'">'+partyName(r.party)+'</div><h1>'+name+'</h1><p>'+seat(r)+'</p><p class="candidate-note">119th Congress snapshot · <time datetime="'+source.asOf+'">'+source.asOf+'</time></p></div>'+indicator+'<div class="candidate-hero-stats research-hero-metrics">'+dashboard(finance[r.slug],reviewedStock,pendingAnnual)+'</div><div class="candidate-nav candidate-hero-links"><a href="'+bio+'">Official biography</a><a href="'+congress+'">Congress.gov record</a><a href="/candidates/compare?first='+r.slug+'">Compare member</a></div></header>'+profileNav
 +section('Biography','<p>'+escape(biography[0])+'</p><a href="'+escape(biography[1])+'">Biographical source</a>')
 +section('District &amp; contact',constituentPanel(r,districtGeometry,extra.contact,constituentOffices.members[r.slug],constituentOffices.reviewed),'constituent-contact')
 +section('Campaign finance','<nav class="research-links" aria-label="Finance sections">'+[['finance-history','Cycle history'],['financial-disclosures','PACs & stocks'],['political-influence','Special interests'],['donor-geography','Donor map'],['personal-finance','Personal disclosures'],['stock-transactions','Stock trades']].map(([id,label])=>'<a href="'+path+'#'+id+'">'+label+'</a>').join('')+'</nav>'+financeHistory(finance[r.slug],extra,path)+financePanel(finance[r.slug],disclosuresPanel(finance[r.slug],stockDisclosures[r.slug])+filingNotice)+influencePanel(finance[r.slug],extra,r.fec)+donorMap(finance[r.slug],extra,geometry)+disclosureResearch(extra,personalData,reviewedStock,senate))
 +section('Voting record',votingResearch(stats,r.slug)+votingPanel(combinedVotes,senate?'https://www.senate.gov/legislative/votes_new.htm':'https://clerk.house.gov/Votes'))
 +section('Legislation',legislativeResearch(extra)+legislationPanel(legislation.members[r.slug],legislation.retrieved,source.legislation[r.slug],congress))
 +section('Election history',rows.length?'<p>Available results matched to the candidate in The Election Standard’s Washington election archive. Vote shares are displayed only where the itemized vote totals reconcile to the archived denominator.</p><div class="candidate-chart" aria-label="Archived vote shares">'+chart+'</div><div class="candidate-scroll" tabindex="0" role="region" aria-label="Election results table"><table><thead><tr><th>Year</th><th>Contest</th><th>Votes</th><th>Share</th></tr></thead><tbody>'+table+'</tbody></table></div>':'<p>No matching archived results are available yet for this profile. This is not evidence of no candidacy.</p>')
 +section('Career and committee assignments','<ol class="candidate-timeline">'+timeline+'<li><strong>'+r.elected+'</strong> · First elected to the '+(senate?'Senate':'House')+'.</li><li><strong>119th Congress</strong> · '+seat(r)+'.</li></ol><h3>Committee assignments</h3><p class="candidate-note">Committee jurisdiction and leadership: see the official committee and membership records below. Assignments are a 119th Congress snapshot.</p><ul>'+r.committees.map(c=>committeeLink(c,senate)).join('')+'</ul><a href="'+clerk+'">Official committee and membership record</a>')
 +section('Sources and coverage','<p>Profiles are built from the site’s election archive, official congressional records and FEC reporting. This profile combines dated official data snapshots with editorial research, not a live legislative feed. An omitted election, vote or bill does not imply it did not occur.</p><p>'+statusLink+'</p><a href="/methodology">Election archive methodology</a> · <a href="/corrections">Report a correction</a>');
 page(path,r.name+' — '+seat(r)+' candidate profile','Explore '+r.name+'’s Washington election results, career, committee assignments, campaign finances and voting record.',body);
}
trading({records,page,escape});
const sitemap='dist/sitemaps/pages.xml';
let xml=readFileSync(sitemap,'utf8');
if(!xml.includes('</urlset>'))throw Error('Missing page sitemap root');
xml=xml.replace('</urlset>',files.filter(p=>!xml.includes('<loc>'+escape(origin+p)+'</loc>')).map(p=>'<url><loc>'+escape(origin+p)+'</loc></url>').join('')+'</urlset>');writeFileSync(sitemap,xml);
// Shared footer makes the directory discoverable across static and Worker-rendered election pages.
for(const file of ['dist/index.html','dist/states.html','dist/house.html','dist/senate.html','dist/state/overview/washington.html']){
 if(!existsSync(file))continue;
 const html=readFileSync(file,'utf8').replace('<a href="/about">About</a>','<a href="/candidates">Candidate profiles</a><a href="/about">About</a>').replace('</head>','<link rel="stylesheet" href="/candidate-profiles.css?v=national-research2"></head>');
 writeFileSync(file,html);
}
console.log('Prepared '+files.length+' candidate pages and '+[...history.values()].reduce((a,b)=>a+b.length,0)+' archived candidate contest records.');



