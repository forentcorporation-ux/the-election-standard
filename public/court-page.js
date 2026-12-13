import {showCourt} from './judiciary.js?v=4'
import {syncExplorerLink} from './explorer-nav.js?v=state-tabs-2'

const root=document.getElementById('state-courts')
const picker=document.getElementById('court-state')
async function init(){
  const states=await fetch('/data/states.json').then(r=>r.json())
  const codes=Object.keys(states).filter(k=>k!=='11').sort((a,b)=>states[a][1].localeCompare(states[b][1]))
  for(const code of codes)picker.add(new Option(states[code][1],code))
  const urlFor=code=>{
    const url=new URL('/judiciary',location.origin)
    if(code)url.searchParams.set('state',code)
    return url
  }
  function render(){
    const value=(new URLSearchParams(location.search).get('state')||'').toUpperCase()
    const code=codes.find(k=>k===value||states[k][0]===value)||''
    picker.value=code
    document.getElementById('court-title').textContent=code?states[code][1]+' Judiciary':'State Judiciary'
    picker.parentElement.firstChild.nodeValue=code?'Change state':'Find a court'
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
