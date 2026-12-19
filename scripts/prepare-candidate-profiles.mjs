import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {financePanel,votingPanel,legislationPanel} from './candidate-finance-render.mjs';
import {disclosureIndicator,disclosuresPanel} from './candidate-disclosures-render.mjs';
import {identities,profileUrl} from '../public/candidate-profile-links.js';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const source=read('content/candidate-profiles.json');
const finance=read('content/candidate-finance.json').members;
const stockDisclosures=read('content/candidate-stock-disclosures.json').members;
const votes=read('content/candidate-votes.json');
const legislation=read('content/candidate-legislation.json');
const portraits=read('content/candidate-portraits.json');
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
function page(path,title,desc,body){
 const canonical=origin+path;
 let html=template.replace(/<main\b[^>]*>[\s\S]*?<\/main>/,()=>'<main id="main-content" tabindex="-1" class="wrap candidate-page">'+body+'</main>');
 html=html.replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+escape(title)+' · The Election Standard</title>');
 for(const [attr,val] of [['name="description"',desc],['property="og:title"',title+' · The Election Standard'],['property="og:description"',desc],['property="og:url"',canonical]]){
  html=html.replace(new RegExp('<meta '+attr+'[^>]*>'),()=>'<meta '+attr+' content="'+escape(val)+'">');
 }
 html=html.replace(/<link rel="canonical"[^>]*>/,()=>'<link rel="canonical" href="'+escape(canonical)+'">').replace(/href="\/about#main-content"/g,'href="'+path+'#main-content"').replace('</head>','<link rel="stylesheet" href="/candidate-profiles.css?v=financial-disclosures1"><script defer src="/candidate-profile-ui.js?v=financial-disclosures1"></script></head>');
 const file='dist'+path+'.html';mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});writeFileSync(file,html);files.push(path);
}
const partyName=p=>p==='D'?'Democratic Party':'Republican Party';
const tone=p=>p==='R'?'republican':'democratic';
const seat=r=>r.office==='house'?'U.S. House · Washington District '+r.district:'U.S. Senate · Washington';
const portrait=(r,priority=false)=>'<img class="candidate-portrait" src="/images/candidates/'+r.id+'.webp" alt="Official congressional portrait of '+escape(r.name)+'" width="225" height="275" '+(priority?'fetchpriority="high"':'loading="lazy"')+' decoding="async">';
const card=r=>'<a class="candidate-card candidate-person-card" href="/candidates/'+r.slug+'">'+portrait(r)+'<div><span class="candidate-party '+tone(r.party)+'">'+partyName(r.party)+'</span><h3>'+escape(r.name)+'</h3><p>'+seat(r)+'</p><p>First elected '+r.elected+' · View profile →</p></div></a>';
const cards='<h2>U.S. Senate</h2><div class="candidate-grid">'+records.filter(r=>r.office==='senate').map(card).join('')+'</div><h2>U.S. House of Representatives</h2><div class="candidate-grid">'+records .filter(r=>r.office==='house').map(card).join('')+'</div><p class="candidate-note">Portraits: <a href="https://github.com/unitedstates/images">public-domain congressional image collection</a>.</p>';
page(directory,'Washington congressional delegation','Explore Washington’s senators and U.S. representatives, election histories, committee assignments, campaign finances and selected recorded votes.','<nav class="candidate-nav"><a href="/state/overview/washington">Washington state profile</a><a href="/elections">Election archive</a></nav><header class="candidate-hero"><div><h1>Washington congressional delegation</h1><p>Meet the 12 members of Washington’s delegation in the 119th Congress. Explore individual election returns, committee assignments, campaign finance and selected roll-call votes.</p><p class="candidate-note">Membership snapshot: '+source.asOf+'. This does not predict membership of the next Congress.</p></div></header>'+cards);
page('/candidates','Candidate profiles','Explore candidate profiles and voting records, starting with Washington’s congressional delegation.','<header class="candidate-hero"><h1>Candidate profiles</h1><p>Explore the people behind election results. Our first collection covers Washington’s congressional delegation.</p><a href="'+directory+'">Washington delegation</a></header>'+cards);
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
 const stats=latest?'<div class="candidate-hero-stats"><div><small>'+latest.year+' archived vote share</small><strong>'+latest.share.toFixed(1)+'%</strong></div><div><small>Reported votes</small><strong>'+number(latest.votes)+'</strong></div><div><small>First elected</small><strong>'+r.elected+'</strong></div></div>':'';
 const profileNav='<nav class="candidate-section-nav" aria-label="Profile sections">'+[['biography','Overview'],['election-history','Elections'],['career-and-committee-assignments','Career'],['campaign-finance','Finances'],['voting-record','Voting record'],['legislation','Legislation']].map(([id,label])=>'<a href="'+path+'#'+id+'">'+label+'</a>').join('')+'</nav>';
 const indicator=disclosureIndicator(finance[r.slug],stockDisclosures[r.slug],path);
 const body='<nav class="candidate-nav"><a href="/candidates">Candidate profiles</a><a href="'+directory+'">Washington delegation</a></nav><header class="candidate-hero candidate-person-hero'+(indicator?' has-disclosure-indicator':'')+'"><figure>'+portrait(r,true)+'<figcaption><a href="https://github.com/unitedstates/images">Public-domain photo</a></figcaption></figure><div class="candidate-identity"><div class="candidate-party '+tone(r.party)+'">'+partyName(r.party)+'</div><h1>'+name+'</h1><p>'+seat(r)+'</p><p class="candidate-note">119th Congress snapshot · <time datetime="'+source.asOf+'">'+source.asOf+'</time></p></div>'+indicator+stats+'<div class="candidate-nav candidate-hero-links"><a href="'+bio+'">Official biography</a><a href="'+congress+'">Congress.gov record</a></div></header>'+profileNav
 +section('Biography','<p>'+escape(biography[0])+'</p><a href="'+escape(biography[1])+'">Biographical source</a>')
 +section('Election history',rows.length?'<p>Available results matched to the candidate in The Election Standard’s Washington election archive. Vote shares are displayed only where the itemized vote totals reconcile to the archived denominator.</p><div class="candidate-chart" aria-label="Archived vote shares">'+chart+'</div><div class="candidate-scroll" tabindex="0" role="region" aria-label="Election results table"><table><thead><tr><th>Year</th><th>Contest</th><th>Votes</th><th>Share</th></tr></thead><tbody>'+table+'</tbody></table></div>':'<p>No matching archived results are available yet for this profile. This is not evidence of no candidacy.</p>')
 +section('Career and committee assignments','<ol class="candidate-timeline">'+timeline+'<li><strong>'+r.elected+'</strong> · First elected to the '+(senate?'Senate':'House')+'.</li><li><strong>119th Congress</strong> · '+seat(r)+'.</li></ol><h3>Committee assignments</h3><ul>'+r.committees.map(c=>'<li>'+escape(c)+'</li>').join('')+'</ul><a href="'+clerk+'">Official committee and membership record</a>')
 +section('Campaign finance',financePanel(finance[r.slug],disclosuresPanel(finance[r.slug],stockDisclosures[r.slug])))
 +section('Voting record',votingPanel(votes[r.slug],senate?'https://www.senate.gov/legislative/votes_new.htm':'https://clerk.house.gov/Votes'))
 +section('Legislation',legislationPanel(legislation.members[r.slug],legislation.retrieved,source.legislation[r.slug],congress))
 +section('Sources and coverage','<p>Profiles are built from the site’s election archive, official congressional records and FEC reporting. This is a dated editorial snapshot, not a live legislative feed. An omitted election, vote or bill does not imply it did not occur.</p><a href="/methodology">Election archive methodology</a> · <a href="/corrections">Report a correction</a>');
 page(path,r.name+' — '+seat(r)+' candidate profile','Explore '+r.name+'’s Washington election results, career, committee assignments, campaign finances and voting record.',body);
}
const sitemap='dist/sitemaps/pages.xml';
let xml=readFileSync(sitemap,'utf8');
if(!xml.includes('</urlset>'))throw Error('Missing page sitemap root');
xml=xml.replace('</urlset>',files.map(p=>'<url><loc>'+escape(origin+p)+'</loc></url>').join('')+'</urlset>');writeFileSync(sitemap,xml);
// Shared footer makes the pilot discoverable across static and Worker-rendered election pages.
for(const file of ['dist/index.html','dist/states.html','dist/house.html','dist/senate.html','dist/state/overview/washington.html']){
 if(!existsSync(file))continue;
 const html=readFileSync(file,'utf8').replace('<a href="/about">About</a>','<a href="/candidates">Candidate profiles</a><a href="/about">About</a>').replace('</head>','<link rel="stylesheet" href="/candidate-profiles.css?v=financial-disclosures1"></head>');
 writeFileSync(file,html);
}
console.log('Prepared '+files.length+' candidate pages and '+[...history.values()].reduce((a,b)=>a+b.length,0)+' archived candidate contest records.');



