const modes={
  N:['Nonpartisan election','Voters choose candidates on a nonpartisan ballot.'],
  P:['Partisan election','Voters choose candidates on a partisan ballot.'],
  R:['Appointment & retention','The governor appoints judges. Voters later decide whether each judge stays.'],
  I:['Election & retention','After an initial partisan election, voters decide whether to retain the judge.'],
  L:['Legislative election','State legislators select judges. There is no public vote on these seats.'],
  A:['Governor appointment','Appointments depend on vacancies and state approval procedures. There is no public election.']
}
const special={
  MA:'The governor appoints with Executive Council consent. Justices retire by age 70.',
  NH:'The governor appoints with Executive Council consent. Judges retire by age 70.',
  NJ:'After an initial seven years, reappointed judges may serve until age 70.',
  RI:'Justices serve for life unless they leave office earlier.',
  HI:'After appointment, the Judicial Selection Commission decides retention.',
  VT:'The legislature votes on retention after the initial appointment.',
  WA:'Voters elect justices statewide. The governor fills vacancies until the next general election.',
  MI:'Parties nominate candidates who then appear on a nonpartisan ballot.',
  NM:'The governor fills vacancies before a partisan election. Later votes are for retention.'
}
const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')
const year=s=>Number(s?.slice(-4))
const dateOrder=s=>Date.parse(s)
const by=p=>p.by ? (/^Elect/.test(p.by)?'Elected':'Appointed by '+p.by) : ''
const initials=s=>s.replace(/, .*/,'').split(' ').filter((_,i,a)=>!i||i===a.length-1).map(x=>x[0]).join('')
let data
export async function showCourt(root,code,active){
  if(!data) data = await fetch('/courts.json').then(r=>{if(!r.ok)throw Error();return r.json()})
  if(!active())return
  function render(key){
    const c=data[key], [method,rule]=modes[c.mode], split=data[code+'C']
    const members=[...c.people].sort((a,b)=>Number(!!b.chief)-Number(!!a.chief)), publicVote=!['A','L'].includes(c.mode)
    const kind=c.mode==='R'?'Retention vote':c.mode==='I'?'Seat vote':'Election'
    const event=p=>publicVote?p.vote:year(p.end)
    const upcoming=members.filter(p=>event(p)>2026).sort((a,b)=>event(a)-event(b))
    const years=[...new Set(upcoming.map(event))]
    const next=years[0], count=upcoming.filter(p=>event(p)===next).length
    const label=p=>event(p)>2026?(publicVote?kind+' · ~':'Term ends · ')+event(p):
      publicVote?'Vote date unconfirmed':'No scheduled vote'
    const title=key==='NY'?'New York Court of Appeals':c.state+' '+c.court
    document.getElementById("court-title").textContent=title
    document.title=title+' · The Election Standard'
    const first=Math.min(...members.map(p=>year(p.start)))
    root.innerHTML=`
      ${split?'<div class="jd-switch">'+[code,code+'C'].map((k,i)=>'<button type="button" data-court="'+k+'" aria-pressed="'+(key===k)+'">'+(i?'Criminal':'Civil')+'</button>').join('')+'</div>':''}
      <section class="court-summary" aria-label="Court at a glance">
        <div class="court-facts">
          <div><span>Seats</span><strong>${c.seats}</strong></div>
          <div><span>${key==='NJ'?'Initial term':'Full term'}</span><strong>${c.term?c.term+' years':key==='RI'?'Life':'To age 70'}</strong></div>
          <div class="court-method"><span>Selection</span><strong>${method}</strong><p>${special[key]||rule}</p></div>
        </div>
        <button type="button" class="court-date">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></svg>
          <span>${next?(publicVote?'Next estimated vote':'Next listed term end'):'Next appointment'}<strong>${next?next+' · '+count+' seat'+(count===1?'':'s'):'Upon vacancy'}</strong></span>
          <span aria-hidden="true">→</span>
        </button>
      </section>
      <div class="jd-switch">${['Bench','Timeline','Calendar'].map((v,i)=>'<button type="button" data-view="'+i+'" aria-pressed="'+(!i)+'">'+v+'</button>').join('')}</div>
      <div class="jd-body"></div>
      <p class="jd-info">December 2026 snapshot · Independent of map year. ${publicVote?'~ indicates a projected seat vote based on term records and election cycles. Dates follow seats, not candidates. Special elections can change timing. A listed term can end before the next vote if the election already took place.':'Term ends are not appointment dates. Vacancies can occur earlier.'} <a href="${esc(c.source)}">Court records ↗</a> · Ballotpedia</p>`
    const body=root.querySelector('.jd-body')
    function card(p){
      const fields=[['Office',p.office],['Took office',p.start],['Selection',by(p)],['Appointed',p.appt],['Predecessor',p.prev],['Last recorded election',p.last],['Listed term end',p.end],['Law school',p.school],['Ballot affiliation',p.party]]
      return `<details><summary><span class="jd-photo">${esc(initials(p.name))}</span><span><strong>${esc(p.name)}</strong>${p.chief?"<span>"+(key==="TXC"?"Presiding judge":"Chief justice")+"</span>":""}<span>In office since ${year(p.start)}</span><em>${label(p)}</em></span></summary>
        <dl>${fields.filter(x=>x[1]).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')}</dl>
        <a href="${esc(p.url)}">Biography &amp; history ↗</a></details>`
    }
    function cards(list){
      body.querySelector('.jd-grid').innerHTML=list.map(card).join('')
      body.querySelectorAll('details').forEach((el,i)=>portrait(el,list[i],c.state))
    }
    function view(v){
      root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.view===v)))
      if(v===0){
        body.innerHTML='<h2>Meet the bench</h2><p>Select a name for dates and background.</p><div class="jd-grid"></div>'+(members.length<c.seats?'<p>'+members.length+' of '+c.seats+' seats have profiles. Vacant or unverified seats are omitted.</p>':'')
        const sorter=document.createElement('div')
        sorter.className='st-switch'
        for(const [name,sort] of [['Chief first',null],['Longest serving',(a,b)=>dateOrder(a.start)-dateOrder(b.start)],['Newest first',(a,b)=>dateOrder(b.start)-dateOrder(a.start)]]){
          const b=document.createElement('button')
          b.textContent=name
          b.setAttribute('aria-pressed',String(!sort))
          b.onclick=()=>{
            for(const item of sorter.children)item.setAttribute('aria-pressed',String(item===b))
            cards(sort?[...members].sort(sort):members)
          }
          sorter.append(b)
        }
        body.querySelector('.jd-grid').before(sorter)
        cards(members)
      }else if(v===1){
        body.innerHTML=`<h2>When the current bench took office</h2>
          <p>Explore the sitting members who had started by each year. Former members are excluded.</p>
          <label>Through <output>2026</output><input type="range" min="${first}" max="2026" value="2026"></label>
          <div class="jd-years"><span>${first}</span><span>2026</span></div><div class="jd-history"></div>`
        const slider=body.querySelector('input')
        slider.oninput=()=>{
          const list=members.filter(p=>year(p.start)<=+slider.value).sort((a,b)=>dateOrder(b.start)-dateOrder(a.start))
          body.querySelector('output').value=slider.value+' · '+list.length+' of '+members.length
          body.querySelector('.jd-history').innerHTML=list.map(p=>`<div><b>${year(p.start)}</b><span><strong>${esc(p.name)}</strong>${esc(by(p)||p.office)}${p.appt?'<br>Appointed '+esc(p.appt):''}</span></div>`).join('')
        }
        slider.oninput()
      }else{
        body.innerHTML='<h2>'+(publicVote?'Projected seat votes':'Upcoming term ends')+'</h2><p>'+(publicVote?'Choose a year to see the affected seats.':'The next appointment depends on a vacancy or a renewal decision.')+'</p><div class="jd-switch"></div><div class="jd-grid"></div>'
        const bar=body.querySelector('.jd-switch')
        for(const y of [...years,...(members.length>upcoming.length?[0]:[])]){
          const btn=document.createElement('button')
          btn.type='button'
          btn.textContent=y||'Unconfirmed'
          btn.onclick=()=>{
            for(const b of bar.children)b.setAttribute('aria-pressed',String(b===btn))
            cards(members.filter(p=>y?event(p)===y:!upcoming.includes(p)))
          }
          bar.append(btn)
        }
        bar.firstChild?.click()
      }
    }
    root.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(+b.dataset.view))
    root.querySelectorAll('[data-court]').forEach(b=>b.onclick=()=>{render(b.dataset.court);root.querySelector('[aria-pressed=true]').focus({preventScroll:true})})
    root.querySelector('.court-date').onclick=()=>{
      view(2)
      root.querySelector('[data-view="2"]').focus()
      body.scrollIntoView({block:'nearest'})
    }
    view(0)
  }
  render(code)
}

