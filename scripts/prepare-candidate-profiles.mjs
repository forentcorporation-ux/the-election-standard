import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {identities,profileUrl} from '../public/candidate-profile-links.js';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const source=read('content/candidate-profiles.json');
const origin=process.env.SITE_URL || read('content/site.json').origin;
const routes=read('dist/data/routes/index.json');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const number=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'Unavailable';
const safeDate=s=>escape(s);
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
 html=html.replace(/<link rel="canonical"[^>]*>/,()=>'<link rel="canonical" href="'+escape(canonical)+'">').replace(/href="\/about#main-content"/g,'href="'+path+'#main-content"').replace('</head>','<link rel="stylesheet" href="/candidate-profiles.css?v=1"></head>');
 const file='dist'+path+'.html';mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});writeFileSync(file,html);files.push(path);
}
const partyName=p=>p==='D'?'Democratic Party':'Republican Party';
const tone=p=>p==='R'?'republican':'democratic';
const seat=r=>r.office==='house'?'U.S. House · Washington District '+r.district:'U.S. Senate · Washington';
const card=r=>'<a class="candidate-card" href="/candidates/'+r.slug+'"><span class="candidate-party '+tone(r.party)+'">'+partyName(r.party)+'</span><h3>'+escape(r.name)+'</h3><p>'+seat(r)+'</p><p>First elected '+r.elected+' · View profile →</p></a>';
const cards='<h2>U.S. Senate</h2><div class="candidate-grid">'+records.filter(r=>r.office==='senate').map(card).join('')+'</div><h2>U.S. House of Representatives</h2><div class="candidate-grid">'+records.filter(r=>r.office==='house').map(card).join('')+'</div>';
page(directory,'Washington congressional delegation','Explore Washington’s senators and U.S. representatives, election histories, committee assignments, campaign finances and selected recorded votes.','<nav class="candidate-nav"><a href="/state/overview/washington">Washington state profile</a><a href="/elections">Election archive</a></nav><header class="candidate-hero"><div><h1>Washington congressional delegation</h1><p>Meet the 12 members of Washington’s delegation in the 119th Congress. Explore individual election returns, committee assignments, campaign finance and selected roll-call votes.</p><p class="candidate-note">Membership snapshot: '+source.asOf+'. This does not predict membership of the next Congress.</p></div></header>'+cards);
page('/candidates','Candidate profiles','Explore candidate profiles and voting records, starting with Washington’s congressional delegation.','<header class="candidate-hero"><h1>Candidate profiles</h1><p>Explore the people behind election results. Our first collection covers Washington’s congressional delegation.</p><a href="'+directory+'">Washington delegation</a></header>'+cards);
for(const r of records){
 const name=escape(r.name), path='/candidates/'+r.slug, senate=r.office==='senate';
 const congress='https://www.congress.gov/member/'+r.slug+'/'+r.id;
 const clerk=senate?(r.slug==='maria-cantwell'?'https://www.cantwell.senate.gov/about/biography/committee-assignments':'https://www.murray.senate.gov/committee-assignments/'):'https://clerk.house.gov/Members/'+r.id;
 const bio='https://bioguide.congress.gov/search/bio/'+r.id;
 const fec='https://www.fec.gov/data/candidate/'+r.fec+'/';
 const [receipts,spending,cash,from,to]=r.finance;
 const rows=history.get(r.slug).sort((a,b)=>b.year-a.year);
 const chart=rows.filter(x=>x.share!==null).map(x=>'<div class="candidate-chart-row"><a href="'+escape(x.href)+'">'+x.year+'</a><span class="candidate-bar '+tone(r.party)+'"><i style="width:'+x.share.toFixed(2)+'%"></i></span><strong>'+x.share.toFixed(1)+'%</strong></div>').join('');
 const table=rows.map(x=>'<tr><th scope="row"><a href="'+escape(x.href)+'">'+x.year+'</a></th><td>'+escape(x.contest)+'</td><td>'+number(x.votes)+'</td><td>'+(x.share===null?'Unavailable':x.share.toFixed(1)+'%')+'</td></tr>').join('');
 const roll=senate?'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00285.htm':'https://clerk.house.gov/Votes/2026346';
 const measure=senate?'S.J.Res. 213 — motion to proceed (Dec. 2, 2026)':'H.R. 11235 — motion to suspend the rules and pass (Dec. 9, 2026)';
 const biography=source.biographies[r.slug];
 const timeline=r.slug==='maria-cantwell'?'<li>1993–1995: Served in the U.S. House.</li>':'';
 const section=(heading,content)=>'<section class="candidate-panel"><h2>'+heading+'</h2>'+content+'</section>';
 const body='<nav class="candidate-nav"><a href="/candidates">Candidate profiles</a><a href="'+directory+'">Washington delegation</a></nav><header class="candidate-hero"><div><div class="candidate-party '+tone(r.party)+'">'+partyName(r.party)+'</div><h1>'+name+'</h1><p>'+seat(r)+' · First elected '+r.elected+'</p><p>'+name+' serves in the '+(senate?'United States Senate representing Washington statewide.':'United States House of Representatives for Washington’s '+r.district+(r.district===1?'st':r.district===2?'nd':r.district===3?'rd':'th')+' congressional district.')+'</p><p class="candidate-note">119th Congress snapshot · '+source.asOf+'</p><div class="candidate-nav"><a href="'+bio+'">Official biography</a><a href="'+congress+'">Congress.gov record</a></div></div></header>'
 +section('Biography','<p>'+escape(biography[0])+'</p><a href="'+escape(biography[1])+'">Biographical source</a>')
 +section('Election history',rows.length?'<p>Available results matched to the candidate in The Election Standard’s Washington election archive. Vote shares are displayed only where the itemized vote totals reconcile to the archived denominator.</p><div class="candidate-chart" aria-label="Archived vote shares">'+chart+'</div><div class="candidate-scroll"><table><thead><tr><th>Year</th><th>Contest</th><th>Votes</th><th>Share</th></tr></thead><tbody>'+table+'</tbody></table></div>':'<p>No matching archived results are available yet for this profile. This is not evidence of no candidacy.</p>')
 +section('Career and committee assignments','<ul>'+timeline+'<li>'+r.elected+': First elected to the '+(senate?'Senate':'House')+'.</li><li>119th Congress: '+seat(r)+'.</li></ul><h3>Committee assignments</h3><ul>'+r.committees.map(c=>'<li>'+escape(c)+'</li>').join('')+'</ul><a href="'+clerk+'">Official committee and membership record</a>')
 +section('Campaign finance','<p>Federal Election Commission reported totals for '+safeDate(from)+' through '+safeDate(to)+'.</p><div class="candidate-metrics"><div>Total receipts<strong>'+money(receipts)+'</strong></div><div>Total disbursements<strong>'+money(spending)+'</strong></div><div>Ending cash on hand<strong>'+money(cash)+'</strong></div></div><p class="candidate-note">Rounded to the nearest dollar. Reporting windows differ; do not compare these figures as equivalent periods. Figures may subsequently be amended.</p><a href="'+fec+'">FEC filings and detailed financial record</a>')
 +section('Voting record','<p>Selected recorded floor vote; not a comprehensive record or ideological score.</p><div class="candidate-scroll"><table><thead><tr><th>Measure and question</th><th>Recorded vote</th></tr></thead><tbody><tr><td><a href="'+roll+'">'+escape(measure)+'</a></td><td>'+escape(r.vote||'Not yet verified')+'</td></tr></tbody></table></div><p><a href="'+(senate?'https://www.senate.gov/legislative/votes_new.htm':'https://clerk.house.gov/Votes')+'">Official full roll-call archive</a></p>')
 +section('Legislation','<h3>'+escape(source.legislation[r.slug][0])+'</h3><p>'+escape(source.legislation[r.slug][1])+'</p><a href="'+escape(source.legislation[r.slug][2])+'">Official member office announcement</a><p class="candidate-note">Selected legislation, not a complete list. Check Congress.gov for formal sponsorship, bill text and current legislative status.</p><a href="'+congress+'">Sponsored and cosponsored legislation on Congress.gov</a>')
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
 const html=readFileSync(file,'utf8').replace('<a href="/about">About</a>','<a href="/candidates">Candidate profiles</a><a href="/about">About</a>').replace('</head>','<link rel="stylesheet" href="/candidate-profiles.css?v=1"></head>');
 writeFileSync(file,html);
}
console.log('Prepared '+files.length+' candidate pages and '+[...history.values()].reduce((a,b)=>a+b.length,0)+' archived candidate contest records.');
