import {showCourt,filterCourts} from './judiciary.js?v=state1'
import {syncExplorerLink,explorerUrl} from './explorer-nav.js?v=court5'

const root=document.getElementById('state-courts')
const picker=document.getElementById('court-state')
async function init(){
  const states=await fetch('/data/states.json').then(r=>r.json())
  const codes=Object.keys(states).filter(k=>k!=='11').sort((a,b)=>states[a][1].localeCompare(states[b][1]))
  for(const code of codes)picker.add(new Option(states[code][1],code))
  const urlFor=code=>explorerUrl('judiciary',code)
  function render(){
    const value=(new URLSearchParams(location.search).get('state')||'').toUpperCase()
    const path=location.pathname.replace(/\/$/,'')
    const code=codes.find(k=>urlFor(k).pathname===path)||
      codes.find(k=>k===value||states[k][0]===value)||''
    const target=urlFor(code)
    if(code && value){
      const legacy=new URL(location.href)
      legacy.pathname=target.pathname
      legacy.searchParams.delete('state')
      history.replaceState(null,'',legacy)
    }
    document.querySelector('link[rel=canonical]').href=target.href
    document.querySelector('meta[property="og:url"]').content=target.href
    document.querySelectorAll('a[href$="#sources"],a[href$="#main-content"]').forEach(a=>a.href=target.href+a.hash)
    document.title='State Judiciary · The Election Standard'
    picker.value=code
    document.getElementById('court-title').textContent=code?states[code][1]+' Judiciary':'State Judiciary'
    const abbr=states[code]?.[0]||''
    syncExplorerLink('overview',code)
    syncExplorerLink('legislature',abbr)
    syncExplorerLink('governor',code,2024)
    syncExplorerLink('compare',code)
    if(!code){
      const list=document.createElement('div')
      list.className='court-list'
      for(const key of codes){
        const link=document.createElement('a')
        link.href=urlFor(key)
        link.textContent=states[key][1]
        list.append(link)
      }
      root.replaceChildren(list)
      filterCourts(root,list,codes.map(k=>states[k][0])).catch(()=>{})
      return
    }
    root.textContent='Loading court records…'
    showCourt(root,abbr,()=>picker.value===code).catch(()=>{
      if(picker.value===code)root.textContent='Court records unavailable. Refresh to retry.'
    })
  }
  picker.onchange=()=>{history.pushState(null,'',urlFor(picker.value));render()}
  addEventListener('popstate',render)
  render()
}
init().catch(()=>{root.textContent='State directory unavailable. Refresh to retry.'})