// Only use freely licensed lead photos on matching judicial biographies.
const photos=new Map()
async function portrait(el,p,state){
  try{
    if(!photos.has(p.name)){
      const query=new URLSearchParams({origin:'*',action:'query',format:'json',formatversion:2,
        titles:p.name+'|'+p.name+' (judge)',redirects:1,prop:'pageimages|extracts',exintro:1,explaintext:1,
        exlimit:2,piprop:'thumbnail|name',pilicense:'free',pithumbsize:160})
      photos.set(p.name,fetch('https://en.wikipedia.org/w/api.php?'+query,{referrerPolicy:'no-referrer'}).then(r=>r.json()))
    }
    const page=(await photos.get(p.name)).query.pages.find(x=>x.thumbnail && x.extract?.includes(state) &&
      /judge|justice/i.test(x.extract)&&/supreme court|court of (criminal )?appeals/i.test(x.extract)&&
      !/seal|flag|logo|courthouse|building|\.svg/i.test(x.pageimage))
    if(!page||!el.isConnected)return
    const img=new Image()
    img.alt=''
    img.referrerPolicy='no-referrer'
    img.onload=()=>{
      el.querySelector('.jd-photo').replaceChildren(img)
      const link=document.createElement('a')
      link.href='https://en.wikipedia.org/wiki/File:'+encodeURIComponent(page.pageimage)
      link.textContent='Photo credits & license ↗'
      el.append(link)
    }
    img.src=page.thumbnail.source
  }catch{/* Keep initials when a photo is unavailable. */}
}

