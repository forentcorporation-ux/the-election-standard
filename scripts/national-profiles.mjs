import {readFileSync, writeFileSync} from 'node:fs';
import {profileUrl} from '../public/candidate-profile-links.js';
import identities from '../public/national-identities.js';
const searchNames=new Map(identities.map(([, ,slug,names])=>[slug,names.join(' ').toLowerCase()]));
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const {asOf,people,rolls}=read('content/national-profiles.json');
const party={D:'Democratic',R:'Republican',I:'Independent'};
const dollars=n=>Number.isFinite(n)?'$'+n.toLocaleString('en-US',{maximumFractionDigits:0}):'Unavailable';
const seat=m=>m.office==='senate'?'U.S. Senate':m.district?'U.S. House · District '+m.district:'U.S. House · At-large';
const path=m=>'/candidates/'+m.slug;
const delegation=s=>'/state/'+s.slug+'/representatives';
const panel=(title,body)=>'<section class="candidate-panel"><h2>'+title+'</h2>'+body+'</section>';
const table=(columns,rows)=>'<div class="candidate-scroll" role="region" aria-label="'+columns[0]+' details" tabindex="0"><table><thead><tr>'+columns.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>i?'<td>'+x+'</td>':'<th scope="row">'+x+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>';

function mapFor(m,state,geometry){
 const district=m.office==='house';
 const shapes=district?read('public/data/congress/house-map-2024-'+m.code+'.json'):{0:geometry[m.code][2]};
 const selected=shapes[m.district??0];
 if(!selected||Object.values(shapes).some(d=>!/^[MLZ0-9., -]+$/i.test(d)))throw Error('Invalid map '+m.slug);
 const coords=Object.values(shapes).join('').matchAll(/(-?[\d.]+),(-?[\d.]+)/g);
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
 for(const [,x,y] of coords){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 const pad=Math.max(r-l,b-t)*.04;
 const box=[l-pad,t-pad,r-l+pad*2,b-t+pad*2].join(' ');
 return `<div class="national-map"><svg viewBox="${box}" role="img" aria-label="${state.name} · ${seat(m)}"><g fill="#374e69" stroke="#17283d" stroke-width=".5">${Object.values(shapes).map(d=>'<path d="'+d+'"/>').join('')}</g><path d="${selected}" fill="${m.party==='R'?'#ff897c':m.party==='I'?'#59d8b2':'#79baff'}" stroke="white" stroke-width="1.1" vector-effect="non-scaling-stroke"/></svg><p>${state.name} · ${district&&m.district?'District '+m.district+' highlighted':'Statewide'} · 2024 election map</p></div>`;
}

export function nationalPages({routes,geometry,records,card,page,filters,escape}){
 const states=Object.entries(routes.states).filter(([c])=>c!=='11').sort((a,b)=>a[1].name.localeCompare(b[1].name));
 const photos=new Set();
 const bySlug=new Map(people.map(m=>[m.slug,m]));
 if(new Set([...records,...people].map(m=>m.slug)).size!==people.length+records.length)throw Error('Duplicate profile');
 for(const [code] of states){
  if(code==='53')continue;
  for(const [id,str] of Object.entries(read('content/national-portraits/'+code+'.json'))){
   const bytes=Buffer.from(str,'base64');
   if(!/^[A-Z]\d{6}$/.test(id)||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Invalid portrait');
   writeFileSync('dist/images/candidates/'+id+'.webp',bytes);photos.add(id);
  }
 }
 const photo=m=>photos.has(m.id)?'/images/candidates/'+m.id+'.webp':null;
 const portrait=(m,lazy)=>photo(m)?`<img class="candidate-portrait" src="${photo(m)}" alt="Congressional portrait of ${escape(m.name)}" width="225" height="275" ${lazy?'loading="lazy"':''} decoding="async">`:`<span aria-hidden="true" class="candidate-portrait national-initials">${escape(m.name.split(' ').slice(0,2).map(n=>n[0]).join(''))}</span>`;
 const credit='<a href="https://github.com/unitedstates/images">Public-domain congressional portraits</a>';
 const results=new Map(people.map(m=>[m.slug,[]]));
 for(const office of ['house','senate'])for(const year of routes.offices[office].years){
  for(const [code,races] of Object.entries(read('dist/data/congress/'+office+'-'+year+'.json'))){
   if(code==='53'||code==='11')continue;
   for(const race of races){
    const final=race.rankedChoice||race;
    const sum=final.candidates.reduce((a,c)=>a+(c[3]??0),0);
    for(const [name,,,votes] of final.candidates){
     const slug=profileUrl(name,office,code)?.split('/').pop();
     if(!slug)continue;
     const m=bySlug.get(slug);
     if(!m||m.code!==code||m.office!==office)throw Error('Invalid election identity');
     const share=Number.isFinite(votes)&&sum===final.total&&sum>0&&!final.ballotAccounting?.ambiguous?(votes/sum*100).toFixed(1)+'%':'—';
     const label=[office==='senate'?'Senate':+race.district?'District '+race.district:'At-large',race.special?'Special':'',race.rankedChoice?'Final round':race.round].filter(Boolean).join(' · ');
     const href='/'+office+'/'+year+'/'+routes.states[code].slug+'?race='+encodeURIComponent(race.id);
     results.get(slug).unshift(['<a href="'+href+'">'+year+'</a>',escape(label),votes?.toLocaleString('en-US')??'—',share]);
    }
   }
  }
 }
 const all=[...people,...records.map(m=>({...m,code:'53'}))].sort((a,b)=>routes.states[a.code].name.localeCompare(routes.states[b.code].name)||a.district-b.district||a.name.localeCompare(b.name));
 function memberCard(m){
  if(m.code==='53')return card(m);
  const s=routes.states[m.code];
  return `<a class="candidate-card candidate-person-card" data-directory-member data-state="${s.abbreviation}" data-party="${m.party}" data-chamber="${m.office}" data-corporate="unknown" data-stocks="unknown" data-name="${escape(searchNames.get(m.slug))}" href="${path(m)}">${portrait(m,true)}<div><span class="candidate-party ${party[m.party].toLowerCase()}">${party[m.party]}</span><h3>${escape(m.name)}</h3><p>${s.name} · ${seat(m)}</p></div></a>`;
 }
 function directory(members,options){
  const controls=filters.replace('<option value="WA">Washington</option>',options.map(([,s])=>`<option value="${s.abbreviation}">${s.name}</option>`).join('')).replace('All covered states','All states');
  return '<nav class="candidate-nav"><a href="/candidates/compare">Compare members</a><a href="/candidates/data-status">Data coverage</a></nav>'+controls+['senate','house'].map(o=>'<section data-directory-group><h2>'+(o==='house'?'U.S. House of Representatives':'U.S. Senate')+'</h2><div class="candidate-grid">'+members.filter(m=>m.office===o).map(memberCard).join('')+'</div></section>').join('')+'<p>'+credit+'</p>';
 }
 page('/candidates','Candidate profiles','Search U.S. senators and representatives across all 50 states by name, party or chamber.',`<header class="candidate-hero"><h1>Candidate profiles</h1><p>Explore ${all.length} members of the 119th Congress across all 50 states. Find election results, campaign finances, votes and contact details.</p><p class="candidate-note">December 2026 snapshot · Vacant seats and incoming members are excluded. Corporate PAC and stock research covers Washington only.</p></header><details class="candidate-panel"><summary>Browse by state</summary><nav class="candidate-nav">${states.map(([,s])=>'<a href="'+delegation(s)+'">'+s.name+'</a>').join('')}</nav></details>`+directory(all,states));
 for(const [code,s] of states){
  const members=all.filter(m=>m.code===code);
  if(members.filter(m=>m.office==='senate').length!==2||members.length<3)throw Error('Incomplete delegation '+code);
  const overview='/state/overview/'+s.slug;
  const file='dist'+overview+'.html';
  writeFileSync(file,readFileSync(file,'utf8').replace('</h1>','</h1><p><a href="'+delegation(s)+'">Meet the '+s.name+' congressional delegation →</a></p>'));
  if(code==='53')continue;
  page(delegation(s),s.name+' congressional delegation','Explore the senators and House members representing '+s.name+'.',`<nav class="candidate-nav"><a href="/candidates">All states</a><a href="${overview}">${s.name} elections</a></nav><header class="candidate-hero"><h1>${s.name} congressional delegation</h1><p>${members.length} sitting members · 119th Congress · ${asOf}</p></header>`+directory(members,[[code,s]]));
 }
 const comparison=[];
 for(const m of people){
  const s=routes.states[m.code], name=escape(m.name), title=s.name+' · '+seat(m);
  const rows=results.get(m.slug);
  const bio='https://bioguide.congress.gov/search/bio/'+m.id;
  const congress='https://www.congress.gov/member/'+m.slug+'/'+m.id;
  const office=m.url|| (m.office==='house'?'https://clerk.house.gov/Members/'+m.id:'https://www.senate.gov/senators/senators-contact.htm');
  if(!/^https:\/\/[\w.-]+\.gov\//.test(office+'/'))throw Error('Invalid office '+office);
  const service=m.service.map(([type,date,count])=>`<li><strong>U.S. ${type==='rep'?'House':'Senate'}</strong> · First served ${date} · ${count} recorded term${count===1?'':'s'}</li>`).join('');
  const finances=m.finance.slice().reverse().map(([year,id,end,...values])=>['<a href="https://www.fec.gov/data/candidate/'+id+'/?cycle='+year+'">'+year+'</a>',end,...values.map(dollars)]);
  const votes=Object.entries(m.votes).map(([id,choice])=>{const v=rolls[id];return ['<a href="'+escape(v.url)+'">'+v.date+'</a>',escape(v.title)+'<br><small>'+escape(v.question)+'</small>',escape(choice),escape(v.outcome)]});
  const body=`<nav class="candidate-nav"><a href="/candidates">All profiles</a><a href="${delegation(s)}">${s.name} delegation</a></nav>
  <header class="candidate-hero candidate-person-hero"><figure>${portrait(m,false)}${photo(m)?'<figcaption>'+credit+'</figcaption>':''}</figure>
  <div class="candidate-identity"><span class="candidate-party ${party[m.party].toLowerCase()}">${party[m.party]}</span><h1>${name}</h1><p>${title}</p><p>119th Congress · Current term began ${m.start}</p></div>
  <nav class="candidate-nav candidate-hero-links"><a href="${bio}">Official biography</a><a href="${congress}">Legislation</a><a href="/candidates/compare?first=${m.slug}">Compare members</a></nav></header>`
  +panel('District &amp; contact',`<div class="constituent-layout">${mapFor(m,s,geometry)}<div class="constituent-contact-card"><h3>Contact ${name}</h3><p>${escape(m.address)}</p>${m.phone?'<p><a href="tel:+1'+m.phone.replace(/\D/g,'')+'">'+escape(m.phone)+'</a></p>':''}<a href="${escape(office)}">Official office &amp; contact information →</a></div></div>`)
  +panel('Congressional service','<ul>'+service+'</ul>'+(m.committees.length?'<h3>Committee assignments</h3><ul>'+m.committees.map(c=>'<li>'+escape(c)+'</li>').join('')+'</ul>':'<p>See the official biography for available assignments.</p>'))
  +panel('Election history',rows.length?table(['Election','Contest','Votes','Share'],rows)+'<p class="candidate-note">Matched contests in this chamber through 2024. Shares are shown only when vote totals reconcile. District boundaries may change.</p>':'<p>No matched contests in the available archive through 2024. <a href="'+bio+'">See service history</a>.</p>')
  +panel('Campaign finance',finances.length?table(['FEC cycle','Through','Receipts','Spending','Cash on hand','Individuals','Other committees'],finances)+'<p class="candidate-note">FEC candidate summaries for available 2020–2026 cycles, rounded to dollars. Other committee contributions include multiple committee types and do not identify corporate PACs or outside spending.</p>':'<p>No verified candidate summary in this snapshot. <a href="https://www.fec.gov/data/candidates/">Search the FEC</a>.</p>')
  +panel('Selected roll calls',table(['Vote date','Measure','Member vote','Outcome'],votes)+'<p class="candidate-note">Matched records from 12 December 2026 chamber votes. Select a date for the official roll call.</p>')
  +panel('Sources and coverage',`<p>Snapshot prepared ${asOf} using the <a href="https://github.com/unitedstates/congress-legislators/tree/869220c8d07fd1edbe61c100219e636d08aa97a8">congressional roster</a>, <a href="https://www.fec.gov/data/browse-data/?tab=bulk-data">FEC bulk data</a> and <a href="/methodology">our election archive</a>. Missing records do not imply zero activity.</p>`);
  page(path(m),m.name+' — '+title+' candidate profile','Explore '+m.name+'’s congressional service, election history, campaign finance and recorded votes in '+s.name+'.',body);
  const latest=m.finance.at(-1);
  comparison.push({name:m.name,slug:m.slug,portrait:photo(m),seat:title,party:party[m.party],receipts:dollars(latest?.[3]),spending:dollars(latest?.[4]),cash:dollars(latest?.[5]),period:latest?latest[0]+' cycle through '+latest[2]:'No summary',corporate:'Unavailable',stocks:'Unavailable',stockYear:'Unreviewed',alignment:'Unavailable',missed:'Unavailable',coverage:votes.length+' selected votes',legislation:'Unavailable'});
 }
 console.log('National directory:',all.length,'members,',photos.size,'additional portraits,',[...results.values()].filter(r=>r.length).length,'additional election histories');
 return comparison;
}