// Enhance the existing linked directory, retaining all links when offline.
export async function filterCourts(root,list,codes){
  if(!data)data=await fetch('/courts.json').then(r=>r.json())
  if(!list.isConnected)return
  const tools=document.createElement('div')
  tools.className='st-directory'
  tools.innerHTML='<div><h2>How are justices selected?</h2><output aria-live="polite"></output></div><div class="st-switch"></div>'
  const groups=[['All states',''],['Nonpartisan','N'],['Partisan','P'],['Retention','RI'],['Governor appointment','A'],['Legislature','L']]
  const entries=[...list.children].map((link,i)=>{
    const c=data[codes[i]]
    if(!c)return {}
    const detail=document.createElement('small')
    detail.textContent=modes[c.mode][0]
    link.append(detail)
    return {link,c}
  })
  const bar=tools.lastChild
  for(const [name,group] of groups){
    const button=document.createElement('button')
    button.textContent=name
    button.onclick=()=>{
      for(const item of bar.children)item.setAttribute('aria-pressed',String(item===button))
      for(const {link,c} of entries)if(link)link.hidden=!!group&&!group.includes(c.mode)
      tools.querySelector('output').value=list.querySelectorAll('a:not([hidden])').length+' states'
    }
    bar.append(button)
  }
  root.prepend(tools);bar.firstChild.click()
}
